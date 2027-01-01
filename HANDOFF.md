# HANDOFF — apple-deals

Apple公式整備済製品と「安心条件（保証90日以上＋バッテリー基準明記）」を満たす他店最安を比較する公開ページ。SNS投稿の誘導先。対象は Apple公式整備済製品に載っているものすべて（Mac・iPad・iPhone など）で、掲載基準を満たすものだけ表示（現掲載は iPad 3・iPhone 2）。

- 公開: https://apple-deals.lovenf.org/ （https://apple-deals.lovenf.workers.dev/）／ GitHub: velfon/apple-deals（公開）
- Muse（情報の更新）と Claude（実装）の分担、公開の手順: `AGENTS.md`
- Cloudflare Workers の静的アセットのみ（Worker スクリプトなし）

## 構成の要点

```
index.html              上部の短い【PR】表記・ヒーロー（リード文 → 対象範囲 → 掲載基準）・フッター（広告について）。/config.js と LinkSwitch(vcdal.js) を head で読む
src/main.ts             deals.json → 掲載基準で絞る → 検索・絞り込みUI（finder）→ カード描画
src/style.css           モバイル優先・基準18px
public/data/deals.json  比較データ（Muse が毎朝更新。価格の正本は公開中のもの。ビルド時に dist へコピー）
scripts/                データの検査（check-data）、公開前の検査（check-deploy）、公開中の価格の取り込み（sync-data）、公開後の確認（verify-deploy）
public/config.js        AMAZON_ASSOCIATE_TAG="lovenfdiary-22"、var vc_pid="892783454"（LinkSwitch）
public/404.html         404（config.js・vcdal.js・favicon も読む）
public/favicon.svg      ファビコン原本（紺 #14213d 角丸地に黄 #ffd23f の値札＋%）。PNG はここから rsvg-convert で生成
public/favicon-32x32.png, public/apple-touch-icon.png（180、角丸なし＝iOS が丸める）
```

- データ: カード `id（照合キー）, title, category(mac|ipad|iphone|watch|other), model, chip, memory, storage, connectivity, keywords[], appleModelNumber, applePriceJpy, appleColor, appleUrl, appleCheckedAt（Apple公式の価格・在庫の確認日。価格行に表示）, caution（注意点1行）, amazonRenewedUrl, amazonNote, offers[]`。データに追加するだけで検索・カテゴリ件数に反映される。
  オファー `shop, type(used|refurbished|new), priceJpy, totalJpy(送料込み), condition, color, battery, batteryStated, warranty, warrantyDays(不明はnull), url, affiliateUrl, affiliateNetwork, note, checkedAt`。
- 安心条件 = `warrantyDays >= 90` かつ `batteryStated === true` かつ battery 非空。判定不能は未達（安全側）。保証換算: 3ヶ月=90、1ヶ月=30、1年=365。
- 掲載基準（main.ts `meetsListingCriteria`）: 最安オファー（送料込み）が Apple 公式より 15%以上 または 2万円以上 安いカードだけ表示。基準外はデータにあっても出ない。冒頭の「掲載基準」に同じ内容と掲載件数（`data-listed-count`）を表示。
- 検索・絞り込み: キーワード（NFKC・大小文字・空白を無視、空白区切り AND。対象は title/model/chip/memory/storage/connectivity/型番/カテゴリ名/keywords）、カテゴリ（0件は無効表示）、並び替え（差額順＝安心条件クリア優先／割引率順／価格の安い順／高い順）、「安心条件クリアのみ」。状態は URL（`?q=&cat=&sort=&safe=1`）に残るので SNS で条件付きリンクを共有できる。0件時は掲載基準を添えた「条件に合う商品はありません」と「条件をクリア」。
- 比べる価格（価格バー・差額シール・「〇〇で見る」）= 安心条件クリアの最安。それより安い未達品は「参考最安（短期保証・条件未達）」の破線枠に理由タグ付きで表示。クリア品ゼロのカードは「安心条件クリアなし」と明記し参考最安を同じ位置に（色を落とす）。カード順はクリア品ありを先に差額順。
- リンク: `affiliateUrl`（http/https）があれば url より優先し `rel="sponsored noopener"`。その `affiliateNetwork` 名をフッター「広告について」の一覧（`#ad-networks`）へ自動追記。affiliateUrl が無い事業者は載らない。
- 広告表記: 上部は「【PR】このページにはアフィリエイト広告が含まれます。広告について」だけ（本文と同じ 1rem・最上部＝ステマ規制対応）。事業者名の列挙はフッターの `<details>`「広告について」へ。Amazon 必須文言（運営規約第5条）は折りたたみの外、フッター先頭に常時表示（HTML で常時表示、タグ空のときだけ main.ts が隠す）＋詳細内にも記載。上部リンクで詳細が開く。
- 規約まわり（壊さないこと）: Amazon 価格は手入力表示しない／Amazon リンクは config のタグを付け直し `rel="sponsored"`／上部【PR】常時表示＋Amazon 必須文言の常時表示／LinkSwitch 設置維持。vcdal.js は `tag=` 付き Amazon リンクを変換しない実装（確認済み）。
- Amazon整備済み品は別枠・価格比較対象外（出品者整備・最低180日保証、Apple公式1年保証とは別物、と箇条書きで明記）。

