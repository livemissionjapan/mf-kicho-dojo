# 記帳道場 — 経理の実務知識レベルチェック（LMJスタッフ向け）

記帳・決算、資金繰り、財務を学ぶ静的Webアプリ。3コース全20章・300ステージ・1,500問の[進め方と教材の構成](docs/ステップ学習.md)。1単元を基本・練習・確認・復習の4ステージに分け、各5問中4問以上正解で次へ。章末は理解度チェック10問中8問以上でバッジを獲得する。キリモリは別コース。

v1（2026-10-15、記帳エンジンの監査ルールを元にした7章版）は 2026-10-18 の石島さんの指摘で作り直した。v1 の問題・図解は使っていない。

- 公開URL：https://livemissionjapan.github.io/mf-kicho-dojo/ （GitHub Pages・独立リポジトリ `livemissionjapan/mf-kicho-dojo`）
- 進捗スプレッドシート：https://docs.google.com/spreadsheets/d/1CUeTd0LeKLGeB3JlTae5KYr-KZgq1eEJQo_4hBDkp74/edit （石島さんのDrive。タブ：README／進捗ログ／ダッシュボード）
- GAS（スプレッドシートに紐づくスクリプト）：https://script.google.com/d/17Y8Rzez51fSCFVXK1jhLWccIFRo5UgJrIDLz-lzw9bW2UGY0G4cB1YPF/edit
- 作成：2026-10-15。対象＝LMJのスタッフ。重み付け＝考え方重視（石島さん決定）

## 構成

| ファイル | 中身 |
|---|---|
| `index.html` | 画面の骨組み（名前／ワールドマップ／章／ステージ／結果）。`window.GAS_URL` をここで設定 |
| `css/app.css` | 見た目。ライト／ダーク対応。図解用のCSS変数 `--d-*` もここ |
| `js/app.js` | 進行・実力診断・出題（6タイプ）・採点・クリア判定・「むずかしかった」の印・結果 |
| `js/store.js` | localStorage（版キー `kicho-dojo:v2`）、未送信キュー、サーバー記録の取り込み（merge） |
| `js/sheet.js` | GAS との通信（`restore` で名前＋合言葉の記録を取得、POST は no-cors、`ack` で受領確認） |
| `js/diagrams.js` | 図解10枚（インラインSVG＋操作）。`data-link` が同じ要素は一緒に光る |
| `data/curriculum.js` | 分野・実力診断・章・ステージ・図解と画像の対応。問題タイプの契約と画像の共通スタイルもここ |
| `data/questions-a.js` / `questions-b.js` / `questions-add-*.js` | 問題バンク。現行の読込対象・順序は `index.html`、出題への集約は `js/app.js` を参照。各問の形式は `data/curriculum.js` の契約に従う |
| `img/<id>.jpg` | 画像（章 `c1`…、ステージ `s1-1`…、問題 `q1-1-a`…、診断 `diag`）。`scripts/gen_images.py` で生成 |
| `gas/Code.js` | doPost（受講者の合言葉を確かめて進捗ログに追記・logId で二重防止）／doGet（restore・ack・ping・setup） |

ビルド不要。外部依存は Google Fonts だけ。

## 入口と財務ルート（2026-10-19 追加）

ログイン（名前＋合言葉）の後はマイページ（`#track`。経理・飲食店の進み具合と、分野ごとの得意・苦手のレーダーグラフ）を出し、その下で「経理を学ぶ」「財務を学ぶ」を選ぶ。経理＝これまでのワールドマップ、財務＝財務アドバイザーの考え方（`#finance`）。

| ファイル | 中身 |
|---|---|
| `data/finance.js` | 財務ルートの中身（一般化版）：セッション一覧・思考回路の5段・視点11・思考の実演・知識カード・盗める型 |
| `data/finance.js` の `why` | 「なぜ財務を学ぶのか」（財務の道の入口と読み物の先頭に出る。学習が進むと入口では畳んで出す） |
| `js/finance.js` | 入口と財務ルートの画面。視点を押すと発言の一覧（ダイアログ） |
| `data/finance-images.json` | 財務ルートの画像17枚の場面（入口 `t-keiri`/`t-zaimu`、`f-hero`、視点 `f-<視点id>`、思考の実演 `f-t1`〜）。`python3 scripts/gen_images.py --input data/finance-images.json --skip-existing` |

