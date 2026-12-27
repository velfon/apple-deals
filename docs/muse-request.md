# Muse への依頼文

本人が Muse に送る文。

> apple-deals の日次更新の手順に、次の内容を加えてください。私の画面の変更と、そちらの価格の更新が、互いを古い版に戻さないようにするためです。
>
> 公開の前に、毎回この順で行ってください。
>
> 1. https://github.com/velfon/apple-deals の `main` から、最新のファイル一式を取得する。前回の複製は使い回さない。
> 2. `public/data/deals.json` だけは、公開中の https://apple-deals.lovenf.org/data/deals.json で置き換える。GitHub にある価格は古いことがあるため。
> 3. 確認した価格と在庫を `public/data/deals.json` に反映する。ほかのファイルは変えない。項目の追加や、`amazonRenewedUrl`、`amazonNote`、`affiliateUrl`、`affiliateNetwork` の変更もしない。
> 4. `npm ci`、`npm run check`、`npm run build` を順に実行し、できた `dist` を公開する。
>
> 途中で失敗したら、公開せずに理由を知らせてください。画面や機能の変更が必要なときも、直さずに知らせてください。
>
> この手順がそちらの環境で実行できるか、できない場合はどこで止まるかを教えてください。
