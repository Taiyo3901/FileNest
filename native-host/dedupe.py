"""ハッシュによる重複チェック。

保存先フォルダ（配下を含む）に、同じ内容のファイルがあるかを調べる。
まずファイルサイズで絞り込み、同じサイズのものだけ SHA-256 を比べる（大きいファイルを無駄に読まないため）。
"""
import hashlib
import os

SKIP_DIRS = ("old",)  # 旧版の退避先は比べない
MAX_FILES = 20000      # 調べるファイル数の上限（巨大なフォルダで固まらないように）


def sha256_of(path, chunk=1024 * 1024):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while True:
            block = f.read(chunk)
            if not block:
                break
            h.update(block)
    return h.hexdigest()


def find_duplicate(src, folder):
    """folder 配下で src と同じ内容のファイルを探し、見つかったパスを返す。無ければ None。"""
    try:
        size = os.path.getsize(src)
    except OSError:
        return None
    if size == 0:
        return None  # 空ファイルはすべて同じ内容になってしまうので対象外
    src_real = os.path.normcase(os.path.realpath(src))
    src_hash = None
    seen = 0
    for root, dirs, files in os.walk(folder):
        dirs[:] = [d for d in dirs if d.lower() not in SKIP_DIRS]
        for name in files:
            if name.lower() == "desktop.ini":
                continue
            seen += 1
            if seen > MAX_FILES:
                return None
            path = os.path.join(root, name)
            if os.path.normcase(os.path.realpath(path)) == src_real:
                continue
            try:
                if os.path.getsize(path) != size:
                    continue
                if src_hash is None:
                    src_hash = sha256_of(src)
                if sha256_of(path) == src_hash:
                    return path
            except OSError:
                continue
    return None