- **公開リポジトリなので、顧客名・実金額・録音IDは入れない。** 発言は金額を抜いた言い換え、制度の数字（税率・上限・期限）だけ残す
- 実際の会議の数字が入った版はローカルの非公開版。新しいセッションはまず carlo-board に入れ、一般化して `data/finance.js` に足す
- 解説に「1段ずつ足し引きする表」を出すときは、問題に `flow: [{ label, why, diff, left }]` を足す（最後の行が答え。例：`q0-4-i`）
- 解説に「計算の順番」と「量の割合の図」を出すときは、問題に `calc: { term, bars, steps }` を足す（例：`qr2-check-g`）。問題文に用語のひとことを添えるときは `term: [用語, 意味]`（例：`qr2-check-h`。意味で答えが分かってしまう問題には付けない）
- 財務ルートの閲覧は進捗ログに記録しない（今は読むだけ）

## 対象と書き方（v2）

- 対象：簿記の基本は分かっていて、現場で経理をやっている人（LMJのスタッフ）
- 問題は「場面から始める・1問1論点・選択肢は現場でやりがちな誤り・解説は『なぜ』＋『現場ではこう見る』」。AI向けの運用用語（確認に回す・自動登録・判定4区分）やルールIDは使わない
- `source` は `curriculum.js` の `sources` のキー（簿記／会計実務／消費税／インボイス／給与実務／税務／月次／決算）

## v1 のときの出典（参考・v2 では元ネタにしない）

| 出典ID | ファイル |
|---|---|
| `rules.md A1〜F3` | `project/lmj-standards/skills/accounting-audit/references/rules.md`（2026-09-29版・36項目） |
| `共通 C2〜C10` | `project/mf-engine/_共通ルール/仕訳ナレッジ_共通.md` |
| `SKILL` | `project/lmj-standards/skills/accounting-audit/SKILL.md`（判定4区分・課税方式） |
| `指摘パターン集`／`判断辞書`／`MF実務`／`月次の回し方` | 石島さんのTwin `Brain/08_専門知識/財務・バックオフィス/`（実務の勘所） |
| `給与SKILL` | `project/dashboards/_共通ルール/給与仕訳の統一/` |
| `LMJナレッジ §6` | `lmj/10_経営・事業/会計/仕訳自動化システム/offices/lmj/仕訳ナレッジ.md`（AI-OCR補正） |

数字が食い違うときは rules.md と共通ルールを採る（インボイス経過措置は 2026-10-01〜2028-09-30 が 70%。家事按分の率・会議費の金額は固定しない。固定資産は10万円以上）。改正で変わる問題には `valid_until` を付けてある。

**公開リポジトリなので、問題・解説・図解に実名・顧問先名・取引先名・実金額を入れない。**

## 更新手順

### 問題を足す・直す
1. 対象の問題ID・ステージを持つ `data/questions-a.js`・`questions-b.js`・`questions-add-*.js` を編集する（形式は `data/curriculum.js` の契約どおり）。新しい問題ファイルを作る場合は `index.html` の読込と `js/app.js` の問題バンク集約にも追加する。
2. プロジェクト直下で、画面と同じ読込順の全問題バンク・問題IDの欠落／重複を確認する：

   ```bash
   node <<'NODE'
   const fs = require('node:fs'), vm = require('node:vm');
   const context = vm.createContext({ window: {} });
   const html = fs.readFileSync('index.html', 'utf8');
   const files = [...html.matchAll(/<script\b[^>]*\bsrc=["'](data\/(?:curriculum|questions[^/"']*)\.js)["']/g)].map(m => m[1]);
   if (!files.some(f => f.startsWith('data/questions'))) throw new Error('問題ファイルが見つかりません');
   for (const file of files) vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file, timeout: 1000 });
   const banks = Object.entries(context.window).filter(([key, value]) => /^QUESTIONS(?:_|$)/.test(key) && Array.isArray(value));
   const questions = banks.flatMap(([, bank]) => bank);
   if (!questions.length || questions.some(q => !q.id) || new Set(questions.map(q => q.id)).size !== questions.length) throw new Error('問題IDの欠落・重複、または問題数0');
   console.log(JSON.stringify({ questionFiles: files.filter(f => f.startsWith('data/questions')).length, banks: banks.length, questions: questions.length }));
   NODE
   ```

