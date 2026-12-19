"""host.handle の結合テスト（ファイル移動から別名、元に戻すまで）。"""
import os

import pytest

import desktop_ini
import host
import pathguard


@pytest.fixture
def env(tmp_path):
    base = tmp_path / "base"
    base.mkdir()
    downloads = tmp_path / "Downloads"
    downloads.mkdir()
    dest_root = tmp_path / "work"
    dest_root.mkdir()
    ctx = host.Context(str(base))
    pathguard.add_allowed(ctx.allowed_file, str(dest_root))
    return {"ctx": ctx, "downloads": downloads, "dest": dest_root, "tmp": tmp_path}


def make_file(folder, name, text="中身"):
    p = folder / name
    p.write_text(text, encoding="utf-8")
    return str(p)


def req(type_, payload):
    return {"id": "r1", "type": type_, "payload": payload}


def test_pingは版を返す(env):
    res = host.handle(req("ping", {}), env["ctx"])
    assert res["ok"] and res["id"] == "r1" and "version" in res["data"]


def test_未知のtypeはエラー(env):
    res = host.handle(req("nope", {}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "UNKNOWN_TYPE"


def test_形式が壊れた要求でも落ちない(env):
    res = host.handle("文字列", env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "BAD_REQUEST"


def test_許可フォルダへ移動して別名が付く(env):
    src = make_file(env["downloads"], "report.pdf")
    res = host.handle(req("move", {"src": src, "destDir": str(env["dest"]), "displayName": "請求書.pdf"}), env["ctx"])
    assert res["ok"], res
    dest = res["data"]["dest"]
    assert os.path.isfile(dest) and not os.path.exists(src)
    # 元のファイル名は変わらず、別名だけが desktop.ini に入る
    assert os.path.basename(dest) == "report.pdf"
    assert desktop_ini.read_aliases(str(env["dest"])) == {"report.pdf": "請求書.pdf"}


def test_許可されていないフォルダへは移動できない(env):
    src = make_file(env["downloads"], "a.pdf")
    evil = env["tmp"] / "evil"
    res = host.handle(req("move", {"src": src, "destDir": str(evil)}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "DEST_NOT_ALLOWED"
    assert os.path.exists(src)


def test_ドットドットで許可外へ出る移動は拒否(env):
    src = make_file(env["downloads"], "a.pdf")
    res = host.handle(req("move", {"src": src, "destDir": str(env["dest"] / ".." / "evil")}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "DEST_NOT_ALLOWED"


def test_同名があれば連番で移動し応答にも反映される(env):
    make_file(env["dest"], "a.pdf", "旧")
    src = make_file(env["downloads"], "a.pdf", "新")
    res = host.handle(req("move", {"src": src, "destDir": str(env["dest"])}), env["ctx"])
    assert res["data"]["finalName"] == "a (1).pdf" and res["data"]["renamed"] is True


def test_元ファイルが無ければエラー(env):
    res = host.handle(req("move", {"src": str(env["downloads"] / "none.pdf"), "destDir": str(env["dest"])}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "SRC_NOT_FOUND"


def test_元に戻すと別名も消える(env):
    src = make_file(env["downloads"], "a.pdf")
    moved = host.handle(req("move", {"src": src, "destDir": str(env["dest"]), "displayName": "表示"}), env["ctx"])
    move_id = moved["data"]["moveId"]
    res = host.handle(req("undo", {"moveId": move_id}), env["ctx"])
    assert res["ok"], res
    assert os.path.isfile(src)
    assert not os.path.exists(moved["data"]["dest"])
    assert desktop_ini.read_aliases(str(env["dest"])) == {}


def test_元に戻すは2回できない(env):
    src = make_file(env["downloads"], "a.pdf")
    move_id = host.handle(req("move", {"src": src, "destDir": str(env["dest"])}), env["ctx"])["data"]["moveId"]
    host.handle(req("undo", {"moveId": move_id}), env["ctx"])
    res = host.handle(req("undo", {"moveId": move_id}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "UNDO_DONE"


def test_記録に無い移動は元に戻せない(env):
    res = host.handle(req("undo", {"moveId": "unknown"}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "UNDO_UNKNOWN"


def test_元に戻すときダウンロードフォルダに同名があれば連番(env):
    src = make_file(env["downloads"], "a.pdf", "A")
    move_id = host.handle(req("move", {"src": src, "destDir": str(env["dest"])}), env["ctx"])["data"]["moveId"]
    make_file(env["downloads"], "a.pdf", "別のa")  # 同名が新しくできた
    res = host.handle(req("undo", {"moveId": move_id}), env["ctx"])
    assert os.path.basename(res["data"]["restoredTo"]) == "a (1).pdf"


def test_表示名の変更と解除(env):
    src = make_file(env["downloads"], "a.pdf")
    dest = host.handle(req("move", {"src": src, "destDir": str(env["dest"]), "displayName": "旧"}), env["ctx"])["data"]["dest"]
    assert host.handle(req("set_alias", {"path": dest, "displayName": "新"}), env["ctx"])["ok"]
    assert desktop_ini.read_aliases(str(env["dest"])) == {"a.pdf": "新"}
    assert host.handle(req("set_alias", {"path": dest, "displayName": ""}), env["ctx"])["ok"]
    assert desktop_ini.read_aliases(str(env["dest"])) == {}


def test_許可外のファイルの表示名は変えられない(env):
    outside = make_file(env["tmp"], "x.pdf")
    res = host.handle(req("set_alias", {"path": outside, "displayName": "x"}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "DEST_NOT_ALLOWED"


def test_フォルダ選択は許可リストに追加される(env, monkeypatch):
    import picker
    chosen = env["tmp"] / "picked"
    chosen.mkdir()
    monkeypatch.setattr(picker, "pick_folder", lambda initial=None: str(chosen))
    res = host.handle(req("pick_folder", {}), env["ctx"])
    assert res["ok"] and pathguard.is_allowed(str(chosen), env["ctx"].allowed_file)


def test_フォルダ選択のキャンセル(env, monkeypatch):
    import picker
    monkeypatch.setattr(picker, "pick_folder", lambda initial=None: None)
    res = host.handle(req("pick_folder", {}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "CANCELLED"


def test_存在確認は削除済みのパスだけ返す(env):
    kept = make_file(env["dest"], "kept.txt")
    gone = make_file(env["dest"], "gone.txt")
    os.remove(gone)
    res = host.handle(req("exists", {"paths": [kept, gone]}), env["ctx"])
    assert res["ok"] and res["data"]["missing"] == [gone]


def test_存在確認は許可外のパスを確認しない(env):
    outside = str(env["tmp"] / "other" / "x.txt")  # 存在しないが、許可フォルダの外
    res = host.handle(req("exists", {"paths": [outside]}), env["ctx"])
    assert res["ok"] and res["data"]["missing"] == []


def test_存在確認は不正な形式を拒否(env):
    res = host.handle(req("exists", {"paths": "a.txt"}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "BAD_REQUEST"


def test_ファイルをごみ箱へ移して別名も解除する(env, monkeypatch):
    trashed = []
    monkeypatch.setattr(host.recycler, "move_to_recycle_bin", lambda p: (trashed.append(p), os.remove(p)))
    src = make_file(env["downloads"], "a.pdf")
    dest = host.handle(req("move", {"src": src, "destDir": str(env["dest"]), "displayName": "表示"}), env["ctx"])["data"]["dest"]
    res = host.handle(req("delete_file", {"path": dest}), env["ctx"])
    assert res["ok"] and res["data"]["deleted"] is True
    assert trashed == [os.path.normpath(dest)]
    assert desktop_ini.read_aliases(str(env["dest"])) == {}


def test_すでに無いファイルの削除は何もしない(env, monkeypatch):
    monkeypatch.setattr(host.recycler, "move_to_recycle_bin", lambda p: pytest.fail("呼ばれないはず"))
    res = host.handle(req("delete_file", {"path": str(env["dest"] / "none.pdf")}), env["ctx"])
    assert res["ok"] and res["data"]["deleted"] is False


def test_許可外のファイルは削除しない(env, monkeypatch):
    monkeypatch.setattr(host.recycler, "move_to_recycle_bin", lambda p: pytest.fail("呼ばれないはず"))
    other = make_file(env["downloads"], "keep.pdf")
    res = host.handle(req("delete_file", {"path": other}), env["ctx"])
    assert not res["ok"] and res["error"]["code"] == "DEST_NOT_ALLOWED"
    assert os.path.isfile(other)
