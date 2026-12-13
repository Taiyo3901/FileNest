"""Native Messaging の入出力。

形式: 先頭4バイトのリトルエンディアン長 + UTF-8 の JSON。
stdout にはプロトコル以外を絶対に書かない（ログは host.log へ）。
"""
import json
import struct

# Chrome → ホストは最大 64MiB、ホスト → Chrome は最大 1MiB
MAX_INCOMING = 64 * 1024 * 1024
MAX_OUTGOING = 1024 * 1024


class ProtocolError(Exception):
    """メッセージの形式が壊れているときに投げる。"""


def encode_message(obj):
    """辞書などを「長さ4バイト + JSON」のバイト列にする。"""
    body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
    if len(body) > MAX_OUTGOING:
        raise ProtocolError("送信データが 1MiB を超えています")
    return struct.pack("<I", len(body)) + body


def _read_exact(stream, n):
    """ちょうど n バイト読む。途中で途切れたら ProtocolError、最初から空なら b'' を返す。"""
    data = b""
    while len(data) < n:
        chunk = stream.read(n - len(data))
        if not chunk:
            if not data:
                return b""
            raise ProtocolError("メッセージが途中で途切れました")
        data += chunk
    return data


def read_message(stream):
    """1件読み取る。入力が閉じられていたら None を返す。"""
    header = _read_exact(stream, 4)
    if not header:
        return None
    (length,) = struct.unpack("<I", header)
    if length > MAX_INCOMING:
        raise ProtocolError("受信データが大きすぎます")
    body = _read_exact(stream, length) if length else b""
    if length and not body:
        raise ProtocolError("メッセージ本体がありません")
    try:
        return json.loads(body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as e:
        raise ProtocolError(f"JSON として読めません: {e}")


def write_message(stream, obj):
    """1件書き込んで flush する。"""
    stream.write(encode_message(obj))
    stream.flush()