3. 画像を足す：`python3 scripts/gen_images.py --only <問題id> --from-questions`（下の「画像の作り方」）
4. ブラウザで `index.html` を開いて該当ステージを解く
5. `git commit` → `git push origin main`（数十秒で公開に反映）

ステージの問題数を増やしても、クリア条件（正答率）はそのまま効く。問題バンクの版を上げるときは `data/curriculum.js` の `version` も上げる（結果画面とログに出る）。

### 画像（章の扉絵・ステージの場面絵）を作る
場面の指定は `data/curriculum.js` の `imageStyle`（共通）と各 `scene`（diag・c1〜c8・s1-1〜s8-3＝37枚）。Codex 内蔵の image2（gpt-image-2）で生成する。

```bash
python3 scripts/gen_images.py --from-curriculum --only c1                     # まず1枚試す（約100秒）
python3 scripts/gen_images.py --from-curriculum --parallel 3 --skip-existing  # 残りを並列3で（37枚で20〜30分）
```

- ChatGPT サブスク枠で動く（`codex login status` が「Logged in using ChatGPT」であること）。API キー（`.env`）は使わず、戻りの `MODEL: gpt-image-2` を1枚ごとに検証する（違えば失敗扱い・自動で1回リトライ）
- 出力：`img/<id>.jpg`（横960px・品質80・Web配信用）。原寸PNGは `img/_raw/`、作業ログは `_stock/`、結果は `img/_log.jsonl`。`_raw` と `_stock` は `.gitignore` 済みで Git に入れない
- 画像に文字・数字・吹き出しは入れない（日本語が崩れるため。説明文は HTML 側で出す）。`scene` を直したら `--only <id>` で該当の1枚だけ作り直す

### 進捗の保存先（GAS）を直す
1. `gas/Code.js` を編集
2. `cd gas && clasp push -f`（ソース同期）
3. 動作を変えたら `clasp deploy -i <既存のdeploymentId> -d "説明"`（公開版の更新。新しい deployment を作ると URL が変わるので、必ず既存IDを `-i` で指定）
4. `clasp deployments` で公開版を確認

ウェブアプリURL（`index.html` の `window.GAS_URL`）は README 末尾の「公開情報」に記録する。

### localStorage の版
保存形式を変えるときは `js/store.js` の `KEY` を上げる（古い端末の進捗は初期化されるが、名前＋合言葉でスプレッドシートから戻る）。

### 進捗の復元（名前＋合言葉）
- 初回に名前と4桁の合言葉を決める。GAS の「受講者」シートに名前と合言葉のハッシュ（SHA-256）を保存
- 別の端末で同じ名前＋合言葉を入れると、`?action=restore` が進捗ログを集計して返し、端末の記録と良い方を残して合流する
- 合言葉を忘れた人は、石島さんが「受講者」シートのその行を消す → 次回は新規登録になる（進捗ログは残るので、同じ名前で登録し直せば記録も戻る）

## 検証のしかた

- 受講者フロー：名前→記帳0-1の5問→4問未満なら再挑戦→4問以上で0-2へ→全ステージ合格後に章末チェック
- 保存：リロードしても進捗が残る
- 送信：ステージを終えるたびに「進捗ログ」に1行追加。同じ logId は二重に入らない。オフラインで解いた分は次回起動で再送
- 図解：各章の図で操作が効き、375px幅で横スクロールが出ない

