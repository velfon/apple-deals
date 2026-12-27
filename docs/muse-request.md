# Muse への依頼文

ユーザーが Muse に送った文。Muse は 2026-12-28 の更新からこの手順を使う。手順を変えるときは、この文を直してユーザーが送り直す。

> apple-deals の日次更新の手順に、次の内容を加えてください。Claude が行う画面の変更と、Muse が行う価格の更新が、互いを古い版に戻さないようにするためです。
>
> 役割
>
> - Muse：価格と在庫の更新、その公開
> - Claude：画面や機能の変更（GitHub の `main` に反映）
>
> Muse は公開の前に、毎回この順で作業してください。
>
> 1. https://github.com/velfon/apple-deals の `main` から、最新のファイル一式を取得する。Muse が前回使った複製は使い回さない。
> 2. `public/data/deals.json` だけは、公開中の https://apple-deals.lovenf.org/data/deals.json で置き換える。GitHub にある価格は古いことがあるため。
> 3. Muse が確認した価格と在庫を `public/data/deals.json` に反映する。ほかのファイルは変えない。項目の追加や、`amazonRenewedUrl`、`amazonNote`、`affiliateUrl`、`affiliateNetwork` の変更もしない。
> 4. `npm ci`、`npm run check`、`npm run build` を順に実行し、できた `dist` を公開する。
>
> 途中で失敗したら、Muse は公開せずに、理由をユーザーに知らせてください。画面や機能の変更が必要だと気づいたときも、Muse は直さずにユーザーに知らせてください。変更は Claude が行います。
>
> この手順を Muse の環境で実行できるか、できない場合はどこで止まるかを、ユーザーに教えてください。
