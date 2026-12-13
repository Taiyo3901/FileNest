"""Native Messaging ホストを Chrome に登録する（HKCU のみ、管理者権限は不要）。

使い方:
    py -3 install.py                 （manifest.json の key で固定した既定のIDで登録）
    py -3 install.py <拡張機能ID>    （別のIDで登録したいとき）
    py -3 install.py --uninstall
    py -3 install.py --watcher-on    （別名の追従監視をログオン時に自動起動。watchdog が必要）
    py -3 install.py --watcher-off
"""
import json
import os
import re
import sys

HOST_NAME = "com.dlrouter.host"  # 製品名とは切り離した識別名（拡張機能側の host-client.js と一致させる）
REG_PATH = r"Software\Google\Chrome\NativeMessagingHosts" + "\\" + HOST_NAME
# extension/manifest.json の "key" から決まるID（フォルダの場所が変わっても変わらない）
DEFAULT_EXTENSION_ID = "ghcaceikenjeogcidkgflppkafjeobec"
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MANIFEST_PATH = os.path.join(BASE_DIR, "host-manifest.json")

_ID_RE = re.compile(r"^[a-p]{32}$")


def build_manifest(extension_id):
    return {
        "name": HOST_NAME,
        "description": "ダウンロード振り分けのネイティブホスト",
        "path": os.path.join(BASE_DIR, "host.bat"),
        "type": "stdio",
        "allowed_origins": [f"chrome-extension://{extension_id}/"],
    }


def install(extension_id):
    import winreg
    if not _ID_RE.match(extension_id):
        raise SystemExit("拡張機能IDは a〜p の32文字です。chrome://extensions で確認してください。")
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(build_manifest(extension_id), f, ensure_ascii=False, indent=2)
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, REG_PATH) as key:
        winreg.SetValueEx(key, "", 0, winreg.REG_SZ, MANIFEST_PATH)
    print(f"登録しました: HKCU\\{REG_PATH}")
    print(f"マニフェスト: {MANIFEST_PATH}")


def uninstall():
    import winreg
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, REG_PATH)
        print("登録を解除しました")
    except FileNotFoundError:
        print("登録されていませんでした")
    if os.path.exists(MANIFEST_PATH):
        os.remove(MANIFEST_PATH)


RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
RUN_NAME = "DlRouterWatcher"


def watcher_on():
    """ログオン時に watcher.py を自動起動する（HKCU の Run）。watchdog が必要。"""
    import winreg
    exe = sys.executable
    pythonw = os.path.join(os.path.dirname(exe), "pythonw.exe")
    exe = pythonw if os.path.exists(pythonw) else exe
    command = f'"{exe}" "{os.path.join(BASE_DIR, "watcher.py")}"'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
        winreg.SetValueEx(key, RUN_NAME, 0, winreg.REG_SZ, command)
    print("ログオン時に監視を自動起動するよう登録しました（次回のログオンから有効）")
    print("今すぐ起動するには:  py -3 watcher.py")


def watcher_off():
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:
            winreg.DeleteValue(key, RUN_NAME)
        print("監視の自動起動を解除しました")
    except FileNotFoundError:
        print("自動起動は登録されていませんでした")


def main(argv):
    if len(argv) == 2 and argv[1] == "--watcher-on":
        watcher_on()
    elif len(argv) == 2 and argv[1] == "--watcher-off":
        watcher_off()
    elif len(argv) == 2 and argv[1] == "--uninstall":
        uninstall()
    elif len(argv) == 2:
        install(argv[1])
    elif len(argv) == 1:
        install(DEFAULT_EXTENSION_ID)
    else:
        print(__doc__)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