## 公開情報

- GAS ウェブアプリURL：https://script.google.com/macros/s/AKfycbxeHMXOCjEd1-VPHxlM3yyty6kzxCYo2NmnRS3sBOj0piYlnOSu66i6Lpg7Yr9HceaE/exec
- deploymentId：AKfycbxeHMXOCjEd1-VPHxlM3yyty6kzxCYo2NmnRS3sBOj0piYlnOSu66i6Lpg7Yr9HceaE（@5・2026-10-19 v2.1。URLは@1から変わっていない）
- 初回の権限承認は 2026-10-17 に石島さんが実施済み。未承認だと exec が「アクセス権が必要です」を返す
- `?action=setup` は列の並びが古い進捗ログを新しい並びへ移し、v1（2026-10-15.x）の行と logId の重複を外す（2026-10-19）
- 検証用GET：`?action=ping`／`?action=setup`（ダッシュボード作り直し）／`?action=count&deviceId=…`／`?action=cleanup_test`（受講者名「接続テスト」「動作確認テスト」の行だけ削除）
- clasp のトークンは失効しやすい（`invalid_rapt`）。`clasp push` が失敗したら `clasp login` で再認証

## v2.2（2026-10-26）石島さんの指摘への対応

| 指摘 | 対応 |
|---|---|
| 仕訳が縦並び・税区分が片側 | 借方｜貸方を左右に並べ、それぞれ科目＋税区分を選ぶ。答えは `answer:{debit, debitTax, credit, creditTax}`（BS科目は「対象外（不課税）」） |
| 解説が短い・絵がほしい | 全問の `explanation` を「結論→なぜ→やりがちな誤り→現場ではこう見る」の4〜6文に。`explainScene` から解説の絵 `img/e-<id>.jpg` を生成（仕訳問題は正解の仕訳表をラベル入りで） |
| 図解が文字ばかりで小さい | 図解の上にラベル入りの説明図 `img/d-<S〜>.jpg`。SVG は横スクロール枠で原寸表示 |
| 今いる場所が分からない | 画面上部に現在地（入口（トップ）› 経理の道 › 第N章 › 📍 ステージ）。各段をタップで戻れる |

ラベル入りの説明図（図解・仕訳表）は `scripts/gen_images.py --input <json>` に `prompt` を直接渡す（文字を入れる指示を含める。`_stock/diagram_prompts.json` が例）。マンガ場面の絵は `scene` 渡し（文字なしの共通ルールが付く）。

## v2.3（2026-10-27）クリア基準＝「3店舗規模の飲食店・美容・小売の記帳代行ができる」

石島さんの決定：学習を終えたら3店舗運営規模の飲食店・サービス業の記帳代行が一人でできることをクリア基準にする。会計ソフトの操作は入れない。財務の道も同じ基準（財務支援ができる）にする。

| 増えたもの | 中身 |
|---|---|
| 第0章 簿記の土台（4ステージ） | 5つの箱・B/S・P/L・C/F とその連動。連動シミュレーター（`js/diagrams.js` の S0：取引を押すと3表の動く行が光る） |
| 第9章 飲食店3店舗の記帳（6ステージ） | 題材 `docs/題材_3店舗の飲食店.md`（架空の「まる食堂」）。現金売上・決済5種・仕入と棚卸・店舗別損益・出店費用・アルバイト人件費 |
| 第10章 美容・小売の記帳と代行の進め方（5ステージ） | 美容室・雑貨店の固有取引、資料の集め方、月次締めと質問、報告と税理士への引き継ぎ |
| 卒業試験 30問 | まる食堂の4月分を資料→仕訳→照合→報告まで。全章クリアで開き、90%で合格＝「記帳代行 独り立ち」バッジ。ダッシュボードに独り立ちの一覧 |
| 各ステージ10問 | 合計 490問（診断30＋43ステージ×10＋卒業試験30）。問題ファイルは `data/questions-add-5〜8.js` |

