import os

import pytest

import dedupe
import desktop_ini
import host
import pathguard
import versioning


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)
    return str(path)


# ---------- 重複チェック（dedupe.py） ----------

def test_同じ内容のファイルを見つける(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "同じ中身")
    existing = write(tmp_path / "dst" / "別名.txt", "同じ中身")
    assert dedupe.find_duplicate(src, str(tmp_path / "dst")) == existing


def test_サイズが同じでも中身が違えば重複ではない(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "aaaa")
    write(tmp_path / "dst" / "b.txt", "bbbb")
    assert dedupe.find_duplicate(src, str(tmp_path / "dst")) is None


def test_サブフォルダの重複も見つかる(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "x" * 100)
    existing = write(tmp_path / "dst" / "sub" / "deep" / "c.txt", "x" * 100)
    assert dedupe.find_duplicate(src, str(tmp_path / "dst")) == existing


def test_oldフォルダの旧版は重複とみなさない(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "旧版と同じ")
    write(tmp_path / "dst" / "old" / "a (x).txt", "旧版と同じ")
    assert dedupe.find_duplicate(src, str(tmp_path / "dst")) is None


def test_空ファイルは対象外(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "")
    write(tmp_path / "dst" / "b.txt", "")
    assert dedupe.find_duplicate(src, str(tmp_path / "dst")) is None


def test_保存先が無くても落ちない(tmp_path):
    src = write(tmp_path / "dl" / "a.txt", "x")
    assert dedupe.find_duplicate(src, str(tmp_path / "none")) is None


# ---------- 旧版の退避（versioning.py） ----------

def test_中身が違えば旧版をoldへ退避する(tmp_path):
    old = write(tmp_path / "dst" / "r.pdf", "旧")
    new = write(tmp_path / "dl" / "r.pdf", "新")
    archived = versioning.archive_old(old, new, str(tmp_path / "dst"))
    assert archived and os.path.dirname(archived) == str(tmp_path / "dst" / "old")
    assert not os.path.exists(old)
    assert open(archived, encoding="utf-8").read() == "旧"


def test_中身が同じなら退避しない(tmp_path):
    old = write(tmp_path / "dst" / "r.pdf", "同じ")
    new = write(tmp_path / "dl" / "r.pdf", "同じ")
    assert versioning.archive_old(old, new, str(tmp_path / "dst")) is None
    assert os.path.exists(old)


def test_旧版が別のフォルダにあれば退避しない(tmp_path):
    old = write(tmp_path / "elsewhere" / "r.pdf", "旧")
    new = write(tmp_path / "dl" / "r.pdf", "新")
    assert versioning.archive_old(old, new, str(tmp_path / "dst")) is None


def test_旧版が無ければ退避しない(tmp_path):
    new = write(tmp_path / "dl" / "r.pdf", "新")
    assert versioning.archive_old(str(tmp_path / "dst" / "none.pdf"), new, str(tmp_path / "dst")) is None


# ---------- ホスト経由（move / undo のオプション） ----------

@pytest.fixture
def env(tmp_path):
    base = tmp_path / "base"
    base.mkdir()
    dest_root = tmp_path / "work"
    dest_root.mkdir()
    ctx = host.Context(str(base))
    pathguard.add_allowed(ctx.allowed_file, str(dest_root))
    (tmp_path / "dl").mkdir()
    return {"ctx": ctx, "dl": tmp_path / "dl", "dest": dest_root}


def move(env, src, **kw):
    payload = {"src": src, "destDir": str(env["dest"]), **kw}
    return host.handle({"id": "1", "type": "move", "payload": payload}, env["ctx"])


def test_dedupeオプションで重複はダウンロード側が消え既存の場所が返る(env):
    existing = write(env["dest"] / "keep.txt", "同じ")
    src = write(env["dl"] / "a.txt", "同じ")
    res = move(env, src, options={"dedupe": True})
    assert res["ok"] and res["data"]["duplicate"] is True
    assert res["data"]["existing"] == existing
    assert not os.path.exists(src) and os.path.exists(existing)


def test_dedupeオプションが無ければ重複しても移動する(env):
    write(env["dest"] / "keep.txt", "同じ")
    src = write(env["dl"] / "a.txt", "同じ")
    res = move(env, src)
    assert res["ok"] and "duplicate" not in res["data"]


def test_dedupeで重複でなければ普通に移動する(env):
    write(env["dest"] / "keep.txt", "違う")
    src = write(env["dl"] / "a.txt", "同じ")
    assert move(env, src, options={"dedupe": True})["data"]["finalName"] == "a.txt"


def test_replaceOfで旧版が退避され新版が元の名前で置かれる(env):
    old = write(env["dest"] / "r.pdf", "旧")
    src = write(env["dl"] / "r.pdf", "新")
    res = move(env, src, options={"replaceOf": old})
    assert res["ok"], res
    assert res["data"]["finalName"] == "r.pdf" and res["data"]["archived"]["from"] == old
    assert open(old, encoding="utf-8").read() == "新"
    assert open(res["data"]["archived"]["to"], encoding="utf-8").read() == "旧"


def test_replaceOfで旧版の別名は新しい版に引き継がれない(env):
    old = write(env["dest"] / "r.pdf", "旧")
    desktop_ini.set_alias(str(env["dest"]), "r.pdf", "旧の別名")
    src = write(env["dl"] / "r.pdf", "新")
    move(env, src, options={"replaceOf": old})
    assert desktop_ini.read_aliases(str(env["dest"])) == {}


def test_replaceOfが許可外のパスなら無視して連番になる(env, tmp_path):
    outside = write(tmp_path / "outside" / "r.pdf", "旧")
    write(env["dest"] / "r.pdf", "別")
    src = write(env["dl"] / "r.pdf", "新")
    res = move(env, src, options={"replaceOf": outside})
    assert res["data"]["archived"] is None and res["data"]["finalName"] == "r (1).pdf"
    assert os.path.exists(outside)


def test_元に戻すと退避した旧版も戻る(env):
    old = write(env["dest"] / "r.pdf", "旧")
    src = write(env["dl"] / "r.pdf", "新")
    res = move(env, src, options={"replaceOf": old})
    undo = host.handle({"id": "2", "type": "undo", "payload": {"moveId": res["data"]["moveId"]}}, env["ctx"])
    assert undo["ok"] and undo["data"]["archivedRestored"] == old
    assert open(old, encoding="utf-8").read() == "旧"
    assert open(src, encoding="utf-8").read() == "新"


def test_メタ情報が移動の記録に残る(env):
    src = write(env["dl"] / "a.txt", "x")
    res = move(env, src, meta={"pageUrl": "https://example.com/p", "fileUrl": "https://cdn/x", "bad": 1})
    rec = env["ctx"].move_log.get(res["data"]["moveId"])
    assert rec["meta"] == {"pageUrl": "https://example.com/p", "fileUrl": "https://cdn/x"}
