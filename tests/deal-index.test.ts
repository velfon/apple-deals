import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  CATEGORIES,
  CATEGORY_LABELS,
  LISTING_MIN_RATE,
  LISTING_MIN_SAVING_JPY,
  SAFE_WARRANTY_DAYS,
  SORTS,
  buildIndexedDeals,
  compareDeals,
  filterAndSortDeals,
  indexDeal,
  meetsListingCriteria,
  normalize,
  safetyIssues,
  tokenizeQuery,
  type Category,
  type Deal,
  type DealsFile,
  type Offer,
  type SortKey,
  type ViewState,
} from "../src/deal-index.ts";

// Legacy unindexed baseline functions for equivalence verification
const legacySortedOffers = (d: Deal) => [...d.offers].sort((a, b) => a.totalJpy - b.totalJpy);

function legacySafetyIssues(o: Offer): string[] {
  const issues: string[] = [];
  if (typeof o.warrantyDays !== "number") issues.push("保証期間を確認できず");
  else if (o.warrantyDays < SAFE_WARRANTY_DAYS) issues.push(`保証${o.warranty}`);
  if (o.batteryStated !== true || !o.battery.trim()) issues.push("バッテリー基準の記載なし");
  return issues;
}

const legacyIsSafe = (o: Offer) => legacySafetyIssues(o).length === 0;
const legacySafeBestOf = (d: Deal) => legacySortedOffers(d).find(legacyIsSafe);
const legacyMainOfferOf = (d: Deal) => legacySafeBestOf(d) ?? legacySortedOffers(d)[0];

function legacyMeetsListingCriteria(d: Deal): boolean {
  const cheapest = legacySortedOffers(d)[0];
  if (!cheapest || !(d.applePriceJpy > 0)) return false;
  const saving = d.applePriceJpy - cheapest.totalJpy;
  return saving >= LISTING_MIN_SAVING_JPY || saving / d.applePriceJpy >= LISTING_MIN_RATE;
}

function legacySearchText(d: Deal): string {
  const cat = CATEGORIES.find(([k]) => k === d.category)?.[1] ?? "";
  return normalize(
    [d.title, d.model, d.chip, d.memory, d.storage, d.connectivity, d.appleModelNumber ?? "", cat, ...(d.keywords ?? [])].join(" "),
  );
}

function legacyMatchesQuery(d: Deal, q: string): boolean {
  const tokens = q.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).map(normalize);
  if (!tokens.length) return true;
  const text = legacySearchText(d);
  return tokens.every((t) => text.includes(t));
}

function legacyCompareDeals(a: Deal, b: Deal, sort: SortKey): number {
  const [ma, mb] = [legacyMainOfferOf(a), legacyMainOfferOf(b)];
  const saving = (d: Deal, m: Offer) => d.applePriceJpy - m.totalJpy;
  switch (sort) {
    case "rate":
      return saving(b, mb) / b.applePriceJpy - saving(a, ma) / a.applePriceJpy;
    case "price-asc":
      return ma.totalJpy - mb.totalJpy;
    case "price-desc":
      return mb.totalJpy - ma.totalJpy;
    default: {
      const safeA = legacySafeBestOf(a) ? 1 : 0;
      const safeB = legacySafeBestOf(b) ? 1 : 0;
      return safeB - safeA || saving(b, mb) - saving(a, ma);
    }
  }
}

function legacyFilterAndSort(deals: Deal[], st: ViewState): Deal[] {
  const listed = deals.filter((d) => d.offers?.length && legacyMeetsListingCriteria(d));
  return listed
    .filter((d) => (st.cat === "all" || d.category === st.cat) && legacyMatchesQuery(d, st.q) && (!st.safeOnly || legacySafeBestOf(d)))
    .sort((a, b) => legacyCompareDeals(a, b, st.sort));
}

function makeOffer(overrides: Partial<Offer> = {}): Offer {
  return {
    shop: "テストショップ",
    type: "used",
    priceJpy: 100000,
    totalJpy: 100000,
    condition: "ランクA",
    color: "スペースグレイ",
    battery: "85%",
    batteryStated: true,
    warranty: "3ヶ月",
    warrantyDays: 90,
    url: "https://example.com/item",
    note: "",
    checkedAt: "2026-12-27",
    ...overrides,
  };
}

