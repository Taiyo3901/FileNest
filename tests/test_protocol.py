import io
import json
import struct

import pytest

import protocol


def test_エンコードは先頭4バイトにリトルエンディアンの長さを付ける():
    data = protocol.encode_message({"a": 1})
    body = b'{"a": 1}'
    assert data[:4] == struct.pack("<I", len(body))
    assert data[4:] == body


def test_日本語はUTF8のまま入る():
    data = protocol.encode_message({"name": "請求書"})
    (length,) = struct.unpack("<I", data[:4])
    assert length == len(data) - 4
    assert json.loads(data[4:].decode("utf-8")) == {"name": "請求書"}


def test_エンコードしたものをデコードすると元に戻る():
    obj = {"id": "x", "type": "move", "payload": {"src": r"C:\a\b.pdf", "n": [1, 2]}}
    stream = io.BytesIO(protocol.encode_message(obj))
    assert protocol.read_message(stream) == obj


def test_複数メッセージを順に読める():
    stream = io.BytesIO(protocol.encode_message({"n": 1}) + protocol.encode_message({"n": 2}))
    assert protocol.read_message(stream) == {"n": 1}
    assert protocol.read_message(stream) == {"n": 2}
    assert protocol.read_message(stream) is None


def test_入力が空ならNone():
    assert protocol.read_message(io.BytesIO(b"")) is None


def test_長さの途中で途切れたらエラー():
    with pytest.raises(protocol.ProtocolError):
        protocol.read_message(io.BytesIO(b"\x05\x00"))


def test_本体が途中で途切れたらエラー():
    with pytest.raises(protocol.ProtocolError):
        protocol.read_message(io.BytesIO(struct.pack("<I", 10) + b"abc"))


def test_JSONでなければエラー():
    bad = b"not json"
    with pytest.raises(protocol.ProtocolError):
        protocol.read_message(io.BytesIO(struct.pack("<I", len(bad)) + bad))


def test_大きすぎる受信はエラー():
    with pytest.raises(protocol.ProtocolError):
        protocol.read_message(io.BytesIO(struct.pack("<I", protocol.MAX_INCOMING + 1)))


def test_1MiBを超える送信はエラー():
    with pytest.raises(protocol.ProtocolError):
        protocol.encode_message({"x": "a" * (protocol.MAX_OUTGOING + 1)})


def test_改行コードを含む長さでも壊れない():
    # 長さが 10 (= \n) のメッセージでも、バイナリのまま読めること
    obj = {"k": "v" * 2}  # {"k": "vv"} は 11 バイト。10 になるよう調整
    body = json.dumps({"k": "v"}, ensure_ascii=False)  # 10 バイト
    assert len(body.encode()) == 10
    stream = io.BytesIO(protocol.encode_message({"k": "v"}))
    assert protocol.read_message(stream) == {"k": "v"}
