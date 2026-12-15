"""README 用の SVG 素材（見出しアイコン、特長アイコン、区切り線）を docs/images に書き出す。
実行: py -3 assets/make_readme_assets.py"""
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "docs" / "images"
(OUT / "icons").mkdir(parents=True, exist_ok=True)

# Lucide 系の線画（24x24）。値は SVG 要素の文字列
ICONS = {
    "box": '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    "flow": '<circle cx="5" cy="6" r="2.5"/><circle cx="19" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><path d="M7.5 6h9M6.5 8l4 8M17.5 8l-4 8"/>',
    "check": '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
    "download": '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    "zap": '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
    "list": '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    "layers": '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    "image": '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
    "wrench": '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    "trash": '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    "lock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    "code": '<path d="m16 18 6-6-6-6"/><path d="m8 6-6 6 6 6"/>',
    "terminal": '<path d="m4 17 6-6-6-6"/><path d="M12 19h8"/>',
    "folder": '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    "undo": '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    "bulb": '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/>',
    "copy": '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    "archive": '<path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/>',
    "tag": '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5"/>',
}

TILES = {"folder", "undo", "bulb", "copy", "archive", "lock"}  # 特長カードで使うもの

def svg_icon(body: str, size: int, stroke: str, sw: float) -> str:
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 24 24" '
            f'fill="none" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round">{body}</svg>\n')

def svg_tile(body: str) -> str:
    # 特長カード用: 青のグラデーションの角丸タイルに、白い線画
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="0 0 56 56">'
            '<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a9bf8"/>'
            '<stop offset="1" stop-color="#2556d9"/></linearGradient></defs>'
            '<rect width="56" height="56" rx="14" fill="url(#g)"/>'
            '<g transform="translate(14 14)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
            f'{body}</g></svg>\n')

for name, body in ICONS.items():
    (OUT / "icons" / f"{name}.svg").write_text(svg_icon(body, 28, "#3b7bf0", 2), encoding="utf-8")
    if name in TILES:
        (OUT / "icons" / f"{name}-tile.svg").write_text(svg_tile(body), encoding="utf-8")

# 区切り線: 中央が明るい細線と、巣の卵に見立てた点
(OUT / "divider.svg").write_text(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="12" viewBox="0 0 640 12">'
    '<defs><linearGradient id="l" x1="0" x2="1"><stop offset="0" stop-color="#3b7bf0" stop-opacity="0"/>'
    '<stop offset=".5" stop-color="#3b7bf0"/><stop offset="1" stop-color="#3b7bf0" stop-opacity="0"/></linearGradient></defs>'
    '<rect x="0" y="5" width="640" height="2" rx="1" fill="url(#l)"/>'
    '<ellipse cx="320" cy="6" rx="9" ry="5" fill="#e9b563"/><ellipse cx="320" cy="6" rx="4" ry="2.4" fill="#b9772a"/></svg>\n',
    encoding="utf-8")
print("done", len(ICONS) + len(TILES) + 1)