function makeDeal(overrides: Partial<Deal> = {}): Deal {
  return {
    id: "deal-1",
    title: "MacBook Air M2 16GB 256GB",
    category: "mac",
    model: "MacBook Air 13インチ",
    chip: "M2",
    memory: "16GB",
    storage: "256GB",
    connectivity: "Wi-Fi",
    applePriceJpy: 150000,
    appleColor: "スペースグレイ",
    appleUrl: "https://www.apple.com/jp/shop/product/test",
    offers: [makeOffer()],
    ...overrides,
  };
}

const dealsFile = JSON.parse(readFileSync(new URL("../public/data/deals.json", import.meta.url), "utf8")) as DealsFile;

describe("CATEGORY_LABELS", () => {
  it("contains every entry from CATEGORIES", () => {
    assert.equal(CATEGORY_LABELS.size, CATEGORIES.length);
    for (const [k, label] of CATEGORIES) {
      assert.equal(CATEGORY_LABELS.get(k), label);
    }
  });
});

describe("tokenizeQuery", () => {
  it("handles empty, whitespace, full-width, and mixed-case queries", () => {
    assert.deepEqual(tokenizeQuery(""), []);
    assert.deepEqual(tokenizeQuery("   \u3000 \t "), []);
    assert.deepEqual(tokenizeQuery("Ｍ２　２５６ＧＢ"), ["m2", "256gb"]);
    assert.deepEqual(tokenizeQuery("  iPad   Pro  8GB "), ["ipad", "pro", "8gb"]);
  });
});

describe("equivalence with legacy implementation on public/data/deals.json", () => {
  const indexed = buildIndexedDeals(dealsFile.deals);
  const queries = [
    "",
    "   ",
    "\u3000",
    "8GB",
    "８ＧＢ",
    "m2 256gb",
    "Ｍ２　２５６ＧＢ",
    "iPhone 1TB",
    "ｉＰａｄ　Ｐｒｏ",
    "FNXR3J/A",
    "2022",
    "存在しないキーワード",
  ];
  const cats: (Category | "all")[] = ["all", "mac", "ipad", "iphone", "watch", "other"];
  const sorts: SortKey[] = SORTS.map(([k]) => k);

  it("produces identical sort order, filter results, main/hero/unsafe offers, and safety issues", () => {
    for (const sort of sorts) {
      for (const safeOnly of [false, true]) {
        for (const cat of cats) {
          for (const q of queries) {
            const st: ViewState = { q, cat, sort, safeOnly };
            const expected = legacyFilterAndSort(dealsFile.deals, st);
            const actual = filterAndSortDeals(indexed, st);
            assert.deepEqual(
              actual.map((x) => x.deal.id),
              expected.map((d) => d.id),
              `Mismatch for state ${JSON.stringify(st)}`,
            );
            for (let i = 0; i < actual.length; i++) {
              const item = actual[i];
              const d = expected[i];
              assert.equal(item.main.offer, legacyMainOfferOf(d));
              assert.equal(item.hero?.offer, legacySafeBestOf(d));
              assert.equal(item.hasSafe, Boolean(legacySafeBestOf(d)));
              assert.deepEqual(
                item.offers.map((o) => ({ offer: o.offer, issues: o.issues, isSafe: o.isSafe })),
                legacySortedOffers(d).map((o) => ({
                  offer: o,
                  issues: legacySafetyIssues(o),
                  isSafe: legacyIsSafe(o),
                })),
              );
            }
          }
        }
      }
    }
  });
});

