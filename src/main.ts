import "./style.css";
import {
  CATEGORIES,
  SORTS,
  buildIndexedDeals,
  filterAndSortDeals,
  type Category,
  type DealsFile,
  type IndexedDeal,
  type IndexedOffer,
  type Offer,
  type OfferType,
  type SortKey,
  type ViewState,
} from "./deal-index";

declare global {
  interface Window {
    APP_CONFIG?: { AMAZON_ASSOCIATE_TAG?: string };
  }
}

const associateTag = (window.APP_CONFIG?.AMAZON_ASSOCIATE_TAG ?? "").trim();

const yen = (n: number) => n.toLocaleString("ja-JP");

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// http(s) 以外のURLはリンクにしない
const safeUrl = (u: string) => (/^https?:\/\//i.test(u.trim()) ? u.trim() : "");

const formatDate = (s: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : s;
};

function amazonSearchUrl(title: string): string {
  const url = new URL("https://www.amazon.co.jp/s");
  url.searchParams.set("k", title);
  if (associateTag) url.searchParams.set("tag", associateTag);
  return url.toString();
}

// Amazonの商品ページURLに設定中のアソシエイトタグを付け直す（データ側のタグ有無・値に依存しない）
function amazonProductUrl(raw: string): string {
  const safe = safeUrl(raw);
  if (!safe) return "";
  const url = new URL(safe);
  if (!/(^|\.)amazon\.co\.jp$/i.test(url.hostname)) return "";
  url.searchParams.delete("tag");
  if (associateTag) url.searchParams.set("tag", associateTag);
  return url.toString();
}

function linkButton(href: string, label: string, kind: string, sponsored = false): string {
  const rel = sponsored ? "sponsored noopener" : "noopener";
  return `<a class="btn btn-${kind}" href="${escapeHtml(href)}" target="_blank" rel="${rel}">${escapeHtml(label)}</a>`;
}

const offerTypeLabel: Record<OfferType, string> = { used: "中古", refurbished: "整備品", new: "未開封" };

const typeTag = (t: OfferType) => `<span class="tag tag-${t}">${offerTypeLabel[t] ?? ""}</span>`;

// 公式と色が違うときだけ「色違い」を付ける
function colorText(o: Offer, appleColor: string, showApple = false): string {
  if (!o.color) return "";
  const differs = appleColor && !o.color.split("／").includes(appleColor);
  if (!differs) return escapeHtml(o.color);
  const apple = showApple ? `（公式は${escapeHtml(appleColor)}）` : "";
  return `${escapeHtml(o.color)} <span class="tag tag-diff">色違い</span>${apple}`;
}

// affiliateUrl があればそちらへ（ASP経由なので rel="sponsored"）
function offerLink(o: Offer): { href: string; sponsored: boolean } {
  const aff = safeUrl(o.affiliateUrl ?? "");
  return aff ? { href: aff, sponsored: true } : { href: safeUrl(o.url), sponsored: false };
}

const relOf = (sponsored: boolean) => (sponsored ? "sponsored noopener" : "noopener");

function shopLink(o: Offer): string {
  const { href, sponsored } = offerLink(o);
  return href
    ? `<a href="${escapeHtml(href)}" target="_blank" rel="${relOf(sponsored)}">${escapeHtml(o.shop)}</a>`
    : escapeHtml(o.shop);
}

const shortShop = (o: Offer) => o.shop.replace(/（[^）]*）$/, "");

const safeTag = () => `<span class="tag tag-safe">安心条件クリア</span>`;
const issueTags = (issues: string[]) => issues.map((i) => `<span class="tag tag-issue">${escapeHtml(i)}</span>`).join(" ");

function fact(label: string, value: string): string {
  return value ? `<div><dt>${label}</dt><dd>${value}</dd></div>` : "";
}

function offerDetails(o: Offer, appleColor: string): string {
  return [
    escapeHtml(o.condition),
    o.color ? `色: ${colorText(o, appleColor)}` : "",
    o.battery ? `バッテリー ${escapeHtml(o.battery)}` : "",
    o.warranty ? `保証 ${escapeHtml(o.warranty)}` : "",
    o.note ? escapeHtml(o.note) : "",
    `確認日 ${formatDate(o.checkedAt)}`,
  ]
    .filter(Boolean)
    .join(" ・ ");
}

function gapText(o: Offer, base: Offer, baseLabel: string): string {
  const gap = o.totalJpy - base.totalJpy;
  return gap >= 0 ? `${baseLabel}+${yen(gap)}円` : `${baseLabel}より${yen(-gap)}円安い`;
}

function renderOtherOffer(item: IndexedOffer, base: Offer, baseLabel: string, appleColor: string): string {
  const o = item.offer;
  return `
      <li class="offer">
        <div class="offer-head">
          <span class="offer-shop">${typeTag(o.type)} ${shopLink(o)}</span>
          <span class="offer-price">${yen(o.totalJpy)}<small>円</small><span class="offer-gap">${gapText(o, base, baseLabel)}</span></span>
        </div>
        <p class="offer-badges">${item.isSafe ? safeTag() : issueTags(item.issues)}</p>
        <p class="offer-details">${offerDetails(o, appleColor)}</p>
      </li>`;
}

// 安心条件クリア最安より安い条件未達品を、隠さず別枠で見せる
function renderRefOffer(ref: IndexedOffer, hero: Offer, appleColor: string): string {
  const o = ref.offer;
  return `
    <section class="ref-offer" aria-label="参考最安（短期保証・条件未達）">
      <p class="ref-head">参考最安（短期保証・条件未達）</p>
      <div class="offer-head">
        <span class="offer-shop">${typeTag(o.type)} ${shopLink(o)}</span>
        <span class="offer-price">${yen(o.totalJpy)}<small>円</small><span class="offer-gap">${gapText(o, hero, "安心条件クリア最安")}</span></span>
      </div>
      <p class="offer-badges">${issueTags(ref.issues)}</p>
      <p class="offer-details">${offerDetails(o, appleColor)}</p>
    </section>`;
}

function renderDeal(item: IndexedDeal): string {
  const { deal: d, offers, hero, cheapestUnsafe, main, saving: diff } = item;
  const mainOffer = main.offer;
  const showRefBox = Boolean(hero && cheapestUnsafe && cheapestUnsafe.offer.totalJpy < hero.offer.totalJpy);
  const others = offers.filter((o) => o !== main && !(showRefBox && o === cheapestUnsafe));
  const baseLabel = hero ? "安心条件クリア最安" : "参考最安";

  const pct = d.applePriceJpy > 0 ? Math.round((diff / d.applePriceJpy) * 100) : 0;
  const ratio = d.applePriceJpy > 0 ? Math.min(100, (mainOffer.totalJpy / d.applePriceJpy) * 100) : 100;

  const appleUrl = safeUrl(d.appleUrl);
  const mainLink = offerLink(mainOffer);
  const renewedUrl = amazonProductUrl(d.amazonRenewedUrl ?? "");
  const buttons = [
    // 「（Yahoo!ショッピング）」など販売場所の補足はボタンでは省く
    mainLink.href
      ? linkButton(mainLink.href, hero ? `${shortShop(mainOffer)}で見る` : `${shortShop(mainOffer)}で見る（参考）`, hero ? "primary" : "ref", mainLink.sponsored)
      : "",
    appleUrl ? linkButton(appleUrl, "Apple公式で見る", "ghost") : "",
    linkButton(amazonSearchUrl(d.title), "Amazonで探す", "amazon", Boolean(associateTag)),
  ].join("");

  const sticker = !hero
    ? `<div class="sticker sticker-none">安心条件クリアなし</div>`
    : diff > 0
      ? `<div class="sticker" aria-label="安心条件クリア最安との差額 ${yen(diff)}円、${pct}%安い">
         <span class="sticker-label">差額（安心条件クリア）</span>
         <span class="sticker-amount">${yen(diff)}<small>円</small></span>
         <span class="sticker-pct">${pct}%安い</span>
       </div>`
      : `<div class="sticker sticker-none">公式の方が安い</div>`;

  const shipping = mainOffer.totalJpy - mainOffer.priceJpy;

  return `
  <article class="card">
    ${sticker}
    <h2 class="card-title">${escapeHtml(d.title)}</h2>
    ${d.caution ? `<p class="card-caution"><strong>注意点</strong>${escapeHtml(d.caution)}</p>` : ""}
    ${
      hero
        ? ""
        : `<p class="no-safe">保証90日以上＋バッテリー基準明記を満たす店は、確認日時点で見つかりませんでした。下は条件未達の参考最安です（差額${diff > 0 ? `${yen(diff)}円・${pct}%安い` : "なし"}）。</p>`
    }

    <dl class="prices">
      <div class="price-row">
        <dt>Apple整備済${d.appleCheckedAt ? `<span class="sub">${formatDate(d.appleCheckedAt)}確認</span>` : ""}</dt>
        <dd>
          <span class="amount">${yen(d.applePriceJpy)}<small>円</small></span>
          <span class="bar" aria-hidden="true"><span style="width:100%"></span></span>
        </dd>
      </div>
      <div class="price-row ${hero ? "price-row-retailer" : "price-row-ref"}">
        <dt>${escapeHtml(mainOffer.shop)}<span class="sub">${hero ? "安心条件クリア最安・送料込み" : "参考最安・条件未達・送料込み"}</span></dt>
        <dd>
          <span class="amount">${yen(mainOffer.totalJpy)}<small>円</small></span>
          <span class="bar" aria-hidden="true"><span style="width:${ratio.toFixed(1)}%"></span></span>
        </dd>
      </div>
    </dl>

    <dl class="facts">
      ${fact("安心条件", hero ? `${safeTag()} 保証90日以上・バッテリー基準明記` : issueTags(main.issues))}
      ${fact("状態", `${typeTag(mainOffer.type)} <span class="condition">${escapeHtml(mainOffer.condition)}</span>`)}
      ${fact("色", colorText(mainOffer, d.appleColor, true))}
      ${fact("バッテリー", mainOffer.battery ? escapeHtml(mainOffer.battery) : "記載なし")}
      ${fact("保証", escapeHtml(mainOffer.warranty))}
      ${fact("送料", shipping > 0 ? `${yen(shipping)}円（総額に含む）` : "無料")}
      ${fact("備考", escapeHtml(mainOffer.note))}
      ${fact("確認日", `<time datetime="${escapeHtml(mainOffer.checkedAt)}">${formatDate(mainOffer.checkedAt)}</time>`)}
    </dl>

    <div class="actions">${buttons}</div>

    ${showRefBox && hero && cheapestUnsafe ? renderRefOffer(cheapestUnsafe, hero.offer, d.appleColor) : ""}

    ${
      others.length
        ? `<details class="others">
      <summary>ほかの店も見る（${others.length}件）</summary>
      <ul class="offer-list">${others.map((o) => renderOtherOffer(o, mainOffer, baseLabel, d.appleColor)).join("")}
      </ul>
    </details>`
        : ""
    }

    <aside class="renewed" aria-label="Amazon整備済み品">
      <p class="renewed-head">Amazon整備済み品（別枠・価格比較の対象外）</p>
      <ul class="renewed-points">
        <li>Amazonが認定した<strong>出品者が検査・整備</strong>した商品です。Appleによる整備ではありません。</li>
        <li>保証は<strong>Amazon整備済み品保証（最低180日）</strong>。Apple公式の認定整備済製品（Apple保証1年）とは別物です。</li>
        <li>価格・状態・バッテリーは出品ごとに違うため、このページでは価格を比較していません。Amazonの商品ページで確認してください。</li>
      </ul>${d.amazonNote ? `\n      <p class="renewed-note">${escapeHtml(d.amazonNote)}。</p>` : ""}
      ${
        renewedUrl
          ? linkButton(renewedUrl, "Amazon整備済み品を見る", "renewed", Boolean(associateTag))
          : linkButton(amazonSearchUrl(`${d.title} 整備済み品`), "Amazon整備済み品で探す", "renewed", Boolean(associateTag))
      }
    </aside>
  </article>`;
}

// affiliateUrl を実際に使っている提供元だけを「広告について」の一覧に足す（未提携の事業者は書かない）
function appendAdNetworks(deals: IndexedDeal[]): void {
  const list = document.getElementById("ad-networks");
  if (!list) return;
  const names = new Set<string>();
  for (const item of deals)
    for (const { offer: o } of item.offers) {
      const n = (o.affiliateNetwork ?? "").trim();
      if (n && safeUrl(o.affiliateUrl ?? "")) names.add(n);
    }
  for (const n of names) {
    if (list.textContent?.includes(n)) continue;
    const li = document.createElement("li");
    li.textContent = n;
    list.append(li);
  }
}

// Amazonの必須文言はタグ設定時のみ。HTMLでは常時表示にしてあり、タグが空のときだけ隠す
function applyAssociateStatement(): void {
  if (associateTag) return;
  document.querySelectorAll<HTMLElement>("[data-associate-statement], [data-network='Amazonアソシエイト']").forEach((el) => (el.hidden = true));
}

// 上部の「広告について」リンクで、下部の詳細を開いた状態にする
function bindAdDisclosureLink(): void {
  const open = () => {
    const details = document.querySelector<HTMLDetailsElement>("#ad-disclosure details");
    if (details) details.open = true;
  };
  document.getElementById("ad-disclosure-link")?.addEventListener("click", open);
  if (location.hash === "#ad-disclosure") open();
}

// ---- 検索・絞り込み・並び替え ----

function readState(): ViewState {
  const p = new URLSearchParams(location.search);
  const cat = p.get("cat") ?? "all";
  const sort = p.get("sort") ?? "saving";
  return {
    q: p.get("q") ?? "",
    cat: CATEGORIES.some(([k]) => k === cat) ? (cat as ViewState["cat"]) : "all",
    sort: SORTS.some(([k]) => k === sort) ? (sort as SortKey) : "saving",
    safeOnly: p.get("safe") === "1",
  };
}

// 絞り込み状態を URL に残す（SNS から特定条件で共有できるように）
function writeState(st: ViewState): void {
  const p = new URLSearchParams();
  if (st.q) p.set("q", st.q);
  if (st.cat !== "all") p.set("cat", st.cat);
  if (st.sort !== "saving") p.set("sort", st.sort);
  if (st.safeOnly) p.set("safe", "1");
  const qs = p.toString();
  history.replaceState(null, "", `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`);
}

function renderControls(listed: IndexedDeal[], st: ViewState): string {
  const count = (k: Category | "all") => (k === "all" ? listed.length : listed.filter((item) => item.deal.category === k).length);
  const cats = CATEGORIES.map(([k, label]) => {
    const n = count(k);
    return `<label class="cat-chip${n === 0 ? " is-empty" : ""}">
          <input type="radio" name="cat" value="${k}"${st.cat === k ? " checked" : ""}${n === 0 && st.cat !== k ? " disabled" : ""} />
          <span>${label}<small>${n}</small></span>
        </label>`;
  }).join("");
  const sorts = SORTS.map(([k, label]) => `<option value="${k}"${st.sort === k ? " selected" : ""}>${label}</option>`).join("");
  return `
    <form class="finder" role="search" aria-label="商品を探す">
      <label class="finder-search">
        <span class="visually-hidden">キーワード</span>
        <input type="search" name="q" value="${escapeHtml(st.q)}" placeholder="例: M2 256GB / iPhone 1TB" autocomplete="off" enterkeyhint="search" />
      </label>
      <fieldset class="finder-cats">
        <legend class="visually-hidden">カテゴリ</legend>
        ${cats}
      </fieldset>
      <div class="finder-row">
        <label class="finder-sort">並び替え
          <select name="sort">${sorts}</select>
        </label>
        <label class="finder-safe">
          <input type="checkbox" name="safe"${st.safeOnly ? " checked" : ""} /> 安心条件クリアのみ
        </label>
      </div>
      <p class="finder-count" aria-live="polite"></p>
    </form>`;
}

function renderResults(listed: IndexedDeal[], st: ViewState): void {
  const results = filterAndSortDeals(listed, st);
  const countEl = document.querySelector(".finder-count");
  if (countEl) countEl.textContent = `${results.length}件を表示（掲載中 ${listed.length}件）`;
  const list = document.getElementById("deal-list")!;
  list.innerHTML = results.length
    ? results.map(renderDeal).join("")
    : `<div class="empty">
        <p class="empty-head">条件に合う商品はありません。</p>
        <p>このページには、掲載基準（Apple公式整備済より送料込みで15%以上または2万円以上安い）を満たし、同じモデル・容量で確認できた商品だけを載せています。お探しの機種は、まだ基準を満たす商品が見つかっていない可能性があります。</p>
        <button type="button" class="btn btn-ghost" data-reset>条件をクリア</button>
      </div>`;
}

function mountFinder(root: HTMLElement, listed: IndexedDeal[]): void {
  let st = readState();
  root.innerHTML = `${renderControls(listed, st)}<div id="deal-list" class="deal-list"></div>`;
  const form = root.querySelector<HTMLFormElement>(".finder")!;
  const update = () => {
    const fd = new FormData(form);
    st = {
      q: String(fd.get("q") ?? "").trim(),
      cat: (fd.get("cat") as ViewState["cat"]) ?? "all",
      sort: (fd.get("sort") as SortKey) ?? "saving",
      safeOnly: fd.get("safe") === "on",
    };
    writeState(st);
    renderResults(listed, st);
  };
  form.addEventListener("submit", (e) => e.preventDefault());
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  root.addEventListener("click", (e) => {
    if (!(e.target as HTMLElement).closest("[data-reset]")) return;
    form.reset();
    form.querySelector<HTMLInputElement>('input[name="q"]')!.value = "";
    form.querySelector<HTMLInputElement>('input[name="cat"][value="all"]')!.checked = true;
    form.querySelector<HTMLInputElement>('input[name="safe"]')!.checked = false;
    form.querySelector<HTMLSelectElement>('select[name="sort"]')!.value = "saving";
    update();
  });
  renderResults(listed, st);
}

async function main() {
  applyAssociateStatement();
  bindAdDisclosureLink();

  const root = document.getElementById("deals")!;
  try {
    const res = await fetch("/data/deals.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as DealsFile;
    // オファーがあり、掲載基準を満たすものだけを掲載（データに入れただけでは基準外は出さない）
    const listed = buildIndexedDeals(data.deals);
    appendAdNetworks(listed);
    document.querySelectorAll("[data-listed-count]").forEach((el) => (el.textContent = String(listed.length)));
    if (!listed.length) {
      root.innerHTML = `<p class="status">現在、掲載基準を満たす商品はありません。</p>`;
      return;
    }
    mountFinder(root, listed);
  } catch (e) {
    console.error(e);
    root.innerHTML = `<p class="status status-error">価格データを読み込めませんでした。ページを再読み込みしてください。</p>`;
  }
}

main();
