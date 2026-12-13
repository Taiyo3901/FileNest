"""フォルダ選択ダイアログ（tkinter）。"""
import os


def pick_folder(initial_dir=None, title="保存先フォルダを選んでください"):
    """選ばれたフォルダのパスを返す。キャンセルされたら None。"""
    import tkinter as tk
    from tkinter import filedialog

    root = tk.Tk()
    root.withdraw()
    # ブラウザの後ろに隠れないよう、最前面に出す
    root.attributes("-topmost", True)
    root.update()
    try:
        kwargs = {"parent": root, "title": title, "mustexist": True}
        if initial_dir and os.path.isdir(initial_dir):
            kwargs["initialdir"] = initial_dir
        path = filedialog.askdirectory(**kwargs)
    finally:
        root.destroy()
    return os.path.normpath(path) if path else None
