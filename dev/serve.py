"""画面プレビュー用のローカルサーバー（開発専用。拡張機能の本体には含まれない）。

    py -3 dev\\serve.py [ポート]      既定のポートは 8765

extension フォルダをそのまま配信し、HTML には chrome.* の模擬実装（mock-chrome.js）を差し込む。
これで Chrome に拡張機能を読み込まなくても、ブラウザで画面の見た目と操作を確認できる。
"""
import http.server
import os
import sys
from functools import partial

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTENSION = os.path.join(ROOT, "extension")
DEV = os.path.join(ROOT, "dev")
MOCK_TAG = b'<script src="/dev/mock-chrome.js"></script>'


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?", 1)[0].split("#", 1)[0]
        if path == "/":
            path = "/dev/index.html"
        if path.startswith("/dev/"):
            return os.path.join(DEV, path[len("/dev/"):].replace("/", os.sep))
        return super().translate_path(path)

    def do_GET(self):
        local = self.translate_path(self.path)
        if local.endswith(".html") and os.path.isfile(local) and self.path.startswith("/ui/"):
            body = open(local, "rb").read().replace(b"<head>", b"<head>" + MOCK_TAG, 1)
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")  # 編集した内容をすぐ反映する
        super().end_headers()


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    handler = partial(Handler, directory=EXTENSION)
    with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
        print(f"プレビュー: http://localhost:{port}/   （停止は Ctrl+C）")
        server.serve_forever()


if __name__ == "__main__":
    main()
