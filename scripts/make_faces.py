"""人物の顔アイコン（img/face-<id>.jpg・240px角）を、設定シート（顔とバストアップ）の左のバストアップから切り出す。
  python3 scripts/make_faces.py            # 全員
  python3 scripts/make_faces.py koharu 0.1 0.0 0.3   # 1人だけ、左・上・幅（シートの横幅に対する割合）を指定
"""
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IDS = ["maruyama", "sakura", "okawa", "hayase", "koharu", "mina"]
BOX = {i: (0.06, 0.0, 0.38) for i in IDS}  # 左, 上, 幅（割合）。正方形で切る
# 顔が小さく見えた人は、頭の高さがアイコンの9割弱になるように寄せる（こはる・ミナと同じ見え方。2026-12-12 石島さんの指摘）
BOX.update({"maruyama": (0.097, 0.078, 0.278), "sakura": (0.104, 0.045, 0.322), "hayase": (0.067, 0.018, 0.348)})


def make(cid, box):
    src = ROOT / "img" / "_raw" / f"sheet-{cid}-face.png"
    if not src.exists():
        src = ROOT / "img" / f"sheet-{cid}-face.jpg"
    im = Image.open(src).convert("RGB")
    W, H = im.size
    l, t, w = box
    x0, y0, s = int(W * l), int(H * t), int(W * w)
    im.crop((x0, y0, x0 + s, y0 + s)).resize((240, 240), Image.LANCZOS).save(ROOT / "img" / f"face-{cid}.jpg", quality=86)


if __name__ == "__main__":
    if len(sys.argv) > 2:
        make(sys.argv[1], tuple(float(x) for x in sys.argv[2:5]))
    else:
        for c in IDS:
            make(c, BOX[c])
    # 確認用の一覧
    faces = [Image.open(ROOT / "img" / f"face-{c}.jpg") for c in IDS]
    sheet = Image.new("RGB", (240 * len(faces), 240), "white")
    for i, f in enumerate(faces):
        sheet.paste(f, (240 * i, 0))
    sheet.save("/private/tmp/claude-501/s/719194613299/scratchpad/faces.jpg")
    print("ok")
