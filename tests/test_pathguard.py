import os

import pytest

import pathguard


@pytest.fixture
def env(tmp_path):
    root = tmp_path / "allowed_root"
    root.mkdir()
    outside = tmp_path / "outside"
    outside.mkdir()
    allowed_file = str(tmp_path / "allowed.json")
    pathguard.add_allowed(allowed_file, str(root))
    return {"root": root, "outside": outside, "file": allowed_file}


def test_許可フォルダそのものは許可(env):
    assert pathguard.is_allowed(str(env["root"]), env["file"])


def test_許可フォルダ配下は許可(env):
    assert pathguard.is_allowed(str(env["root"] / "sub" / "deeper"), env["file"])


def test_存在しない配下のパスも許可(env):
    assert pathguard.is_allowed(str(env["root"] / "2026-01"), env["file"])


def test_許可外は拒否(env):
    assert not pathguard.is_allowed(str(env["outside"]), env["file"])


def test_ドットドットで抜け出すパスは拒否(env):
    sneaky = str(env["root"] / ".." / "outside")
    assert not pathguard.is_allowed(sneaky, env["file"])


def test_名前が前方一致するだけの別フォルダは拒否(env):
    sibling = env["root"].parent / "allowed_root_evil"
    sibling.mkdir()
    assert not pathguard.is_allowed(str(sibling), env["file"])


def test_大文字小文字の違いは同じ場所として扱う(env):
    assert pathguard.is_allowed(str(env["root"]).upper(), env["file"])


def test_シンボリックリンクで外へ出るパスは拒否(env):
    link = env["root"] / "link"
    try:
        os.symlink(str(env["outside"]), str(link), target_is_directory=True)
    except (OSError, NotImplementedError):
        pytest.skip("シンボリックリンクを作れない環境")
    assert not pathguard.is_allowed(str(link / "x"), env["file"])


def test_別ドライブはValueErrorにならず拒否():
    assert pathguard.is_under("D:\\foo", "C:\\bar") is False


def test_allowed_jsonが無ければ何も許可しない(tmp_path):
    assert not pathguard.is_allowed(str(tmp_path), str(tmp_path / "none.json"))


def test_allowed_jsonが壊れていても落ちない(tmp_path):
    f = tmp_path / "allowed.json"
    f.write_text("{壊れた", encoding="utf-8")
    assert pathguard.load_allowed(str(f)) == []


def test_同じフォルダを2回追加しても重複しない(env):
    pathguard.add_allowed(env["file"], str(env["root"]))
    assert len(pathguard.load_allowed(env["file"])) == 1
