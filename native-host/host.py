"""Native Messaging ホスト本体。

標準入力から要求を1件ずつ読み、処理して標準出力へ返す。
stdout はプロトコル専用。print は使わず、ログは host.log に書く。
"""
import logging
import os
import shutil
import subprocess
import sys
import zipfile

import dedupe
import desktop_ini
import mover
import pathguard
import protocol
import recycler
import versioning
import zipper

VERSION = "0.2.0"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))


class HostError(Exception):
    """拡張機能へ返すエラー（code は機械用、message は画面に出す日本語）。"""

    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


class Context:
    """設定ファイルの置き場所をまとめたもの（テストでは一時フォルダに差し替える）。"""

    def __init__(self, base_dir=BASE_DIR):
        self.allowed_file = os.path.join(base_dir, "allowed.json")
        self.move_log = mover.MoveLog(os.path.join(base_dir, "moves.json"))


def _require_str(payload, key):
    value = payload.get(key)
    if not isinstance(value, str) or not value:
        raise HostError("BAD_REQUEST", f"{key} が未指定です")
    return value


# ---------- 各処理 ----------

def handle_ping(payload, ctx):
    return {"version": VERSION, "python": sys.version.split()[0]}


def handle_pick_folder(payload, ctx):
    import picker
    path = picker.pick_folder(payload.get("initialDir"))
    if not path:
        raise HostError("CANCELLED", "フォルダ選択がキャンセルされました")
    pathguard.add_allowed(ctx.allowed_file, path)
    return {"path": path}


def _clean_meta(meta):
    """ダウンロード元の情報から、文字列の値だけを取り出す（moves.json を膨らませないため長さも抑える）。"""
    if not isinstance(meta, dict):
        return {}
    return {k: meta[k][:2000] for k in ("pageUrl", "fileUrl", "pageTitle") if isinstance(meta.get(k), str)}


def handle_move(payload, ctx):
    src = _require_str(payload, "src")
    dest_dir = _require_str(payload, "destDir")
    display_name = payload.get("displayName")
    options = payload.get("options") if isinstance(payload.get("options"), dict) else {}
    meta = _clean_meta(payload.get("meta"))

    if not pathguard.is_allowed(dest_dir, ctx.allowed_file):
        raise HostError("DEST_NOT_ALLOWED", "このフォルダは許可されていません。ルールのフォルダを再選択してください")
    if not os.path.isfile(src):
        raise HostError("SRC_NOT_FOUND", "移動対象のファイルが存在しません")

    # 重複チェック: 同じ内容のファイルがあれば保存せず、ダウンロードしたほうを消す
    if options.get("dedupe"):
        existing = dedupe.find_duplicate(src, dest_dir)
        if existing:
            try:
                os.remove(src)
            except OSError as e:
                raise HostError("MOVE_FAILED", f"重複ファイルを削除できませんでした: {e}")
            return {"duplicate": True, "existing": existing}

    # 更新版: 同じ URL の旧版があり、中身が違うなら old\ へ退避する
    archived = None
    replace_of = options.get("replaceOf")
    if isinstance(replace_of, str) and replace_of and pathguard.is_allowed(replace_of, ctx.allowed_file):
        try:
            moved_to = versioning.archive_old(replace_of, src, dest_dir)
        except OSError as e:
            logging.warning("旧版の退避に失敗: %s", e)
            moved_to = None
        if moved_to:
            archived = {"from": replace_of, "to": moved_to}
            try:  # 旧版の名前に付いていた別名は、新しい版の名前に引き継がない
                desktop_ini.remove_alias(os.path.dirname(replace_of), os.path.basename(replace_of))
            except (OSError, ValueError) as e:
                logging.warning("旧版の別名の解除に失敗: %s", e)

    try:
        dest = mover.move_file(src, dest_dir)
    except OSError as e:
        if archived:  # 移動に失敗したら旧版を元の場所へ戻す
            try:
                shutil.move(archived["to"], archived["from"])
            except OSError:
                logging.exception("旧版を戻せませんでした")
        raise HostError("MOVE_FAILED", f"移動に失敗: {e}")

    result = {
        "dest": dest,
        "destDir": os.path.dirname(dest),
        "finalName": os.path.basename(dest),
        "renamed": os.path.basename(dest) != os.path.basename(src),
        "archived": archived,
    }

    # ZIP の自動展開（展開に失敗しても、移動は成功として返す）
    extracted = None
    if options.get("unzip") and dest.lower().endswith(".zip"):
        try:
            extracted = zipper.extract_zip(dest, os.path.dirname(dest))
            result["extractedTo"] = extracted
        except (zipfile.BadZipFile, ValueError, OSError) as e:
            logging.warning("ZIP の展開に失敗: %s", e)
            result["unzipError"] = str(e)

    result["moveId"] = ctx.move_log.add(src, dest, meta=meta, archived=archived, extracted=extracted)
    if isinstance(display_name, str) and display_name.strip():
        try:
            desktop_ini.set_alias(os.path.dirname(dest), os.path.basename(dest), display_name)
        except (OSError, ValueError) as e:
            # 別名が付かなくても移動自体は成功として返す
            logging.warning("別名の設定に失敗: %s", e)
            result["aliasError"] = str(e)
    return result


