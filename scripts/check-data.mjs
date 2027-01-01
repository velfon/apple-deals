// deals.json の形式と値を検査する。使い方: node scripts/check-data.mjs [ファイル]
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  CATEGORIES,
  DEAL_FIELDS as SCHEMA_DEAL_FIELDS,
  OFFER_FIELDS as SCHEMA_OFFER_FIELDS,
  OFFER_TYPES,
} from "../src/schema.js";

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v) => typeof v === "string";
const isFilled = (v) => isText(v) && v.trim() !== "";
const isYen = (v) => Number.isInteger(v) && v > 0;
const isUrl = (v) => isText(v) && /^https?:\/\//i.test(v) && URL.canParse(v);
const isAmazon = (v) => isUrl(v) && /(^|\.)(amazon\.co\.jp|amzn\.to|amzn\.asia)$/i.test(new URL(v).hostname);
const isDate = (v) => {
  if (!isText(v) || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
};

const text = [isText, "文字列にする"];
const filled = [isFilled, "空でない文字列にする"];
const yen = [isYen, "1以上の整数にする"];
const url = [isUrl, "http(s) の URL にする"];
const urlOrEmpty = [(v) => v === "" || isUrl(v), "空文字か http(s) の URL にする"];
const date = [isDate, "YYYY-MM-DD の実在する日付にする"];

// 項目名: [検査, 直し方, 省略できるか]
const DEAL_FIELDS = {
  id: filled,
  title: filled,
  category: [(v) => CATEGORIES.includes(v), `${CATEGORIES.join(" / ")} のどれかにする`],
  model: filled,
  chip: text,
  memory: text,
  storage: text,
  connectivity: text,
  keywords: [(v) => Array.isArray(v) && v.every(isText), "文字列の配列にする", true],
  appleModelNumber: [...text, true],
  applePriceJpy: yen,
  appleColor: text,
  appleUrl: url,
  appleCheckedAt: [...date, true],
  caution: [...text, true],
  amazonRenewedUrl: [...urlOrEmpty, true],
  amazonNote: [...text, true],
  offers: [Array.isArray, "配列にする"],
};

const OFFER_FIELDS = {
  shop: filled,
  type: [(v) => OFFER_TYPES.includes(v), `${OFFER_TYPES.join(" / ")} のどれかにする`],
  priceJpy: yen,
  totalJpy: yen,
  condition: text,
  color: text,
  battery: text,
  batteryStated: [(v) => typeof v === "boolean", "true か false にする"],
  warranty: text,
  warrantyDays: [(v) => v === null || (Number.isInteger(v) && v >= 0), "0以上の整数か、不明なら null にする"],
  url,
  affiliateUrl: [...urlOrEmpty, true],
  affiliateNetwork: [...text, true],
  note: text,
  checkedAt: date,
};

function assertFieldsAligned(name, schemaFields, validatorFields) {
  const expected = new Set(schemaFields);
  const actual = new Set(Object.keys(validatorFields));
  const missing = schemaFields.filter((f) => !actual.has(f));
  const extra = Object.keys(validatorFields).filter((f) => !expected.has(f));
  if (missing.length || extra.length) {
    throw new Error(
      `${name} が src/schema.js と一致していません (不足: ${missing.join(", ") || "なし"}, 余剰: ${extra.join(", ") || "なし"})`,
    );
  }
}

assertFieldsAligned("DEAL_FIELDS", SCHEMA_DEAL_FIELDS, DEAL_FIELDS);
assertFieldsAligned("OFFER_FIELDS", SCHEMA_OFFER_FIELDS, OFFER_FIELDS);

function checkFields(value, fields, where, errors) {
  for (const [name, [valid, hint, optional]] of Object.entries(fields)) {
    if (value[name] === undefined) {
      if (!optional) errors.push(`${where}: ${name} がない`);
    } else if (!valid(value[name])) {
      errors.push(`${where}: ${name} は${hint}`);
    }
  }
  for (const name of Object.keys(value)) {
    if (!(name in fields)) errors.push(`${where}: ${name} は未定義の項目（追加は実装側で行う）`);
  }
}

export function checkData(data) {
  if (!isObject(data) || !Array.isArray(data.deals)) return ["全体: { updatedAt, deals: [] } の形にする"];

  const errors = [];
  checkFields(data, { updatedAt: date, deals: [Array.isArray, "配列にする"] }, "全体", errors);
  if (data.deals.length === 0) errors.push("全体: deals が空");

  // 日本時間の今日
  const today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
  if (isDate(data.updatedAt) && data.updatedAt > today) errors.push("全体: updatedAt が未来の日付");
  const checkDay = (day, name, where) => {
    if (isDate(day) && isDate(data.updatedAt) && day > data.updatedAt) errors.push(`${where}: ${name} が updatedAt より新しい`);
  };

  const ids = new Set();
  data.deals.forEach((deal, i) => {
    if (!isObject(deal)) return errors.push(`${i + 1}件目: オブジェクトにする`);
    const where = isFilled(deal.id) ? deal.id : `${i + 1}件目`;
    checkFields(deal, DEAL_FIELDS, where, errors);
    if (ids.has(deal.id)) errors.push(`${where}: id が重複している`);
    ids.add(deal.id);
    checkDay(deal.appleCheckedAt, "appleCheckedAt", where);

    if (!Array.isArray(deal.offers)) return;
    deal.offers.forEach((offer, j) => {
      if (!isObject(offer)) return errors.push(`${where} の店 ${j + 1}: オブジェクトにする`);
      const at = `${where} / ${isFilled(offer.shop) ? offer.shop : `店 ${j + 1}`}`;
      checkFields(offer, OFFER_FIELDS, at, errors);
      checkDay(offer.checkedAt, "checkedAt", at);
      if (isYen(offer.priceJpy) && isYen(offer.totalJpy) && offer.totalJpy < offer.priceJpy)
        errors.push(`${at}: totalJpy（送料込み）が priceJpy より安い`);
      if (offer.batteryStated === true && !isFilled(offer.battery))
        errors.push(`${at}: batteryStated が true なのに battery が空`);
      if (isFilled(offer.affiliateUrl) !== isFilled(offer.affiliateNetwork))
        errors.push(`${at}: affiliateUrl と affiliateNetwork は両方そろえる`);
      if (isAmazon(offer.url) || isAmazon(offer.affiliateUrl))
        errors.push(`${at}: Amazon の価格は載せない`);
    });
  });
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2] ?? "public/data/deals.json";
  let errors;
  try {
    errors = checkData(JSON.parse(readFileSync(file, "utf8")));
  } catch (e) {
    errors = [`${file} を読めない: ${e.message}`];
  }
  if (errors.length) {
    console.error(`データの検査で ${errors.length} 件の問題が見つかりました。\n- ${errors.join("\n- ")}`);
    process.exit(1);
  }
  console.log("データの検査: 問題なし");
}
