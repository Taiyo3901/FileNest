import os
import zipfile

import pytest

import host
import pathguard
import zipper


def make_zip(path, entries):
    with zipfile.ZipFile(path, "w") as z:
        for name, data in entries.items():
            z.writestr(name, data)
    return str(path)


def test_zipと同じ名前のフォルダに展開される(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"a.txt": "A", "dir/b.txt": "B"})
    target = zipper.extract_zip(z, str(tmp_path))
    assert target == str(tmp_path / "pack")
    assert (tmp_path / "pack" / "a.txt").read_text() == "A"
    assert (tmp_path / "pack" / "dir" / "b.txt").read_text() == "B"


def test_中身が1つのフォルダならそのフォルダをそのまま置く(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"proj/a.txt": "A", "proj/sub/b.txt": "B"})
    target = zipper.extract_zip(z, str(tmp_path))
    assert target == str(tmp_path / "proj")
    assert (tmp_path / "proj" / "a.txt").read_text() == "A"
    assert (tmp_path / "proj" / "sub" / "b.txt").read_text() == "B"
    assert not (tmp_path / "pack").exists()


def test_フォルダが複数ならzip名のフォルダに入れる(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"one/a.txt": "A", "two/b.txt": "B"})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "pack")
    assert (tmp_path / "pack" / "one" / "a.txt").exists()


def test_ルートにファイルがあればフォルダ1つでもzip名のフォルダに入れる(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"readme.txt": "R", "proj/a.txt": "A"})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "pack")


def test_1つのフォルダと同名のフォルダがあれば連番になる(tmp_path):
    (tmp_path / "proj").mkdir()
    z = make_zip(tmp_path / "pack.zip", {"proj/a.txt": "A"})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "proj (1)")
    assert (tmp_path / "proj (1)" / "a.txt").exists()


def test_MACOSXの作業用フォルダは無視してフォルダをそのまま置く(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"proj/a.txt": "A", "__MACOSX/proj/._a.txt": "x"})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "proj")
    assert not (tmp_path / "__MACOSX").exists()


def test_中身が空のフォルダ1つだけのzipはzip名のフォルダに入れる(tmp_path):
    z = make_zip(tmp_path / "pack.zip", {"empty/": ""})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "pack")


def test_同名フォルダがあれば連番になる(tmp_path):
    (tmp_path / "pack").mkdir()
    z = make_zip(tmp_path / "pack.zip", {"a.txt": "A"})
    assert zipper.extract_zip(z, str(tmp_path)) == str(tmp_path / "pack (1)")


def test_親フォルダへ出る項目は何も展開せず拒否する(tmp_path):
    z = make_zip(tmp_path / "evil.zip", {"ok.txt": "ok", "../escaped.txt": "NG"})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))
    assert not (tmp_path / "escaped.txt").exists()
    assert not (tmp_path / "evil").exists()


def test_絶対パスの項目は拒否する(tmp_path):
    z = make_zip(tmp_path / "evil.zip", {"/abs.txt": "NG"})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))


def test_ドライブ指定の項目は拒否する(tmp_path):
    z = make_zip(tmp_path / "evil.zip", {"C:/x.txt": "NG"})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))


def test_バックスラッシュで抜ける項目も拒否する(tmp_path):
    z = make_zip(tmp_path / "evil.zip", {"..\\escaped.txt": "NG"})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))


def test_項目が多すぎるzipは拒否する(tmp_path, monkeypatch):
    monkeypatch.setattr(zipper, "MAX_FILES", 2)
    z = make_zip(tmp_path / "many.zip", {"1": "1", "2": "2", "3": "3"})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))


def test_展開後のサイズが大きすぎるzipは拒否する(tmp_path, monkeypatch):
    monkeypatch.setattr(zipper, "MAX_TOTAL", 10)
    z = make_zip(tmp_path / "big.zip", {"a": "x" * 100})
    with pytest.raises(ValueError):
        zipper.extract_zip(z, str(tmp_path))
    assert not (tmp_path / "big").exists()