describe("edge cases", () => {
  it("handles deals where all offers fail safety rules", () => {
    const deal = makeDeal({
      id: "all-unsafe",
      applePriceJpy: 180000,
      offers: [
        makeOffer({ shop: "B", totalJpy: 140000, warrantyDays: 30, warranty: "30日" }),
        makeOffer({ shop: "A", totalJpy: 120000, warrantyDays: null, batteryStated: false, battery: "" }),
      ],
    });
    const item = indexDeal(deal);
    assert.equal(item.hero, undefined);
    assert.equal(item.hasSafe, false);
    assert.equal(item.cheapestUnsafe?.offer.shop, "A");
    assert.equal(item.main.offer.shop, "A");
    assert.deepEqual(item.main.issues, ["保証期間を確認できず", "バッテリー基準の記載なし"]);
    assert.equal(item.saving, 60000);
    assert.equal(item.rate, 60000 / 180000);
    assert.equal(meetsListingCriteria(item), true);
  });

  it("handles missing keywords and appleModelNumber", () => {
    const deal = makeDeal({
      id: "no-optional-fields",
      keywords: undefined,
      appleModelNumber: undefined,
    });
    const item = indexDeal(deal);
    assert.ok(item.searchText.includes("macbookair"));
    assert.ok(item.searchText.includes("mac"));
  });

  it("guards division by zero when applePriceJpy is not positive", () => {
    const zeroDeal = makeDeal({ id: "zero-price", applePriceJpy: 0 });
    const negDeal = makeDeal({ id: "neg-price", applePriceJpy: -1000 });
    const zeroItem = indexDeal(zeroDeal);
    const negItem = indexDeal(negDeal);
    assert.equal(zeroItem.rate, 0);
    assert.equal(negItem.rate, 0);
    assert.equal(meetsListingCriteria(zeroItem), false);
    assert.equal(meetsListingCriteria(negItem), false);
  });

  it("preserves tie-breaking stability across all SortKey modes", () => {
    const dealA = makeDeal({
      id: "tie-a",
      applePriceJpy: 150000,
      offers: [makeOffer({ shop: "ShopA", totalJpy: 100000 })],
    });
    const dealB = makeDeal({
      id: "tie-b",
      applePriceJpy: 150000,
      offers: [makeOffer({ shop: "ShopB", totalJpy: 100000 })],
    });
    const indexed = buildIndexedDeals([dealA, dealB]);
    for (const [sort] of SORTS) {
      assert.equal(compareDeals(indexed[0], indexed[1], sort), 0);
      const sorted = filterAndSortDeals(indexed, { q: "", cat: "all", sort, safeOnly: false });
      assert.deepEqual(
        sorted.map((x) => x.deal.id),
        ["tie-a", "tie-b"],
      );
    }
  });

  it("evaluates safetyIssues accurately", () => {
    assert.deepEqual(safetyIssues(makeOffer({ warrantyDays: 90, batteryStated: true, battery: "80%以上" })), []);
    assert.deepEqual(safetyIssues(makeOffer({ warrantyDays: 89, warranty: "89日", batteryStated: true, battery: "80%以上" })), [
      "保証89日",
    ]);
    assert.deepEqual(safetyIssues(makeOffer({ warrantyDays: null, batteryStated: true, battery: "   " })), [
      "保証期間を確認できず",
      "バッテリー基準の記載なし",
    ]);
  });

  it("checks meetsListingCriteria against cheapest offer even when hero is pricier", () => {
    const deal = makeDeal({
      id: "cheap-unsafe-expensive-safe",
      applePriceJpy: 100000,
      offers: [
        makeOffer({ shop: "SafeExpensive", totalJpy: 95000, warrantyDays: 90, batteryStated: true, battery: "90%" }),
        makeOffer({ shop: "UnsafeCheap", totalJpy: 80000, warrantyDays: 30, warranty: "30日", batteryStated: false, battery: "" }),
      ],
    });
    const item = indexDeal(deal);
    assert.equal(item.hero?.offer.shop, "SafeExpensive");
    assert.equal(item.main.offer.shop, "SafeExpensive");
    assert.equal(item.saving, 5000);
    // Cheapest offer saves 20,000 JPY (20%), meeting listing criteria
    assert.equal(meetsListingCriteria(item), true);
  });

  it("does not touch deal.offers during filterAndSortDeals", () => {
    const deal = makeDeal({
      id: "no-resort",
      offers: [
        makeOffer({ shop: "B", totalJpy: 110000 }),
        makeOffer({ shop: "A", totalJpy: 100000 }),
      ],
    });
    const indexed = buildIndexedDeals([deal]);
    // Replace deal.offers with a throwing getter after indexing to prove filterAndSortDeals never reads deal.offers
    Object.defineProperty(indexed[0].deal, "offers", {
      get() {
        throw new Error("deal.offers should not be accessed during filterAndSortDeals");
      },
    });
    const results = filterAndSortDeals(indexed, { q: "M2", cat: "all", sort: "saving", safeOnly: true });
    assert.equal(results.length, 1);
    assert.equal(results[0].deal.id, "no-resort");
  });
});
