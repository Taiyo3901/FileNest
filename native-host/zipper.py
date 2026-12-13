"""ZIP の自動展開。

安全のため、展開の前にすべての項目を検査する（zip slip 対策）。
1つでも危ない項目があれば、何も展開せずに断る。
"""
import os
import shutil
import zipfile

import mover
import pathguard

MAX_FILES = 10000
MAX_TOTAL = 4 * 1024 ** 3  # 展開後の合計サイズの上限（4GiB）


def fix_name(info):
    """UTF-8 の印が無い項目名は、Windows 標準の圧縮（CP932）の日本語として読み直す。"""
    name = info.filename
    if info.flag_bits & 0x800:
        return name
    try:
        return name.encode("cp437").decode("cp932")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return name


def _safe_parts(name):
    """項目名を安全なパス部品に分ける。危ない名前なら ValueError。"""
    norm = name.replace("\\", "/")
    if norm.startswith("/") or (len(norm) > 1 and norm[1] == ":"):
        raise ValueError(f"絶対パスの項目があります: {name}")
    parts = [p for p in norm.split("/") if p not in ("", ".")]
    if any(p == ".." for p in parts):
        raise ValueError(f"親フォルダへ出る項目があります: {name}")
    return parts


def extract_zip(zip_path, parent_dir):
    """zip_path と同じ名前のフォルダを parent_dir に作って展開し、そのパスを返す。"""
    base = os.path.splitext(os.path.basename(zip_path))[0] or "zip"
    with zipfile.ZipFile(zip_path) as z:
        infos = z.infolist()
        if len(infos) > MAX_FILES:
            raise ValueError(f"項目が多すぎます（{len(infos)}件）")
        if sum(i.file_size for i in infos) > MAX_TOTAL:
            raise ValueError("展開後のサイズが大きすぎます")
        if any(i.flag_bits & 0x1 for i in infos):
            raise ValueError("パスワード付きの ZIP は展開できません")

        target = mover.unique_path(parent_dir, base)
        plan = []
        for info in infos:
            parts = _safe_parts(fix_name(info))
            if not parts:
                continue
            dest = os.path.join(target, *parts)
            if not pathguard.is_under(dest, target):
                raise ValueError(f"展開先の外へ出る項目があります: {info.filename}")
            plan.append((info, dest))

        os.makedirs(target)
        written = 0
        try:
            for info, dest in plan:
                if info.is_dir() or info.filename.endswith("/"):
                    os.makedirs(dest, exist_ok=True)
                    continue
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with z.open(info) as s, open(dest, "wb") as d:
                    while True:
                        block = s.read(1024 * 1024)
                        if not block:
                            break
                        written += len(block)
                        if written > MAX_TOTAL:
                            raise ValueError("展開後のサイズが大きすぎます")
                        d.write(block)
        except Exception:
            shutil.rmtree(target, ignore_errors=True)  # 途中までの展開結果を残さない
            raise
    return target
