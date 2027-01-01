# apple-deals の作業ルール

Muse と Claude が共同で管理している。**Muse は情報の更新、Claude は実装**を担当する。
双方が別々の環境から公開するので、公開の前に必ず相手の最新を取り込む。

## 正本

| 内容 | 正本 | 変える人 |
| --- | --- | --- |
| 価格データ `public/data/deals.json` | 公開中の https://apple-deals.lovenf.org/data/deals.json | Muse |
| それ以外のすべて | GitHub の `main` | Claude |

`deals.json` のうち、次は GitHub の `main` を正本とし、Claude が変える。

- 項目の追加・削除・名前の変更
- 広告の設定: `amazonRenewedUrl`、`amazonNote`、`affiliateUrl`、`affiliateNetwork`

GitHub にある `deals.json` の価格は、古いことがある。価格の確認には公開中のデータを使う。

## 情報の更新（Muse）

毎朝10:30ごろに行う。手順は `docs/muse-request.md` にある。
画面や仕組みの変更が必要だと気づいたら、自分では直さず、本人に伝える。

## 実装（Claude）

1. 最新の `origin/main` から `claude/` で始まるブランチを作る。
2. 価格、在庫、確認日、`caution` は変えない。
3. `deals.json` に項目を足すときは、まず省略できる項目にする。公開中のデータにはまだ無いため。
4. プルリクエストを出す前に、手元で `npm run lint`、`npm run check`、`npm run build` を実行し、すべて通ることを確認する。
5. プルリクエストを出す。`main` へ直接プッシュしない。`main` に入ったものは、次の Muse の更新でも公開される。
6. 仕様が変わったら `HANDOFF.md` を直す。日々の価格の記録は書かない。
7. マージ後、最新の `main` から `npm run deploy` で公開する。公開中の価格データは自動で取り込まれる。
8. 10:00〜11:30（日本時間）は、Muse の更新と重なるので公開しない。

## 両方が守ること

- 検査で止まったら、検査を外したり別の方法で公開したりせず、理由を報告する。
- `HANDOFF.md` の「規約まわり（壊さないこと）」を守る。
- リポジトリは公開されている。鍵、個人情報、非公開のリストを入れない。