def handle_undo(payload, ctx):
    move_id = _require_str(payload, "moveId")
    record = ctx.move_log.get(move_id)
    if record is None:
        raise HostError("UNDO_UNKNOWN", "この移動の記録が存在しません")
    if record["undone"]:
        raise HostError("UNDO_DONE", "取消済みです")
    dest = record["dest"]
    if not os.path.isfile(dest):
        raise HostError("DEST_MISSING", "移動後のファイルが存在しません（移動または削除された可能性があります）")

    original_dir = os.path.dirname(record["src"])
    try:
        restored = mover.move_file(dest, original_dir)
    except OSError as e:
        raise HostError("MOVE_FAILED", f"取消に失敗: {e}")
    try:
        desktop_ini.remove_alias(os.path.dirname(dest), os.path.basename(dest))
    except (OSError, ValueError) as e:
        logging.warning("別名の解除に失敗: %s", e)
    ctx.move_log.mark_undone(move_id)
    result = {"restoredTo": restored}

    # 旧版を退避していたら、元の場所へ戻す（その名前が空いているときだけ）
    archived = record.get("archived")
    if archived and os.path.isfile(archived["to"]) and not os.path.exists(archived["from"]):
        try:
            shutil.move(archived["to"], archived["from"])
            result["archivedRestored"] = archived["from"]
        except OSError as e:
            logging.warning("旧版を戻せませんでした: %s", e)
    # 展開したフォルダは、中身を消してしまわないよう残す
    if record.get("extractedTo") and os.path.isdir(record["extractedTo"]):
        result["extractedLeft"] = record["extractedTo"]
    return result


def handle_open_folder(payload, ctx):
    path = _require_str(payload, "path")
    if not os.path.exists(path):
        raise HostError("NOT_FOUND", "表示対象のパスが存在しません")
    path = os.path.normpath(path)
    if os.path.isfile(path):
        subprocess.Popen(f'explorer /select,"{path}"')
    else:
        subprocess.Popen(f'explorer "{path}"')
    return {}


def handle_set_alias(payload, ctx):
    path = _require_str(payload, "path")
    display_name = payload.get("displayName")
    if not pathguard.is_allowed(path, ctx.allowed_file):
        raise HostError("DEST_NOT_ALLOWED", "許可されていないフォルダのファイルです")
    if not os.path.isfile(path):
        raise HostError("NOT_FOUND", "ファイルが存在しません")
    folder, name = os.path.split(path)
    try:
        if isinstance(display_name, str) and display_name.strip():
            desktop_ini.set_alias(folder, name, display_name)
        else:
            desktop_ini.remove_alias(folder, name)
    except (OSError, ValueError) as e:
        raise HostError("ALIAS_FAILED", f"表示名を変更できません: {e}")
    return {}


