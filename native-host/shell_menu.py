"""エクスプローラーの右クリックメニューに項目を追加・解除する（HKCU のみ、管理者権限は不要）。

    py -3 shell_menu.py install
    py -3 shell_menu.py uninstall

Windows 11 では、項目は「その他のオプションを表示」を押した先のメニューに出る。
"""
import os
import sys

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = r"Software\Classes\*\shell"
ITEMS = [
    # (レジストリのキー名, メニューの表示, shellcmd.py に渡すコマンド)
    ("DlRouter.Rename", "表示名を変更", "rename"),
    ("DlRouter.OpenSource", "ダウンロード元のページを開く", "open-source"),
]


def pythonw_path():
    """コンソール画面を出さないよう、pythonw.exe があればそれを使う。"""
    exe = sys.executable
    candidate = os.path.join(os.path.dirname(exe), "pythonw.exe")
    return candidate if os.path.exists(candidate) else exe


def build_command(sub):
    return f'"{pythonw_path()}" "{os.path.join(BASE_DIR, "shellcmd.py")}" {sub} "%1"'


def install():
    import winreg
    for key, label, sub in ITEMS:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"{ROOT}\{key}") as k:
            winreg.SetValueEx(k, "", 0, winreg.REG_SZ, label)
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, rf"{ROOT}\{key}\command") as k:
            winreg.SetValueEx(k, "", 0, winreg.REG_SZ, build_command(sub))
    print("右クリックメニューを追加しました:", "、".join(label for _, label, _ in ITEMS))


def uninstall():
    import winreg
    for key, label, _ in ITEMS:
        for sub in (rf"{ROOT}\{key}\command", rf"{ROOT}\{key}"):
            try:
                winreg.DeleteKey(winreg.HKEY_CURRENT_USER, sub)
            except FileNotFoundError:
                pass
    print("右クリックメニューを解除しました")


def main(argv):
    if len(argv) == 2 and argv[1] == "install":
        install()
    elif len(argv) == 2 and argv[1] == "uninstall":
        uninstall()
    else:
        print(__doc__)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
