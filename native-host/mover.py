"""ファイルの移動、連番付与、移動履歴（元に戻す用）。"""
import json
import os
import shutil
import uuid

MAX_LOG = 200


def unique_path(directory, name):
    """directory 内で重複しないパスを返す。重複したら「name (1).ext」のように連番を付ける。"""
    base, ext = os.path.splitext(name)
    candidate = os.path.join(directory, name)
    n = 1
    while os.path.exists(candidate):
        candidate = os.path.join(directory, f"{base} ({n}){ext}")
        n += 1
    return candidate


def move_file(src, dest_dir):
    """src を dest_dir へ移動し、移動後のパスを返す。フォルダが無ければ作る。"""
    os.makedirs(dest_dir, exist_ok=True)
    dest = unique_path(dest_dir, os.path.basename(src))
    shutil.move(src, dest)
    return dest


class MoveLog:
    """直近の移動を moves.json に残す。「元に戻す」で、記録にある移動だけを対象にするため。"""

    def __init__(self, path):
        self.path = path

    def _load(self):
        try:
            with open(self.path, "r", encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, list) else []
        except (OSError, json.JSONDecodeError):
            return []

    def _save(self, items):
        tmp = self.path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(items[-MAX_LOG:], f, ensure_ascii=False, indent=2)
        os.replace(tmp, self.path)

    def add(self, src, dest, meta=None, archived=None, extracted=None):
        """移動を記録する。meta はダウンロード元の情報、archived は退避した旧版、extracted は ZIP の展開先。"""
        move_id = uuid.uuid4().hex
        items = self._load()
        items.append({
            "moveId": move_id, "src": src, "dest": dest, "undone": False,
            "meta": meta or {}, "archived": archived, "extractedTo": extracted,
        })
        self._save(items)
        return move_id

    def find_by_dest(self, dest):
        """dest に移動した最新の（取り消していない）記録を返す。"""
        key = os.path.normcase(os.path.realpath(dest))
        for item in reversed(self._load()):
            if not item.get("undone") and os.path.normcase(os.path.realpath(item["dest"])) == key:
                return item
        return None

    def get(self, move_id):
        for item in self._load():
            if item["moveId"] == move_id:
                return item
        return None

    def mark_undone(self, move_id):
        items = self._load()
        for item in items:
            if item["moveId"] == move_id:
                item["undone"] = True
        self._save(items)
