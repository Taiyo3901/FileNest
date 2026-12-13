"""移動先パスの検証。

許可するのは、ユーザーがフォルダ選択ダイアログで選んだフォルダ配下だけ。
realpath で「..」やシンボリックリンクを解決してから commonpath で包含を判定する。
"""
import json
import os


def _norm(path):
    return os.path.normcase(os.path.realpath(path))


def is_under(path, root):
    """path が root と同じ、または root の配下なら True。"""
    try:
        p = _norm(path)
        r = _norm(root)
        return os.path.commonpath([p, r]) == r
    except (ValueError, OSError):
        # 別ドライブなどで commonpath が失敗したら「配下ではない」
        return False


def load_allowed(allowed_file):
    """allowed.json から許可フォルダの一覧を読む。無い・壊れているときは空。"""
    try:
        with open(allowed_file, "r", encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, json.JSONDecodeError):
        return []
    roots = data.get("allowed", []) if isinstance(data, dict) else []
    return [r for r in roots if isinstance(r, str)]


def add_allowed(allowed_file, folder):
    """許可フォルダを追加して保存する（重複は追加しない）。"""
    real = os.path.realpath(folder)
    roots = load_allowed(allowed_file)
    if not any(_norm(r) == _norm(real) for r in roots):
        roots.append(real)
    tmp = allowed_file + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"allowed": roots}, f, ensure_ascii=False, indent=2)
    os.replace(tmp, allowed_file)
    return real


def is_allowed(path, allowed_file):
    """path が許可フォルダのどれかの配下なら True。"""
    return any(is_under(path, root) for root in load_allowed(allowed_file))
