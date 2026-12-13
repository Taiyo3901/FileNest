import os

import pytest

import desktop_ini
import mover
import pathguard
import shellcmd
import watcher_logic


@pytest.fixture
def env(tmp_path):
    root = tmp_path / "work"
    (root / "sub").mkdir(parents=True)
    allowed = str(tmp_path / "allowed.json")
    pathguard.add_allowed(allowed, str(root))
    return {"root": root, "allowed": allowed, "tmp": tmp_path}


def put(path, text="x"):
    path.write_text(text, encoding="utf-8")
    return str(path)


# ---------- 移動・リネームの追従 ----------

def test_リネームすると別名が新しい名前に移る(env):
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    new = str(env["root"] / "b.pdf")
    os.rename(old, new)
    assert watcher_logic.follow_move(old, new, env["allowed"]) is True
    assert desktop_ini.read_aliases(str(env["root"])) == {"b.pdf": "請求書"}


def test_別のフォルダへ移動しても別名が追従する(env):
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    new = str(env["root"] / "sub" / "a.pdf")
    os.rename(old, new)
    watcher_logic.follow_move(old, new, env["allowed"])
    assert desktop_ini.read_aliases(str(env["root"])) == {}
    assert desktop_ini.read_aliases(str(env["root"] / "sub")) == {"a.pdf": "請求書"}


def test_許可フォルダの外へ移動したら別名は消えるだけで外にdesktop_iniを作らない(env):
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    outside = env["tmp"] / "outside"
    outside.mkdir()
    new = str(outside / "a.pdf")
    os.rename(old, new)
    assert watcher_logic.follow_move(old, new, env["allowed"]) is False
    assert desktop_ini.read_aliases(str(env["root"])) == {}
    assert not (outside / "desktop.ini").exists()


def test_別名が無いファイルの移動は何もしない(env):
    old = put(env["root"] / "a.pdf")
    new = str(env["root"] / "b.pdf")
    os.rename(old, new)
    assert watcher_logic.follow_move(old, new, env["allowed"]) is False
    assert not (env["root"] / "desktop.ini").exists()


def test_フォルダの移動は対象外(env):
    d = env["root"] / "d"
    d.mkdir()
    assert watcher_logic.follow_move(str(env["root"] / "x"), str(d), env["allowed"]) is False


def test_ファイルが消えたら別名の行も消える(env):
    p = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    os.remove(p)
    assert watcher_logic.follow_delete(p) is True
    assert desktop_ini.read_aliases(str(env["root"])) == {}


def test_ファイルが残っていれば削除扱いにしない(env):
    p = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    assert watcher_logic.follow_delete(p) is False


# ---------- 削除と作成として届く移動（Windows の別フォルダへの移動） ----------

class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now


def test_削除と作成の組で別フォルダへの移動に別名が追従する(env):
    tracker = watcher_logic.AliasTracker(env["allowed"], clock=FakeClock())
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    new = str(env["root"] / "sub" / "a.pdf")
    os.rename(old, new)
    assert tracker.on_deleted(old) is True
    assert desktop_ini.read_aliases(str(env["root"])) == {}
    assert tracker.on_created(new) is True
    assert desktop_ini.read_aliases(str(env["root"] / "sub")) == {"a.pdf": "請求書"}


def test_作成が時間切れなら別名は戻らない(env):
    clock = FakeClock()
    tracker = watcher_logic.AliasTracker(env["allowed"], window=5.0, clock=clock)
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    os.remove(old)
    tracker.on_deleted(old)
    clock.now = 6.0
    again = put(env["root"] / "sub" / "a.pdf")
    assert tracker.on_created(again) is False
    assert desktop_ini.read_aliases(str(env["root"] / "sub")) == {}


def test_許可フォルダの外に作られても別名は付けない(env):
    tracker = watcher_logic.AliasTracker(env["allowed"], clock=FakeClock())
    old = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    os.remove(old)
    tracker.on_deleted(old)
    outside = env["tmp"] / "outside"
    outside.mkdir()
    assert tracker.on_created(put(outside / "a.pdf")) is False
    assert not (outside / "desktop.ini").exists()


def test_別名が無いファイルの削除は覚えない(env):
    tracker = watcher_logic.AliasTracker(env["allowed"], clock=FakeClock())
    p = put(env["root"] / "a.pdf")
    os.remove(p)
    assert tracker.on_deleted(p) is False
    assert tracker.pending == {}


def test_ファイルが残っているなら削除扱いにしない(env):
    tracker = watcher_logic.AliasTracker(env["allowed"], clock=FakeClock())
    p = put(env["root"] / "a.pdf")
    desktop_ini.set_alias(str(env["root"]), "a.pdf", "請求書")
    assert tracker.on_deleted(p) is False
    assert desktop_ini.read_aliases(str(env["root"])) == {"a.pdf": "請求書"}


# ---------- ダウンロード元の特定（右クリックメニュー用） ----------

def test_移動の記録からダウンロード元のページを引く(env):
    log = mover.MoveLog(str(env["tmp"] / "moves.json"))
    dest = put(env["root"] / "a.pdf")
    log.add("C:\\dl\\a.pdf", dest, meta={"pageUrl": "https://example.com/page"})
    assert shellcmd.find_source_url(dest, log) == "https://example.com/page"


def test_取り消した移動の記録は使わない(env):
    log = mover.MoveLog(str(env["tmp"] / "moves.json"))
    dest = put(env["root"] / "a.pdf")
    move_id = log.add("C:\\dl\\a.pdf", dest, meta={"pageUrl": "https://example.com/page"})
    log.mark_undone(move_id)
    assert log.find_by_dest(dest) is None


def test_記録が無ければZoneIdentifierのReferrerUrlを使う(env, monkeypatch):
    log = mover.MoveLog(str(env["tmp"] / "moves.json"))
    p = put(env["root"] / "a.pdf")
    monkeypatch.setattr(shellcmd, "read_zone_identifier", lambda path: "https://example.com/from-zone")
    assert shellcmd.find_source_url(p, log) == "https://example.com/from-zone"


def test_ZoneIdentifierを読める(env):
    p = put(env["root"] / "a.pdf")
    try:
        with open(p + ":Zone.Identifier", "w", encoding="utf-8") as f:
            f.write("[ZoneTransfer]\nZoneId=3\nReferrerUrl=https://example.com/ref\nHostUrl=https://cdn.example.com/a.pdf\n")
    except OSError:
        pytest.skip("代替データストリームを使えない環境")
    assert shellcmd.read_zone_identifier(p) == "https://example.com/ref"


def test_ZoneIdentifierが無ければNone(env):
    assert shellcmd.read_zone_identifier(put(env["root"] / "a.pdf")) is None


def test_開くのはhttpとhttpsだけ():
    assert shellcmd.is_web_url("https://example.com/")
    assert shellcmd.is_web_url("http://example.com/")
    assert not shellcmd.is_web_url("file:///C:/Windows/System32/calc.exe")
    assert not shellcmd.is_web_url("javascript:alert(1)")
    assert not shellcmd.is_web_url(None)
