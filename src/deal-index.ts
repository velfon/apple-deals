export type OfferType = "used" | "refurbished" | "new";

export type Offer = {
  shop: string;
  type: OfferType;
  priceJpy: number;
  totalJpy: number; // 送料込み総額
  condition: string;
  color: string;
  battery: string;
  batteryStated: boolean; // バッテリー基準（%や下限）が店の表記で明記されているか
  warranty: string;
  warrantyDays: number | null; // 保証日数。期間が読み取れないものは null
  url: string;
  affiliateUrl?: string; // ASP経由のリンク（あれば url より優先）
  affiliateNetwork?: string; // affiliateUrl の提供元（PR表記に追記する名前）
  note: string;
  checkedAt: string;
};

export type Category = "mac" | "ipad" | "iphone" | "watch" | "other";

export type Deal = {
  id: string; // 取り込み・照合用の一意キー
  title: string;
  category: Category;
  model: string; // 例: "iPad Pro 12.9インチ（第6世代）"
  chip: string; // 例: "M2"
  memory: string; // 例: "8GB"
  storage: string; // 例: "256GB"
  connectivity: string; // 例: "Wi-Fi" / "Wi-Fi + Cellular" / "SIMフリー"
  keywords?: string[]; // 表記ゆれ対策の検索語
  appleModelNumber?: string; // Apple整備済の型番（例: FNXR3J/A）
  applePriceJpy: number;
  appleColor: string;
  appleUrl: string;
  appleCheckedAt?: string; // Apple公式の価格・在庫を確認した日（YYYY-MM-DD）
  caution?: string; // カードの注意点1行
  amazonRenewedUrl?: string;
  amazonNote?: string;
  offers: Offer[];
};

export type DealsFile = { updatedAt?: string; deals: Deal[] };

export type SortKey = "saving" | "rate" | "price-asc" | "price-desc";

export type ViewState = { q: string; cat: Category | "all"; sort: SortKey; safeOnly: boolean };

export type IndexedOffer = {
  offer: Offer;
  issues: string[];
  isSafe: boolean;
};

export type IndexedDeal = {
  deal: Deal;
  offers: IndexedOffer[];
  hero: IndexedOffer | undefined;
  cheapestUnsafe: IndexedOffer | undefined;
  main: IndexedOffer;
  saving: number;
  rate: number;
  searchText: string;
  hasSafe: boolean;
};

export const CATEGORIES: [Category | "all", string][] = [
  ["all", "すべて"],
  ["mac", "Mac"],
  ["ipad", "iPad"],
  ["iphone", "iPhone"],
  ["watch", "Apple Watch"],
  ["other", "その他"],
];

export const CATEGORY_LABELS = new Map<Category | "all", string>(CATEGORIES);

export const SORTS: [SortKey, string][] = [
  ["saving", "差額が大きい順"],
  ["rate", "割引率が大きい順"],
  ["price-asc", "価格が安い順"],
  ["price-desc", "価格が高い順"],
];

// 安心条件: 保証90日以上 ＋ バッテリー基準の明記。判定できないものは満たさない扱い（安全側）
export const SAFE_WARRANTY_DAYS = 90;

// 掲載基準: 最安オファー（送料込み）が Apple公式整備済より 15%以上 または 2万円以上 安い
export const LISTING_MIN_RATE = 0.15;
export const LISTING_MIN_SAVING_JPY = 20000;

export function safetyIssues(o: Offer): string[] {
  const issues: string[] = [];
  if (typeof o.warrantyDays !== "number") issues.push("保証期間を確認できず");
  else if (o.warrantyDays < SAFE_WARRANTY_DAYS) issues.push(`保証${o.warranty}`);
  if (o.batteryStated !== true || !o.battery.trim()) issues.push("バッテリー基準の記載なし");
  return issues;
}

// 全角/半角・大文字小文字・空白の違いを吸収して比較する
export const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");

export function tokenizeQuery(q: string): string[] {
  return q.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean);
}

export function indexDeal(d: Deal): IndexedDeal {
  const offers: IndexedOffer[] = [...d.offers]
    .sort((a, b) => a.totalJpy - b.totalJpy)
    .map((offer) => {
      const issues = safetyIssues(offer);
      return { offer, issues, isSafe: issues.length === 0 };
    });
  const hero = offers.find((o) => o.isSafe);
  const cheapestUnsafe = offers.find((o) => !o.isSafe);
  const main = hero ?? offers[0];
  const saving = main ? d.applePriceJpy - main.offer.totalJpy : 0;
  const rate = d.applePriceJpy > 0 ? saving / d.applePriceJpy : 0;
  const cat = CATEGORY_LABELS.get(d.category) ?? "";
  const searchText = normalize(
    [d.title, d.model, d.chip, d.memory, d.storage, d.connectivity, d.appleModelNumber ?? "", cat, ...(d.keywords ?? [])].join(" "),
  );
  return {
    deal: d,
    offers,
    hero,
    cheapestUnsafe,
    main,
    saving,
    rate,
    searchText,
    hasSafe: Boolean(hero),
  };
}

export function meetsListingCriteria(item: IndexedDeal): boolean {
  const cheapest = item.offers[0]?.offer;
  if (!cheapest || !(item.deal.applePriceJpy > 0)) return false;
  const saving = item.deal.applePriceJpy - cheapest.totalJpy;
  return saving >= LISTING_MIN_SAVING_JPY || saving / item.deal.applePriceJpy >= LISTING_MIN_RATE;
}

export function buildIndexedDeals(deals: Deal[]): IndexedDeal[] {
  const listed: IndexedDeal[] = [];
  for (const d of deals) {
    if (!d.offers?.length) continue;
    const indexed = indexDeal(d);
    if (meetsListingCriteria(indexed)) listed.push(indexed);
  }
  return listed;
}

export function compareDeals(a: IndexedDeal, b: IndexedDeal, sort: SortKey): number {
  switch (sort) {
    case "rate":
      return b.rate - a.rate;
    case "price-asc":
      return a.main.offer.totalJpy - b.main.offer.totalJpy;
    case "price-desc":
      return b.main.offer.totalJpy - a.main.offer.totalJpy;
    default: {
      // 差額順: 安心条件クリアのオファーがあるカードを先に
      const safeA = a.hasSafe ? 1 : 0;
      const safeB = b.hasSafe ? 1 : 0;
      return safeB - safeA || b.saving - a.saving;
    }
  }
}

export function filterAndSortDeals(listed: IndexedDeal[], st: ViewState): IndexedDeal[] {
  const tokens = tokenizeQuery(st.q);
  return listed
    .filter(
      (item) =>
        (st.cat === "all" || item.deal.category === st.cat) &&
        (!st.safeOnly || item.hasSafe) &&
        tokens.every((t) => item.searchText.includes(t)),
    )
    .sort((a, b) => compareDeals(a, b, st.sort));
}
