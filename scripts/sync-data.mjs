// 公開中の deals.json を取り込む。価格は公開中のもの、広告の設定は手元（main）のものを使う。
// 使い方: node scripts/sync-data.mjs [取得元のURL]
import { readFileSync, writeFileSync } from "node:fs";
import { checkData } from "./check-data.mjs";

const FILE = "public/data/deals.json";
const source =
  process.argv[2] ?? "https://apple-deals.lovenf.org/data/deals.json";
const stop = (message) => {
  console.error(`公開を止めました。${message}`);
  process.exit(1);
};

let live;
try {
  const url = new URL(source);
  url.searchParams.set("t", String(Date.now())); // 古いキャッシュを避ける
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  live = await res.json();
} catch (e) {
  stop(`公開中の価格データを取得できません: ${e.message}`);
}

const errors = checkData(live);
if (errors.length)
  stop(`公開中の価格データに問題があります。\n- ${errors.join("\n- ")}`);

const local = JSON.parse(readFileSync(FILE, "utf8"));
if (local.updatedAt > live.updatedAt) {
  stop(
    `手元の価格データ（${local.updatedAt}）が公開中（${live.updatedAt}）より新しくなっています。どちらが正しいか確認してください。`,
  );
}

const copy = (from, to, names) => {
  for (const name of names)
    if (from?.[name] !== undefined) to[name] = from[name];
};
const localDeals = new Map(local.deals.map((deal) => [deal.id, deal]));
for (const deal of live.deals) {
  const localDeal = localDeals.get(deal.id);
  copy(localDeal, deal, ["amazonRenewedUrl", "amazonNote"]);
  for (const offer of deal.offers) {
    const localOffer = localDeal?.offers.find(
      (o) => o.shop === offer.shop && o.url === offer.url,
    );
    copy(localOffer, offer, ["affiliateUrl", "affiliateNetwork"]);
  }
}

writeFileSync(FILE, `${JSON.stringify(live, null, 2)}\n`);
console.log(`公開中の価格データ（${live.updatedAt}）を取り込みました。`);
