"""更新版の旧版退避。

同じ URL から再ダウンロードして中身が変わっていたら、旧版を保存先の old\\ フォルダへ退避する。
新しいファイルは、元の名前のまま置ける。
"""
import datetime
import os
import shutil

import dedupe
import mover

OLD_DIR = "old"


def archive_old(old_path, new_src, dest_dir):
    """旧版を old\\ へ退避して、退避先のパスを返す。退避しない場合は None。

    退避しない条件: 旧版が無い／保存先と別のフォルダにある／中身が同じ。
    """
    if not os.path.isfile(old_path):
        return None
    same_dir = os.path.normcase(os.path.realpath(os.path.dirname(old_path))) == \
        os.path.normcase(os.path.realpath(dest_dir))
    if not same_dir:
        return None
    if dedupe.sha256_of(old_path) == dedupe.sha256_of(new_src):
        return None

    old_dir = os.path.join(os.path.dirname(old_path), OLD_DIR)
    os.makedirs(old_dir, exist_ok=True)
    # 旧版の更新日時を名前に入れて、いつの版かが分かるようにする
    stamp = datetime.datetime.fromtimestamp(os.path.getmtime(old_path)).strftime("%Y%m%d-%H%M")
    base, ext = os.path.splitext(os.path.basename(old_path))
    target = mover.unique_path(old_dir, f"{base} ({stamp}){ext}")
    shutil.move(old_path, target)
    return target
