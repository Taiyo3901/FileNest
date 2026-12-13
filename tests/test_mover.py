import os

import mover


def touch(path, text="x"):
    with open(path, "w", encoding="utf-8") as f:
        f.write(text)


def test_重複が無ければそのまま(tmp_path):
    assert mover.unique_path(str(tmp_path), "a.pdf") == str(tmp_path / "a.pdf")


def test_重複したら連番(tmp_path):
    touch(tmp_path / "a.pdf")
    assert mover.unique_path(str(tmp_path), "a.pdf") == str(tmp_path / "a (1).pdf")


def test_連番が埋まっていたら次の番号(tmp_path):
    touch(tmp_path / "a.pdf")
    touch(tmp_path / "a (1).pdf")
    touch(tmp_path / "a (2).pdf")
    assert mover.unique_path(str(tmp_path), "a.pdf") == str(tmp_path / "a (3).pdf")


def test_拡張子なしでも連番(tmp_path):
    touch(tmp_path / "README")
    assert mover.unique_path(str(tmp_path), "README") == str(tmp_path / "README (1)")


def test_ドットが複数あるときは最後の拡張子の前に付く(tmp_path):
    touch(tmp_path / "a.tar.gz")
    assert mover.unique_path(str(tmp_path), "a.tar.gz") == str(tmp_path / "a.tar (1).gz")


def test_日本語のファイル名(tmp_path):
    touch(tmp_path / "請求書.pdf")
    assert mover.unique_path(str(tmp_path), "請求書.pdf") == str(tmp_path / "請求書 (1).pdf")


def test_移動すると元のファイルは無くなり内容は変わらない(tmp_path):
    src_dir = tmp_path / "dl"
    src_dir.mkdir()
    touch(src_dir / "a.txt", "中身")
    dest = mover.move_file(str(src_dir / "a.txt"), str(tmp_path / "dst"))
    assert not (src_dir / "a.txt").exists()
    assert open(dest, encoding="utf-8").read() == "中身"


def test_移動先に同名があれば連番で移動する(tmp_path):
    (tmp_path / "dl").mkdir()
    (tmp_path / "dst").mkdir()
    touch(tmp_path / "dl" / "a.txt", "新")
    touch(tmp_path / "dst" / "a.txt", "旧")
    dest = mover.move_file(str(tmp_path / "dl" / "a.txt"), str(tmp_path / "dst"))
    assert os.path.basename(dest) == "a (1).txt"
    assert open(tmp_path / "dst" / "a.txt", encoding="utf-8").read() == "旧"


def test_移動先フォルダが無ければ作る(tmp_path):
    touch(tmp_path / "a.txt")
    dest = mover.move_file(str(tmp_path / "a.txt"), str(tmp_path / "x" / "y"))
    assert os.path.isfile(dest)


def test_移動記録の追加と取得と取り消し済みの印(tmp_path):
    log = mover.MoveLog(str(tmp_path / "moves.json"))
    move_id = log.add("C:\\dl\\a.txt", "D:\\x\\a.txt")
    rec = log.get(move_id)
    assert rec["src"] == "C:\\dl\\a.txt" and rec["undone"] is False
    log.mark_undone(move_id)
    assert log.get(move_id)["undone"] is True
    assert log.get("unknown") is None


def test_移動記録は上限を超えたら古いものから消える(tmp_path):
    log = mover.MoveLog(str(tmp_path / "moves.json"))
    first = log.add("a", "b")
    for _ in range(mover.MAX_LOG):
        log.add("a", "b")
    assert log.get(first) is None
