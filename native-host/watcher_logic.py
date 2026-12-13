"""ファイルの移動・リネームに desktop.ini の別名を追従させる処理。

watchdog に依存しない部分だけをここに置く（テストしやすくするため）。
"""
import os

import desktop_ini
import pathguard


def _find_alias(folder, name):
    for key, value in desktop_ini.read_aliases(folder).items():
        if key.lower() == name.lower():
            return value
    return None


def follow_move(src, dst, allowed_file):
    """src から dst へ移動・リネームされたファイルの別名を引き継ぐ。引き継いだら True。

    - dst が許可フォルダの外なら、別名は引き継がず消すだけ（許可外のフォルダに desktop.ini を作らない）。
    - フォルダの移動は対象外（desktop.ini はフォルダと一緒に動くため）。
    """
    if os.path.isdir(dst):
        return False
    src_dir, src_name = os.path.split(src)
    alias = _find_alias(src_dir, src_name)
    if alias is None:
        return False
    desktop_ini.remove_alias(src_dir, src_name)
    if os.path.isfile(dst) and pathguard.is_allowed(dst, allowed_file):
        desktop_ini.set_alias(os.path.dirname(dst), os.path.basename(dst), alias)
        return True
    return False


class AliasTracker:
    """別のフォルダへの移動（Windows では「削除」と「作成」の2つの出来事として届く）に別名を追従させる。

    ファイルが消えたら別名を desktop.ini から外して数秒だけ覚えておき、
    同じ名前のファイルが許可フォルダに作られたら、その別名を付け直す。
    本当に削除されただけなら、時間切れで忘れる。
    """

    def __init__(self, allowed_file, window=5.0, clock=None):
        import time
        self.allowed_file = allowed_file
        self.window = window
        self.clock = clock or time.monotonic
        self.pending = {}  # 小文字のファイル名 -> (別名, 時刻)

    def _purge(self):
        now = self.clock()
        for key in [k for k, (_, t) in self.pending.items() if now - t > self.window]:
            del self.pending[key]

    def on_deleted(self, path):
        """別名の行を外して覚える。外したら True。"""
        self._purge()
        if os.path.exists(path):
            return False
        folder, name = os.path.split(path)
        alias = _find_alias(folder, name)
        if alias is None:
            return False
        desktop_ini.remove_alias(folder, name)
        self.pending[name.lower()] = (alias, self.clock())
        return True

    def on_created(self, path):
        """覚えていた別名を、作られたファイルに付け直す。付けたら True。"""
        self._purge()
        if not os.path.isfile(path):
            return False
        name = os.path.basename(path)
        entry = self.pending.get(name.lower())
        if entry is None or not pathguard.is_allowed(path, self.allowed_file):
            return False
        del self.pending[name.lower()]
        desktop_ini.set_alias(os.path.dirname(path), name, entry[0])
        return True


def follow_delete(path):
    """ファイルが無くなったら、残っている別名の行を消す。消したら True。"""
    if os.path.exists(path):
        return False
    folder, name = os.path.split(path)
    if _find_alias(folder, name) is None:
        return False
    desktop_ini.remove_alias(folder, name)
    return True
