"""ファイルの移動・リネームを監視して、desktop.ini の別名を追従させる常駐プログラム。

watchdog が必要（任意）。入っていなければ、この機能だけが使えない。
    py -3 -m pip install watchdog
    py -3 watcher.py                    （手動で起動）
    py -3 install.py --watcher-on       （ログオン時に自動起動）
監視するのは allowed.json に入っているフォルダ（配下を含む）。
"""
import logging
import os
import sys
import time

import pathguard
import watcher_logic

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ALLOWED_FILE = os.path.join(BASE_DIR, "allowed.json")
REFRESH_SEC = 30  # 許可フォルダが増えたら、この間隔で監視対象に加える


def main(argv=None):
    # --allowed <ファイル>: 許可フォルダの一覧を別のファイルから読む（動作確認用）
    argv = list(sys.argv[1:] if argv is None else argv)
    allowed_file = ALLOWED_FILE
    refresh = REFRESH_SEC
    if "--allowed" in argv:
        allowed_file = argv[argv.index("--allowed") + 1]
    if "--refresh" in argv:
        refresh = float(argv[argv.index("--refresh") + 1])

    logging.basicConfig(
        filename=os.path.join(BASE_DIR, "watcher.log"),
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(message)s",
        encoding="utf-8",
    )
    try:
        from watchdog.events import FileSystemEventHandler
        from watchdog.observers import Observer
    except ImportError:
        msg = "watchdog が入っていないため、監視機能は使えません（py -3 -m pip install watchdog）"
        logging.error(msg)
        print(msg, file=sys.stderr)
        return 2

    tracker = watcher_logic.AliasTracker(allowed_file)

    class Handler(FileSystemEventHandler):
        def on_created(self, event):
            if event.is_directory:
                return
            try:
                if tracker.on_created(event.src_path):
                    logging.info("別名を付け直し: %s", event.src_path)
            except Exception:
                logging.exception("付け直しに失敗")

        def on_moved(self, event):
            if event.is_directory:
                return
            try:
                if watcher_logic.follow_move(event.src_path, event.dest_path, allowed_file):
                    logging.info("別名を追従: %s -> %s", event.src_path, event.dest_path)
            except Exception:
                logging.exception("追従に失敗")

        def on_deleted(self, event):
            if event.is_directory:
                return
            try:
                if tracker.on_deleted(event.src_path):
                    logging.info("別名を外しました（数秒以内に同名のファイルができれば付け直します）: %s", event.src_path)
            except Exception:
                logging.exception("削除の反映に失敗")

    observer = Observer()
    observer.start()
    watched = set()
    logging.info("監視を開始")
    try:
        while True:
            for root in pathguard.load_allowed(allowed_file):
                key = os.path.normcase(os.path.realpath(root))
                if key not in watched and os.path.isdir(root):
                    observer.schedule(Handler(), root, recursive=True)
                    watched.add(key)
                    logging.info("監視対象に追加: %s", root)
            time.sleep(refresh)
    except KeyboardInterrupt:
        pass
    finally:
        observer.stop()
        observer.join()
    return 0


if __name__ == "__main__":
    sys.exit(main())