def test_CP932の日本語名を読み直す(tmp_path):
    # Windows 標準の圧縮は、UTF-8 の印を付けずに CP932 で名前を書く
    # zipfile は日本語名に必ず UTF-8 の印を付けるので、同じバイト数の英字名で作ってから
    # ZIP のバイト列の名前部分を CP932 に置き換えて、印なしの ZIP を再現する
    name_cp932 = "請求書.txt".encode("cp932")
    placeholder = b"A" * len(name_cp932)
    path = tmp_path / "jp.zip"
    make_zip(path, {placeholder.decode(): "x"})
    path.write_bytes(path.read_bytes().replace(placeholder, name_cp932))
    target = zipper.extract_zip(str(path), str(tmp_path))
    assert (tmp_path / "jp" / "請求書.txt").exists(), os.listdir(target)


def test_壊れたzipはBadZipFile(tmp_path):
    bad = tmp_path / "bad.zip"
    bad.write_bytes(b"not a zip")
    with pytest.raises(zipfile.BadZipFile):
        zipper.extract_zip(str(bad), str(tmp_path))


# ---------- ホスト経由 ----------

@pytest.fixture
def env(tmp_path):
    base = tmp_path / "base"
    base.mkdir()
    dest = tmp_path / "work"
    dest.mkdir()
    (tmp_path / "dl").mkdir()
    ctx = host.Context(str(base))
    pathguard.add_allowed(ctx.allowed_file, str(dest))
    return {"ctx": ctx, "dl": tmp_path / "dl", "dest": dest}


def test_unzipオプションで移動後に展開される(env):
    src = make_zip(env["dl"] / "pack.zip", {"a.txt": "A"})
    res = host.handle({"id": "1", "type": "move", "payload": {"src": src, "destDir": str(env["dest"]), "options": {"unzip": True}}}, env["ctx"])
    assert res["ok"] and res["data"]["extractedTo"] == str(env["dest"] / "pack")
    assert (env["dest"] / "pack.zip").exists() and (env["dest"] / "pack" / "a.txt").exists()


def test_unzipオプションが無ければ展開しない(env):
    src = make_zip(env["dl"] / "pack.zip", {"a.txt": "A"})
    res = host.handle({"id": "1", "type": "move", "payload": {"src": src, "destDir": str(env["dest"])}}, env["ctx"])
    assert "extractedTo" not in res["data"] and not (env["dest"] / "pack").exists()


def test_危ないzipは移動だけ成功し展開エラーが返る(env):
    src = make_zip(env["dl"] / "evil.zip", {"../x.txt": "NG"})
    res = host.handle({"id": "1", "type": "move", "payload": {"src": src, "destDir": str(env["dest"]), "options": {"unzip": True}}}, env["ctx"])
    assert res["ok"] and "unzipError" in res["data"]
    assert (env["dest"] / "evil.zip").exists() and not (env["dest"].parent / "x.txt").exists()


def test_zip以外にunzipを指定しても何もしない(env):
    p = env["dl"] / "a.txt"
    p.write_text("x")
    res = host.handle({"id": "1", "type": "move", "payload": {"src": str(p), "destDir": str(env["dest"]), "options": {"unzip": True}}}, env["ctx"])
    assert res["ok"] and "extractedTo" not in res["data"]


def test_元に戻すと展開したフォルダは残り場所が返る(env):
    src = make_zip(env["dl"] / "pack.zip", {"a.txt": "A"})
    moved = host.handle({"id": "1", "type": "move", "payload": {"src": src, "destDir": str(env["dest"]), "options": {"unzip": True}}}, env["ctx"])
    undo = host.handle({"id": "2", "type": "undo", "payload": {"moveId": moved["data"]["moveId"]}}, env["ctx"])
    assert undo["ok"] and undo["data"]["extractedLeft"] == str(env["dest"] / "pack")
    assert (env["dest"] / "pack" / "a.txt").exists()
