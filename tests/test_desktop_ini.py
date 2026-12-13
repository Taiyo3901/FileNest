import os
import sys

import pytest

import desktop_ini as di


def read_raw(folder):
    with open(os.path.join(folder, "desktop.ini"), "rb") as f:
        return f.read()


def test_新規作成はUTF16LEのBOM付き(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "請求書")
    raw = read_raw(str(tmp_path))
    assert raw.startswith(b"\xff\xfe")
    text = raw.decode("utf-16")
    assert "[LocalizedFileNames]" in text
    assert "a.pdf=請求書" in text
    assert "\r\n" in text


def test_読み戻せる(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "請求書")
    di.set_alias(str(tmp_path), "b.pdf", "見積書")
    assert di.read_aliases(str(tmp_path)) == {"a.pdf": "請求書", "b.pdf": "見積書"}


def test_同じファイルの別名は上書き(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "古い")
    di.set_alias(str(tmp_path), "A.PDF", "新しい")
    assert di.read_aliases(str(tmp_path)) == {"A.PDF": "新しい"} or \
        list(di.read_aliases(str(tmp_path)).values()) == ["新しい"]
    assert len(di.read_aliases(str(tmp_path))) == 1


def test_既存のほかのセクションを壊さない(tmp_path):
    ini = tmp_path / "desktop.ini"
    original = "[.ShellClassInfo]\r\nIconResource=C:\\x.ico,0\r\nInfoTip=メモ\r\n"
    ini.write_bytes(b"\xff\xfe" + original.encode("utf-16-le"))
    di.set_alias(str(tmp_path), "a.pdf", "請求書")
    text = read_raw(str(tmp_path)).decode("utf-16")
    assert "[.ShellClassInfo]" in text
    assert "IconResource=C:\\x.ico,0" in text
    assert "InfoTip=メモ" in text
    assert "a.pdf=請求書" in text


def test_UTF8やCP932の既存ファイルも読める(tmp_path):
    ini = tmp_path / "desktop.ini"
    ini.write_bytes("[.ShellClassInfo]\r\nInfoTip=日本語\r\n".encode("cp932"))
    di.set_alias(str(tmp_path), "a.pdf", "x")
    text = read_raw(str(tmp_path)).decode("utf-16")
    assert "InfoTip=日本語" in text


def test_ほかのセクションが後ろにあっても別名セクションに追記される(tmp_path):
    lines = ["[LocalizedFileNames]", "a.pdf=A", "", "[Other]", "k=v"]
    out = di.update_lines(lines, "b.pdf", "B")
    assert out == ["[LocalizedFileNames]", "a.pdf=A", "b.pdf=B", "", "[Other]", "k=v"]


def test_解除は該当行だけ消える(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "A")
    di.set_alias(str(tmp_path), "b.pdf", "B")
    di.remove_alias(str(tmp_path), "a.pdf")
    assert di.read_aliases(str(tmp_path)) == {"b.pdf": "B"}


def test_最後の別名を解除すると他のセクションは残りdesktop_iniも残る(tmp_path):
    ini = tmp_path / "desktop.ini"
    ini.write_bytes(b"\xff\xfe" + "[.ShellClassInfo]\r\nInfoTip=x\r\n".encode("utf-16-le"))
    di.set_alias(str(tmp_path), "a.pdf", "A")
    di.remove_alias(str(tmp_path), "a.pdf")
    text = read_raw(str(tmp_path)).decode("utf-16")
    assert "LocalizedFileNames" not in text
    assert "InfoTip=x" in text


def test_別名だけだったdesktop_iniは最後の解除で消える(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "A")
    di.remove_alias(str(tmp_path), "a.pdf")
    assert not (tmp_path / "desktop.ini").exists()


def test_存在しない別名の解除は何もしない(tmp_path):
    di.remove_alias(str(tmp_path), "none.pdf")
    assert not (tmp_path / "desktop.ini").exists()


def test_表示名の改行は取り除かれる():
    out = di.update_lines([], "a.pdf", "1行目\n2行目")
    assert out[-1] == "a.pdf=1行目 2行目"


def test_イコールを含むファイル名は拒否():
    with pytest.raises(ValueError):
        di.update_lines([], "a=b.pdf", "x")


@pytest.mark.skipif(sys.platform != "win32", reason="Windows 専用")
def test_属性が付く(tmp_path):
    import ctypes
    di.set_alias(str(tmp_path), "a.pdf", "A")
    get = ctypes.windll.kernel32.GetFileAttributesW
    ini_attrs = get(str(tmp_path / "desktop.ini"))
    assert ini_attrs & 0x02 and ini_attrs & 0x04  # 隠し + システム
    assert get(str(tmp_path)) & 0x01  # フォルダは読み取り専用


@pytest.mark.skipif(sys.platform != "win32", reason="Windows 専用")
def test_隠し属性の付いた既存desktop_iniも更新できる(tmp_path):
    di.set_alias(str(tmp_path), "a.pdf", "A")
    di.set_alias(str(tmp_path), "b.pdf", "B")  # 2回目は隠し＋システムのファイルを上書きする
    assert di.read_aliases(str(tmp_path)) == {"a.pdf": "A", "b.pdf": "B"}
