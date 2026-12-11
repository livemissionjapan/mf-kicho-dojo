"""絵の点検用：9枚ずつ 3×3 にまとめ、左上に id を書いた一覧画像を作る。
  python3 scripts/contact_sheet.py <出力先フォルダ> id1 id2 ...   （id を省くと _stock/redraw.json の全部）
"""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ids = sys.argv[2:] or [x["id"] for x in json.loads((ROOT / "_stock" / "redraw.json").read_text())]
W, H = 420, 280
try:
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 20)
except Exception:
    font = ImageFont.load_default()
for n in range(0, len(ids), 9):
    sheet = Image.new("RGB", (W * 3, H * 3), "white")
    d = ImageDraw.Draw(sheet)
    for k, i in enumerate(ids[n:n + 9]):
        p = ROOT / "img" / f"{i}.jpg"
        x, y = (k % 3) * W, (k // 3) * H
        if p.exists():
            sheet.paste(Image.open(p).convert("RGB").resize((W, H)), (x, y))
        d.rectangle([x, y, x + len(i) * 12 + 10, y + 26], fill="black")
        d.text((x + 5, y + 2), i, fill="yellow", font=font)
    sheet.save(out / f"sheet_{n // 9:03d}.jpg", quality=80)
print(f"{(len(ids) + 8) // 9} 枚")