## 今回決めたこと

- 2026-12-30 対象範囲の文面（ユーザー承認済み・原文のまま）をヒーローの掲載基準の直前に追加:「対象は、Apple公式整備済製品に載っているものすべてです。iPhoneやiPadだけでなく、Macも含みます。ただし、掲載基準（公式整備済より15%以上または2万円以上安いこと、送料込み）を満たさないものは載せていません。」。食い違うリード文の「Mac・iPadを中心に掲載していきます（現在はiPad・iPhoneのみ）。」は削除。
- 2026-12-28 文言: サイト上の「主役」をやめた。掲載基準の2項目めを「比べる価格は安心条件クリア最安（保証90日以上＋バッテリー基準明記の店のうち、最も安いもの）です。保証が短い店や、保証・バッテリーの記載がない店は「参考最安」として分けて表示します。」に。HANDOFF 内の説明でも「比べる価格」と呼ぶ（過去の記録の「主役」はそのまま）。
- 2026-12-27 ファビコン追加: 値札タグ＋%の自作意匠（Appleロゴは商標のため不使用）。色はサイトの --ink（紺）と --sticker（黄）。index.html と 404.html の head に `rel="icon"`（SVG・32px PNG）、index.html に `rel="apple-touch-icon"`。デプロイ後、本番 HTML に link タグがあり 3 ファイルとも HTTP 200 を確認。再生成: `rsvg-convert -w 32 -h 32 public/favicon.svg -o public/favicon-32x32.png`、apple-touch-icon は SVG の `rx="14"` を外したものを 180px で書き出す。

### 2026-12-23

- 運営者表記を lovenf.org に統一（フッター「運営: lovenf.org」、広告についての「運営者（lovenf.org）」）。

- 12/23 夜の再確認を反映: Apple公式5件は価格変更なし・在庫あり（`appleCheckedAt`=12-23）。128GB のイオシスは売り切れのため offer 削除（主役 fs-mobile は不変、参考最安がじゃんぱら 122,980 に）。エムティーエム 1TB は「未使用に近い」・保証欄は「保証条件は商品ページでご確認ください」（warrantyDays=null＝未達）。PRODIG 11インチは在庫表示が矛盾している旨を注記。offer の `checkedAt` は実際に確認できたもの（イオシス 1TB、エムティーエム、Back Market 512GB、PRODIG 11インチ）だけ 12-23 にし、読めなかった offer は 12-21 のまま（確認していない日付を付けない）。保証不明の理由タグは「保証期間を確認できず」。

- Amazon 開示文を「Amazonのアソシエイトとして、lovenf.orgは適格販売により収入を得ています。」に変更（index.html のフッター常時表示と「広告について」内の2か所）。

- 冒頭に掲載基準（15%以上または2万円以上安い／主役は安心条件クリア最安・短期保証は参考最安／価格は確認日時点）を明記し、コードでも同じ基準で絞る。ロードマップ2のうち検索・絞り込みUIとスキーマ拡張まで実施。商品は増やしていない（鮮度確認が必要なため）。

- 広告表記の整理（ユーザー要望）: 上部を短くし、詳細はフッターの「広告について」へ。上記「広告表記」のとおり。利用中として載せるのは Amazonアソシエイトと Yahoo!ショッピング（NAINS AFFILIATE）のみ。

- Gemini 競合レポート（/tmp/apple-competitor-report.md）のロードマップ1のうちコードでできる部分を実装。
- Back Market の iPad ページ・イオシスの iPad ページにはバッテリー基準の文言が無いため `batteryStated=false`（→ 12.9インチ 256GB はクリア品なし）。
- 結果（価格は 2026-12-21 確認のまま）: 1TB=イオシス 150,440／512GB=Back Market 131,889／12.9 128GB=fs-mobile 135,700（未開封・海外版技適あり）／11インチ=PRODIG 120,600／12.9 256GB=クリアなし（参考 イオシス 125,440）。

## 未解決点（ユーザー作業を含む）

- **ASP申請（ユーザー作業）**: Back Market（A8.net 等）、にこスマ（バリューコマース / A8.net 等）、楽天アフィリエイト（じゃんぱら楽天店・fs-mobile 等の楽天リンク用）、PRODIG（楽天店経由の可否）。提携可否・料率はレポートでも未確認。
  手順: 提携 → 商品リンクを発行 → 該当オファーの `affiliateUrl` と `affiliateNetwork`（例 "A8.net"、"楽天アフィリエイト"）を記入 → `npm run deploy` → PR表記に名前が出ることを確認。
