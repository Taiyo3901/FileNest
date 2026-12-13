"""エクスプローラーの右クリックメニューから呼ばれるコマンド。

    shellcmd.py rename      "<ファイル>"   表示名を変更
    shellcmd.py open-source "<ファイル>"   ダウンロード元のページを開く
"""
import os
import sys
import webbrowser

import desktop_ini
import mover
import pathguard

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ALLOWED_FILE = os.path.join(BASE_DIR, "allowed.json")
MOVES_FILE = os.path.join(BASE_DIR, "moves.json")


def read_zone_identifier(path):
    """ブラウザが付けた Zone.Identifier から、ダウンロード元の URL を読む（ReferrerUrl 優先）。"""
    try:
        with open(path + ":Zone.Identifier", "r", encoding="utf-8", errors="replace") as f:
            text = f.read()
    except OSError:
        return None
    values = {}
    for line in text.splitlines():
        if "=" in line:
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip()
    return values.get("ReferrerUrl") or values.get("HostUrl")


def find_source_url(path, move_log):
    """ダウンロード元のページの URL を返す。①移動の記録 ②Zone.Identifier の順に探す。"""
    record = move_log.find_by_dest(path)
    if record:
        url = (record.get("meta") or {}).get("pageUrl")
        if url:
            return url
    return read_zone_identifier(path)


def is_web_url(url):
    return isinstance(url, str) and url.lower().startswith(("http://", "https://"))


def _message(title, text, error=False):
    import tkinter as tk
    from tkinter import messagebox
    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    (messagebox.showerror if error else messagebox.showinfo)(title, text, parent=root)
    root.destroy()


def cmd_rename(path):
    if not os.path.isfile(path):
        return _message("表示名を変更", "ファイルが見つかりません。", error=True)
    if not pathguard.is_allowed(path, ALLOWED_FILE):
        return _message("表示名を変更", "このファイルは、振り分けの保存先として許可されたフォルダにありません。", error=True)
    folder, name = os.path.split(path)
    current = desktop_ini.read_aliases(folder).get(name, name)

    import tkinter as tk
    from tkinter import simpledialog
    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    new = simpledialog.askstring(
        "表示名を変更",
        f"エクスプローラーでの表示名を入力してください。\n空にすると、元のファイル名の表示に戻ります。\n\n元のファイル名: {name}",
        initialvalue=current,
        parent=root,
    )
    root.destroy()
    if new is None:
        return
    try:
        if new.strip():
            desktop_ini.set_alias(folder, name, new)
        else:
            desktop_ini.remove_alias(folder, name)
    except (OSError, ValueError) as e:
        _message("表示名を変更", f"変更できませんでした: {e}", error=True)


def cmd_open_source(path):
    url = find_source_url(path, mover.MoveLog(MOVES_FILE))
    if not is_web_url(url):
        return _message("ダウンロード元のページを開く", "このファイルのダウンロード元の記録が見つかりません。", error=True)
    webbrowser.open(url)


def main(argv):
    if len(argv) != 3 or argv[1] not in ("rename", "open-source"):
        print(__doc__)
        return 1
    path = os.path.abspath(argv[2])
    (cmd_rename if argv[1] == "rename" else cmd_open_source)(path)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
