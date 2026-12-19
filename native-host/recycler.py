"""ファイルをごみ箱へ移動する（Windows の SHFileOperationW）。完全削除はしない。"""
import ctypes
from ctypes import wintypes

_FO_DELETE = 0x0003
_FOF_SILENT = 0x0004
_FOF_NOCONFIRMATION = 0x0010
_FOF_ALLOWUNDO = 0x0040  # これでごみ箱へ移動になる
_FOF_NOERRORUI = 0x0400


class _ShFileOpStruct(ctypes.Structure):
    _fields_ = [
        ("hwnd", wintypes.HWND),
        ("wFunc", wintypes.UINT),
        ("pFrom", wintypes.LPCWSTR),
        ("pTo", wintypes.LPCWSTR),
        ("fFlags", ctypes.c_ushort),
        ("fAnyOperationsAborted", wintypes.BOOL),
        ("hNameMappings", ctypes.c_void_p),
        ("lpszProgressTitle", wintypes.LPCWSTR),
    ]


def move_to_recycle_bin(path):
    """path のファイルをごみ箱へ移す。失敗したら OSError。"""
    op = _ShFileOpStruct()
    op.wFunc = _FO_DELETE
    op.pFrom = path + "\0"  # 二重の NUL 終端にするため、もう 1 つは ctypes が付ける
    op.fFlags = _FOF_ALLOWUNDO | _FOF_NOCONFIRMATION | _FOF_SILENT | _FOF_NOERRORUI
    result = ctypes.windll.shell32.SHFileOperationW(ctypes.byref(op))
    if result != 0 or op.fAnyOperationsAborted:
        raise OSError(f"ごみ箱へ移動できませんでした（コード {result}）")
