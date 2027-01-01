// @ts-check
// deals.json の共通スキーマ定義（ブラウザ側 src/main.ts と Node 側 scripts/ の両方から参照する）

export const CATEGORIES = Object.freeze(/** @type {const} */ (["mac", "ipad", "iphone", "watch", "other"]));

export const OFFER_TYPES = Object.freeze(/** @type {const} */ (["used", "refurbished", "new"]));

/** @typedef {(typeof CATEGORIES)[number]} Category */
/** @typedef {(typeof OFFER_TYPES)[number]} OfferType */

/**
 * @typedef {{
 *   shop: string;
 *   type: OfferType;
 *   priceJpy: number;
 *   totalJpy: number; // 送料込み総額
 *   condition: string;
 *   color: string;
 *   battery: string;
 *   batteryStated: boolean; // バッテリー基準（%や下限）が店の表記で明記されているか
 *   warranty: string;
 *   warrantyDays: number | null; // 保証日数。期間が読み取れないものは null
 *   url: string;
 *   affiliateUrl?: string; // ASP経由のリンク（あれば url より優先）
 *   affiliateNetwork?: string; // affiliateUrl の提供元（PR表記に追記する名前）
 *   note: string;
 *   checkedAt: string;
 * }} Offer
 */

/**
 * @typedef {{
 *   id: string; // 取り込み・照合用の一意キー
 *   title: string;
 *   category: Category;
 *   model: string; // 例: "iPad Pro 12.9インチ（第6世代）"
 *   chip: string; // 例: "M2"
 *   memory: string; // 例: "8GB"
 *   storage: string; // 例: "256GB"
 *   connectivity: string; // 例: "Wi-Fi" / "Wi-Fi + Cellular" / "SIMフリー"
 *   keywords?: string[]; // 表記ゆれ対策の検索語
 *   appleModelNumber?: string; // Apple整備済の型番（例: FNXR3J/A）
 *   applePriceJpy: number;
 *   appleColor: string;
 *   appleUrl: string;
 *   appleCheckedAt?: string; // Apple公式の価格・在庫を確認した日（YYYY-MM-DD）
 *   caution?: string; // カードの注意点1行
 *   amazonRenewedUrl?: string;
 *   amazonNote?: string;
 *   offers: Offer[];
 * }} Deal
 */

/** @typedef {{ updatedAt?: string; deals: Deal[] }} DealsFile */

/** @type {Record<keyof Deal, true>} */
const DEAL_FIELD_MAP = {
  id: true,
  title: true,
  category: true,
  model: true,
  chip: true,
  memory: true,
  storage: true,
  connectivity: true,
  keywords: true,
  appleModelNumber: true,
  applePriceJpy: true,
  appleColor: true,
  appleUrl: true,
  appleCheckedAt: true,
  caution: true,
  amazonRenewedUrl: true,
  amazonNote: true,
  offers: true,
};

/** @type {Record<keyof Offer, true>} */
const OFFER_FIELD_MAP = {
  shop: true,
  type: true,
  priceJpy: true,
  totalJpy: true,
  condition: true,
  color: true,
  battery: true,
  batteryStated: true,
  warranty: true,
  warrantyDays: true,
  url: true,
  affiliateUrl: true,
  affiliateNetwork: true,
  note: true,
  checkedAt: true,
};

export const DEAL_FIELDS = Object.freeze(/** @type {(keyof Deal)[]} */ (Object.keys(DEAL_FIELD_MAP)));
export const OFFER_FIELDS = Object.freeze(/** @type {(keyof Offer)[]} */ (Object.keys(OFFER_FIELD_MAP)));