- LinkSwitch で Yahoo! リンクが未変換（app3 応答が空。vc_pid=892783454 でも同じ）→ 管理画面で Yahoo!ショッピング提携・サイト承認を確認。
- 全 offer は 2026-12-27 確認済み。PRODIG（11インチ・512GB）はいずれも残り1個・購入ボタン有効。fs-mobile シルバー売り切れ・にこスマの保証表示矛盾（「1年」と「3ヶ月」の併存）は継続。
- Back Market 512GB ホワイト B ¥121,690（12/21 時点の色選択欄の表示のみ・未確認）。iPad の Back Market/イオシスのバッテリー基準は問い合わせ等で確認できれば安心条件に入りうる。
- デプロイ直後、カスタムドメインの `/` で Cloudflare キャッシュに旧 HTML（削除済み CSS を参照）が数十秒〜数分残ることがあった。現在は `.github/workflows/deploy.yml` と `npm run deploy` の末尾で `node scripts/verify-deploy.mjs` を自動実行し、本番 HTML が `dist/index.html` の最新ハッシュ付き CSS/JS を参照しすべて HTTP 200 を返すまでリトライ確認している。手動確認も `node scripts/verify-deploy.mjs` で実行可能。リトライ上限を超えても旧 HTML が残る場合は Cloudflare のキャッシュ設定を見直す。
- `appledeals.tokyo` との名称の紛らわしさ（レポート指摘）。OGP画像なし。価格の自動取得なし。

## 次にやること

1. 日次の価格・在庫確認と deals.json 更新（Muse が担当。在庫1/残り1個の品＝イオシス 1TB・PRODIG 2件・じゃんぱら 512GB を重点的に）。
2. 274件リストからの取り込み（下記案）で Mac・iPad を追加。ブランド名の検討。
3. ASP 提携後に affiliateUrl を記入（上記手順）。

## 274件リストからの取り込み案（未実装・リストの形式は未確認）

1. 非公開リストを JSON/CSV で書き出す。必要列: Apple型番、品名、カテゴリ、チップ、メモリ、SSD/容量、通信方式、Apple価格・URL、他店オファー（店名・本体価格・送料込み総額・状態・色・バッテリー表記・保証表記・URL・確認日・在庫）。
2. 変換スクリプト（例 `tools/import-list.mjs`、まだ無い）で deals.json の形にする。照合は `appleModelNumber`（無ければ `id`）。既存の手入力項目（caution、amazonRenewedUrl、amazonNote、affiliateUrl/Network）は上書きしない。
3. 安全側の変換: 保証表記から日数が読めなければ `warrantyDays: null`、バッテリーが%や下限で書かれていなければ `batteryStated: false`。
4. 鮮度: 確認日が新しい（例 3日以内）・在庫ありのオファーだけ取り込む。オファー0件のカードは出さない。
5. 掲載基準（15%/2万円）は表示側でも判定されるが、変換時にも落として JSON を軽く保つ。
6. 差額上位と安心条件クリア判定が変わったものは目視で商品ページを確認 → `npm run deploy` → 本番で件数・カテゴリ件数を確認。

## コマンドと自動公開（CD）

- `main` へのマージで `.github/workflows/deploy.yml`（GitHub Environment `production` の `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` を使用、`concurrency: production-deploy` で直列化）が自動実行される。
- 日本時間 10:00〜11:30 の間は `scripts/check-deploy.mjs` が自動停止する。この時間帯にマージした場合は、11:30 以降に GitHub Actions の `deploy` ワークフローを `workflow_dispatch` で再実行する。

```
npm install
npm run dev                   # http://localhost:5173
npm run check                 # deals.json の形式と値を検査
npm run build                 # tsc --noEmit + vite build（テストは無し。型チェックのみ）
node scripts/check-deploy.mjs # 公開前の検査（JST 10:00〜11:30 停止 + origin/main 一致）
node scripts/verify-deploy.mjs # 公開後の確認（本番 HTML とハッシュ付き CSS/JS の HTTP 200）
npm run deploy                # 手元からの代替公開（check-deploy → sync-data → check → build → wrangler deploy → verify-deploy）
```

## 調査メモ（2026-12-21）

- じゃんぱら自社EC停止中（楽天・Yahoo!店は営業）。ゲオ オンラインストアはメンテ中だった。ソフマップは連続アクセスで 403。
- Back Market は Chrome でのみ取得可（URL `l=` 10=A超美品 / 11=B美品 / 12=C良品）。PRODIG は `/collections/{iphone,ipad}/products.json`。
- 除外: エムティーエム 512GB（海外版・技適なし）、ダイワンテレコム 1TB（在庫なし）、B/Cランク、楽天モバイル認定中古（容量別価格不明）。
- Amazon 整備済み品 ASIN: 12.9 256GB=B0BM8HF4H1、iPhone 15 Pro Max 512GB/1TB=B0CMWP7YBM（容量選択が必要）。
