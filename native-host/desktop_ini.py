"""desktop.ini による別名表示。

ファイル本体は変えず、エクスプローラー上の表示名だけを変える。
保存先フォルダの desktop.ini の [LocalizedFileNames] に「ファイル名=表示名」を書く。
- 文字コードは UTF-16 LE（BOM 付き）。日本語を扱うため。
- desktop.ini は隠し＋システム属性、フォルダは読み取り専用属性（これが無いと反映されない）。
- 既存の desktop.ini の他のセクションは壊さない。
"""
import os
import re
import sys

SECTION = "LocalizedFileNames"
FILE_NAME = "desktop.ini"

_ATTR_READONLY = 0x01
_ATTR_HIDDEN = 0x02
_ATTR_SYSTEM = 0x04
_ATTR_NORMAL = 0x80

_SECTION_RE = re.compile(r"^\s*\[(.+?)\]\s*$")


# ---------- 属性（Windows 以外では何もしない） ----------

def _get_attrs(path):
    if sys.platform != "win32":
        return 0
    import ctypes
    attrs = ctypes.windll.kernel32.GetFileAttributesW(path)
    return 0 if attrs == 0xFFFFFFFF else attrs


def _set_attrs(path, attrs):
    if sys.platform != "win32":
        return
    import ctypes
    if not ctypes.windll.kernel32.SetFileAttributesW(path, attrs):
        raise OSError(f"属性を設定できません: {path}")


def _notify_shell(folder):
    """エクスプローラーにフォルダの更新を知らせる（失敗しても無視）。"""
    if sys.platform != "win32":
        return
    try:
        import ctypes
        SHCNE_UPDATEDIR = 0x00001000
        SHCNF_PATHW = 0x0005
        ctypes.windll.shell32.SHChangeNotify(SHCNE_UPDATEDIR, SHCNF_PATHW, folder, None)
    except Exception:
        pass


# ---------- 読み書き ----------

def decode_ini(data):
    """バイト列を文字列にする。UTF-16 / UTF-8 の BOM を見て、無ければ UTF-8 → CP932 の順に試す。"""
    if data.startswith(b"\xff\xfe") or data.startswith(b"\xfe\xff"):
        return data.decode("utf-16")
    if data.startswith(b"\xef\xbb\xbf"):
        return data[3:].decode("utf-8")
    try:
        return data.decode("utf-8")
    except UnicodeDecodeError:
        return data.decode("cp932", errors="replace")


def encode_ini(text):
    """UTF-16 LE（BOM 付き）にする。"""
    return b"\xff\xfe" + text.encode("utf-16-le")


def _section_range(lines, name):
    """name セクションの (見出し行の位置, 次のセクション直前の位置)。無ければ None。"""
    start = None
    for i, line in enumerate(lines):
        m = _SECTION_RE.match(line)
        if not m:
            continue
        if start is not None:
            return start, i
        if m.group(1).strip().lower() == name.lower():
            start = i
    return (start, len(lines)) if start is not None else None


def _key_of(line):
    if "=" not in line:
        return None
    return line.split("=", 1)[0].strip().lower()


def clean_display_name(name):
    """表示名から改行などの制御文字を取り除く。"""
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", name).strip()
    return cleaned


def update_lines(lines, filename, display_name):
    """行のリストに別名を反映して新しいリストを返す。display_name が None なら削除。"""
    if "=" in filename:
        raise ValueError("ファイル名に '=' を含むものは別名にできません")
    lines = list(lines)
    key = filename.strip().lower()
    rng = _section_range(lines, SECTION)

    if display_name is None:
        if rng is None:
            return lines
        start, end = rng
        kept = [l for l in lines[start + 1:end] if _key_of(l) != key]
        body_has_entries = any(_key_of(l) is not None for l in kept)
        if body_has_entries:
            return lines[:start + 1] + kept + lines[end:]
        # エントリが無くなったらセクションごと消す（直前の空行も整理）
        head = lines[:start]
        while head and not head[-1].strip():
            head.pop()
        tail = lines[end:]
        return head + ([""] if head and tail else []) + tail

    entry = f"{filename}={clean_display_name(display_name)}"
    if rng is None:
        while lines and not lines[-1].strip():
            lines.pop()
        return lines + ([""] if lines else []) + [f"[{SECTION}]", entry]
    start, end = rng
    body = lines[start + 1:end]
    for i, l in enumerate(body):
        if _key_of(l) == key:
            body[i] = entry
            break
    else:
        # セクション末尾の空行の手前に足す
        pos = len(body)
        while pos > 0 and not body[pos - 1].strip():
            pos -= 1
        body.insert(pos, entry)
    return lines[:start + 1] + body + lines[end:]


def parse_aliases(lines):
    """[LocalizedFileNames] の中身を {ファイル名: 表示名} で返す。"""
    rng = _section_range(lines, SECTION)
    if rng is None:
        return {}
    result = {}
    for l in lines[rng[0] + 1:rng[1]]:
        if "=" in l and not l.lstrip().startswith(";"):
            k, v = l.split("=", 1)
            result[k.strip()] = v.strip()
    return result


def _read_lines(ini_path):
    if not os.path.exists(ini_path):
        return []
    with open(ini_path, "rb") as f:
        return decode_ini(f.read()).splitlines()


def _write_lines(folder, ini_path, lines):
    """desktop.ini を書き、属性を整える。中身が空なら desktop.ini を消す。"""
    if os.path.exists(ini_path):
        _set_attrs(ini_path, _ATTR_NORMAL)  # 隠し／システムのままでは上書きできない
    if not any(l.strip() for l in lines):
        if os.path.exists(ini_path):
            os.remove(ini_path)
        attrs = _get_attrs(folder)
        if attrs & _ATTR_READONLY:
            _set_attrs(folder, attrs & ~_ATTR_READONLY)
        return
    text = "\r\n".join(lines) + "\r\n"
    with open(ini_path, "wb") as f:
        f.write(encode_ini(text))
    _set_attrs(ini_path, _ATTR_HIDDEN | _ATTR_SYSTEM)
    attrs = _get_attrs(folder)
    if not attrs & _ATTR_READONLY:
        _set_attrs(folder, attrs | _ATTR_READONLY)


def set_alias(folder, filename, display_name):
    """folder 内の filename の表示名を display_name にする。"""
    ini_path = os.path.join(folder, FILE_NAME)
    lines = update_lines(_read_lines(ini_path), filename, display_name)
    _write_lines(folder, ini_path, lines)
    _notify_shell(folder)


def remove_alias(folder, filename):
    """folder 内の filename の別名を解除する（desktop.ini の該当行を削除）。"""
    ini_path = os.path.join(folder, FILE_NAME)
    if not os.path.exists(ini_path):
        return
    lines = update_lines(_read_lines(ini_path), filename, None)
    _write_lines(folder, ini_path, lines)
    _notify_shell(folder)


def read_aliases(folder):
    """folder の desktop.ini から別名の対応表を読む。"""
    return parse_aliases(_read_lines(os.path.join(folder, FILE_NAME)))