絵は `scripts/retry_images.sh` が足りない分（章・ステージ・問題・解説）を拾って生成する。

## v2.4（2026-11-07）管理者ページ・飲食店の数字（第3の道）

石島さんの依頼：ダッシュボードを道場のページ内で管理者だけが見られるように／人ごとの進捗・結果・全体の進み具合／管理者のログイン（ID・パス）とスタッフのID・パスを管理／飲食店専門の経理代行に向けて「飲食店の数字」を経理・財務と並べる。

| 増えたもの | 中身 |
|---|---|
| 管理者ページ `#admin`（`js/admin.js`） | フッターの「🔒 管理者」か URL 末尾 `#admin`。タブ：全体（受講者数・7日以内に学習・挑戦回数・学習時間・独り立ち・道ごとの平均進捗・30日の挑戦回数・2週間止まっている人・チームの得意苦手・つまずきやすいステージ・むずかしかった問題）／人ごと（一覧→個人の章ごとの進み・診断・間違えが多い分野・最近の挑戦）／ステージ別／スタッフのID・パス（追加・パス再設定・停止/再開・メモ・削除）／設定（自己登録の可否・管理者アカウントの追加/再設定/削除・自分のパスワード変更） |
| GAS の管理者API（`gas/Code.js` の `adminApi_`） | POST `{kind:"admin", op, token}`。管理者は「管理者」シート（ID・ソルト付きハッシュ）。ログインで6時間有効のトークン（CacheService）。10回失敗で15分ロック。初回・再設定後はパスワード変更まで中を見られない |
| 最初の管理者 | ID `admin`。初期パスワードはスプレッドシートの「管理者」タブD列にだけ書かれる（`?action=setup` か初回アクセスで作成）。初回ログインで変更するとD列は消える |
| スタッフの状態 | 「受講者」シートに 状態（有効/停止）・登録元（本人/管理者:ID）・メモ を追加。停止中は記録もログインも不可。設定で自己登録を止めると、管理者が追加した人だけが入れる |
| 合言葉 | 数字4桁 → 4〜32文字（既存の4桁はそのまま使える） |
| 飲食店の数字（`data/inshoku.js`） | 入口に3枚目のカード。`window.INSHOKU`（章 r1〜r6・各3ステージ・track:"inshoku"）と `QUESTIONS_INSHOKU`。エンジンは経理と共通（`js/app.js` の `chaptersOf(track)`）。進捗ログの章ID が `r` で始まる行が飲食店の道。卒業試験の条件（全章クリア）は経理の道だけで数える |

画像：飲食店の道の章・ステージ・問題の絵（`img/r*.jpg`・`img/qr*.jpg`・入口 `img/t-inshoku.jpg`）は未生成。ないときは絵なしで表示される。

## v2.5（2026-11-08）全問点検と、飲食店の現場で毎週起きる作業

石島さんの依頼：記帳道場の問題が本当に全部合っているかを詳細に点検（間違っていると教育自体が間違う）／飲食店の顧問先の現場（Slack）と照らして、必要な数字と学びが得られるかを点検。

| 変わったもの | 中身 |
|---|---|
| 全580問の点検と修正 | 正解が1つに決まらない9問に条件を足し、解説の事実の誤り25問を直した（令和8年の改正：社保の賃金要件の撤廃・年収178万円・源泉税額表、経過措置は仕入日で判定、印紙は非課税 など）。版は 2026-11-08.1 |
| 飲食店の数字に3ステージ | r2-4 歩留まりと理論原価との差（6問）／r3-4 日次FL集計の入力ルール（10問）／r6-4 月の途中の着地予測（8問）。r2-1・r5-1 に在庫日数と棚卸の頻度（5問） |
| 第9章に1ステージ | s9-7 デリバリーの週次精算（10問）。s9-2 に週次入金への切り替え（5問）。題材のデリバリーXは2026年11月から週次精算 |
| 問題数 | 合計 624問（追加44問は `data/questions-add-9.js`） |

