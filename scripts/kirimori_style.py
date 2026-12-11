"""キリモリ（飲食店の道）の絵の作風・登場人物・決まり。正本は inshoku-academy/docs/ストーリー設定.md。
gen_images.py に渡す JSON（{id, prompt, refs}）を作るときに使う。人物の設定シート（img/_raw/sheet-*.png）を参考画像として添付し、見た目のぶれを防ぐ。

  python3 scripts/kirimori_style.py sheets  > _stock/sheets.json   # 人物の設定シート12枚
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "img" / "_raw"

STYLE = (
    "日本の漫画・アニメ調のイラスト。セル塗り（影は1段）、くっきりした黒の主線（太さはほぼ一定）。"
    "色ははっきりした中くらいの彩度（白っぽく薄くしない・くすませない）。基調色は紺・白・木の茶色と、暖かい照明の色。"
    "写真風・3D・CG・水彩・厚塗り・劇画調・ちびキャラにしない。"
    "人体：腕は2本、手の指は5本、関節は自然に。頭身は7頭身前後で、目の大きさは控えめな青年漫画のバランス。"
)

# 人物：id → (名前, 見た目)。名前は絵に描かない
CAST = {
    "maruyama": ("丸山社長", "52歳の男性。恰幅がよく丸顔、白髪まじりの短髪、太い眉と笑いじわ。白いワイシャツの袖をまくり、紺のネクタイ、紺のスラックス、黒い革靴。エプロンはしない。人のよい笑顔"),
    "sakura": ("佐倉店長", "28歳の男性。駅前店の新任店長。短い黒髪で少し寝ぐせ、まじめで少し緊張した表情。白いコックシャツ（ダブルボタン）に紺の腰エプロン、紺のズボン、黒い靴"),
    "okawa": ("大川店長", "47歳の女性。商店街店の店長。明るい茶色のショートボブ、赤い三角巾、白いシャツに紺の胸当てエプロン、茶色のズボン。頼れる笑顔"),
    "hayase": ("早瀬店長", "34歳の男性。モール店の店長。細身、整えた黒髪（短めの七三）、眼鏡なし、落ち着いた表情。白いシャツに紺の胸当てエプロン、黒いズボン、腕時計"),
    "koharu": ("こはる", "19歳の女性。駅前店の新人アルバイト。肩までの茶色がかった髪を低い位置で1つ結び、白い半袖Tシャツに紺の胸当てエプロンと無地の白い名札、黒いズボン。素直で元気な表情"),
    "mina": ("ミナ", "37歳の女性。本部の経理を10年続けている。黒縁の眼鏡、黒髪のポニーテール、薄い黄色のカーディガンに白いシャツ、黒いパンツ、黒いパンプス。本部の人なのでエプロンはしない。落ち着いた笑顔"),
}

RULES = (
    "厳守：絵の中に文字・数字・記号・ロゴ・吹き出し・看板の文字・名前の札の文字を一切入れない（名札・書類・画面は無地）。"
    "横長 3:2（1536×1024px）。"
)


def cast_text(ids=None):
    ids = ids or list(CAST)
    return "登場人物（株式会社マル食堂。定食屋。店で働く人の制服は紺のエプロン。社長と本部のミナはエプロンをしない）：\n" + "\n".join(f"- {CAST[i][0]}：{CAST[i][1]}" for i in ids) + "\n"


def wrap(item_id, body, ids=None):
    dest = RAW / f"{item_id}.png"
    return (
        "次の指定で画像を1枚だけ生成してください。\n\n"
        "【画像生成の経路】必ず Codex 内蔵の画像生成 image2（gpt-image-2 / $imagegen）を使う。"
        "他のモデル・OpenAI API・外部サービス・curl・Python の HTTP 呼び出しは禁止。API キーは絶対に読まない・使わない。\n\n"
        f"【作風】{STYLE}\n\n{cast_text(ids)}\n{RULES}\n\n"
        "【参考画像】添付した画像は、この人物の決まった見た目（顔・髪型・服・体型・色）。必ず同じ見た目で描く。\n\n"
        f"【この1枚】{body}\n\n"
        "【生成後にやること】\n"
        f"1. 生成されたファイルを {dest} にコピーする（ディレクトリは作成済み。上書き可）\n"
        "2. 結果の最後の行に、次の1行だけを出力する（ほかの文は前の行に書く）：\n"
        f"SAVED: {dest}  MODEL: gpt-image-2\n"
        "3. image2 以外で生成した場合や生成できなかった場合は、最後の行を `FAILED: <理由>` にする（MODEL 行を偽らない）\n"
    )


def sheets():
    out = []
    for cid, (name, _) in CAST.items():
        ref = [str(RAW / f"cast-{cid}.png")]
        out.append({"id": f"sheet-{cid}-body", "refs": ref, "prompt": wrap(f"sheet-{cid}-body",
            f"{name}のキャラクター設定シート（全身の4方向）。無地の明るいベージュの背景に、同じ人物の全身を横に4体並べる。"
            "左から：正面・左向きの真横・右向きの真横・後ろ姿。4体とも同じ大きさ・同じ服・同じ髪型で、まっすぐ立った姿勢。"
            "後ろ姿では髪型の後ろ側とエプロンのひもの結び目が分かるように描く", [cid])})
        out.append({"id": f"sheet-{cid}-face", "refs": ref, "prompt": wrap(f"sheet-{cid}-face",
            f"{name}のキャラクター設定シート（顔とバストアップ）。無地の明るいベージュの背景。"
            "左端に胸から上のバストアップ（正面・いつもの表情）を大きく1つ。右側に顔のアップを4つ、2段2列で並べる："
            "正面・左向きの横顔・右向きの横顔・後ろ頭。すべて同じ人物・同じ髪型・同じ色", [cid])})
    return out


NAMES = [("maruyama", ("丸山", "社長")), ("sakura", ("佐倉",)), ("okawa", ("大川",)), ("hayase", ("早瀬",)), ("koharu", ("こはる",)), ("mina", ("ミナ",))]
SETTING = (
    "舞台：マル食堂の店は、明るい木のカウンターと木のテーブル、紺ののれん、暖かい照明の定食屋。厨房はステンレス。"
    "本部の事務所・社長室は、木の机と本棚のある明るい小さな部屋。"
)


def who_in(scene):
    found = [(min(scene.find(k) for k in keys if k in scene), cid) for cid, keys in NAMES if any(k in scene for k in keys)]
    return [cid for _, cid in sorted(found)][:3]


def redraw(path=ROOT / "_stock" / "kirimori_scenes.json"):
    """キリモリの絵を全部、決まった作風と人物の設定シートで描き直すジョブ。node scripts/kirimori_scenes.js の出力を読む"""
    out = []
    for it in json.loads(Path(path).read_text(encoding="utf-8")):
        ids = who_in(it["scene"])
        refs = [str(RAW / f"sheet-{c}-{k}.png") for c in ids for k in ("face", "body")]
        body = (f"{SETTING}\n場面：{it['scene']}。"
                "出てくる人物は場面に書かれた人だけ（ほかの客や店員は、いても背景に小さく、顔ははっきり描かない）。"
                "人物は参考画像と同じ顔・髪型・服で、場面に合った自然なしぐさと表情で描く。")
        out.append({"id": it["id"], "refs": refs, "prompt": wrap(it["id"], body, ids or None)})
    return out


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "sheets"
    print(json.dumps({"sheets": sheets, "redraw": redraw}[what](), ensure_ascii=False, indent=1))