def handle_delete_file(payload, ctx):
    """許可フォルダ内のファイルを、ごみ箱へ移す。すでに無ければ何もしない。"""
    path = _require_str(payload, "path")
    if not pathguard.is_allowed(path, ctx.allowed_file):
        raise HostError("DEST_NOT_ALLOWED", "許可されていないフォルダのファイルです")
    if not os.path.exists(path):
        return {"deleted": False}
    if not os.path.isfile(path):
        raise HostError("NOT_A_FILE", "ファイルではないため削除できません")
    folder, name = os.path.split(os.path.normpath(path))
    try:
        recycler.move_to_recycle_bin(os.path.normpath(path))
    except OSError as e:
        raise HostError("DELETE_FAILED", f"ファイルを削除できません: {e}")
    try:
        desktop_ini.remove_alias(folder, name)
    except (OSError, ValueError) as e:
        logging.warning("別名の解除に失敗: %s", e)
    return {"deleted": True}


MAX_EXISTS_PATHS = 2000


def handle_exists(payload, ctx):
    """許可フォルダ配下のパスについて、存在しないものを返す（許可外は確認せず、存在するものとして扱う）。"""
    paths = payload.get("paths")
    if not isinstance(paths, list) or len(paths) > MAX_EXISTS_PATHS or not all(isinstance(p, str) for p in paths):
        raise HostError("BAD_REQUEST", "paths は文字列の配列で指定してください")
    allowed = pathguard.load_allowed(ctx.allowed_file)
    missing = [p for p in paths if any(pathguard.is_under(p, r) for r in allowed) and not os.path.exists(p)]
    return {"missing": missing}


HANDLERS = {
    "ping": handle_ping,
    "pick_folder": handle_pick_folder,
    "move": handle_move,
    "undo": handle_undo,
    "open_folder": handle_open_folder,
    "set_alias": handle_set_alias,
    "exists": handle_exists,
    "delete_file": handle_delete_file,
}


def handle(request, ctx):
    """要求1件を処理して、応答の辞書を返す。例外は握りつぶさず error 応答にする。"""
    req_id = request.get("id") if isinstance(request, dict) else None
    try:
        if not isinstance(request, dict):
            raise HostError("BAD_REQUEST", "要求の形式が不正です")
        handler = HANDLERS.get(request.get("type"))
        if handler is None:
            raise HostError("UNKNOWN_TYPE", f"未対応の要求: {request.get('type')}")
        payload = request.get("payload")
        data = handler(payload if isinstance(payload, dict) else {}, ctx)
        return {"id": req_id, "ok": True, "data": data}
    except HostError as e:
        logging.info("エラー応答 %s: %s", e.code, e.message)
        return {"id": req_id, "ok": False, "error": {"code": e.code, "message": e.message}}
    except Exception as e:  # 想定外。ログに詳細を残す
        logging.exception("想定外のエラー")
        return {"id": req_id, "ok": False, "error": {"code": "INTERNAL", "message": f"ホストで予期しないエラー: {e}"}}


def main():
    logging.basicConfig(
        filename=os.path.join(BASE_DIR, "host.log"),
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        encoding="utf-8",
    )
    if sys.platform == "win32":
        # Windows は既定でテキストモード。長さ(4バイト)が \r\n 変換で壊れるのを防ぐ
        import msvcrt
        msvcrt.setmode(sys.stdin.fileno(), os.O_BINARY)
        msvcrt.setmode(sys.stdout.fileno(), os.O_BINARY)
    stdin, stdout = sys.stdin.buffer, sys.stdout.buffer
    ctx = Context()
    logging.info("ホスト起動 v%s", VERSION)
    try:
        while True:
            request = protocol.read_message(stdin)
            if request is None:
                break
            logging.info("受信 type=%s", request.get("type") if isinstance(request, dict) else "?")
            protocol.write_message(stdout, handle(request, ctx))
    except protocol.ProtocolError as e:
        logging.error("通信エラー: %s", e)
    except Exception:
        logging.exception("致命的なエラー")
    logging.info("ホスト終了")


if __name__ == "__main__":
    main()
