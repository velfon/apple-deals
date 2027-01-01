// 公開後の検査: 本番 HTML が dist/index.html の新しいハッシュ付き CSS/JS を返し、各アセットが HTTP 200 を返すことを確認する。
// 使い方: node scripts/verify-deploy.mjs [公開先URL]
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const DEFAULT_BASE_URL = "https://apple-deals.lovenf.org/";
const DEFAULT_DIST_HTML = "dist/index.html";
const DEFAULT_MAX_ATTEMPTS = 12;
const DEFAULT_RETRY_DELAY_MS = 10_000;
const DEFAULT_TIMEOUT_MS = 15_000;

export function extractHashedAssets(html) {
  const assets = new Set();
  const pattern = /(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css))["']/gi;
  for (const match of html.matchAll(pattern)) {
    assets.add(match[1]);
  }
  return [...assets];
}

export async function verifyDeploy({
  baseUrl = DEFAULT_BASE_URL,
  distHtmlPath = DEFAULT_DIST_HTML,
  maxAttempts = DEFAULT_MAX_ATTEMPTS,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  fetchImpl = fetch,
  log = console.log,
} = {}) {
  let distHtml;
  try {
    distHtml = readFileSync(distHtmlPath, "utf8");
  } catch (e) {
    throw new Error(`${distHtmlPath} を読めません（先に npm run build を実行してください）: ${e.message}`);
  }

  const expectedAssets = extractHashedAssets(distHtml);
  const hasJs = expectedAssets.some((path) => path.endsWith(".js"));
  const hasCss = expectedAssets.some((path) => path.endsWith(".css"));
  if (!hasJs || !hasCss) {
    throw new Error(
      `${distHtmlPath} から CSS / JS のハッシュ付きアセットを抽出できませんでした: ${expectedAssets.join(", ") || "(なし)"}`,
    );
  }

  const targetUrl = new URL(baseUrl);
  let lastError = "検証が完了しませんでした";

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const htmlRes = await fetchImpl(targetUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (htmlRes.status !== 200) {
        throw new Error(`本番 HTML (${targetUrl.href}) が HTTP ${htmlRes.status} を返しました`);
      }

      const liveHtml = await htmlRes.text();
      const liveAssets = extractHashedAssets(liveHtml);
      const missingAssets = expectedAssets.filter((asset) => !liveAssets.includes(asset));
      if (missingAssets.length > 0) {
        throw new Error(
          `本番 HTML が最新のアセットを参照していません（未反映: ${missingAssets.join(", ")} / 本番: ${liveAssets.join(", ") || "(なし)"}）`,
        );
      }

      for (const assetPath of expectedAssets) {
        const assetUrl = new URL(assetPath, targetUrl);
        const assetRes = await fetchImpl(assetUrl, {
          cache: "no-store",
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (assetRes.status !== 200) {
          throw new Error(`アセット ${assetUrl.href} が HTTP ${assetRes.status} を返しました`);
        }
      }

      log(`公開後の検査: 問題なし（${targetUrl.href} / ${expectedAssets.join(", ")}）`);
      return { ok: true, attempts: attempt, assets: expectedAssets };
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      if (attempt < maxAttempts) {
        log(`公開後の検査 (${attempt}/${maxAttempts}): ${lastError} — ${Math.round(retryDelayMs / 1000)}秒後に再確認します`);
        if (retryDelayMs > 0) await delay(retryDelayMs);
      }
    }
  }

  throw new Error(`公開後の検査に失敗しました（${maxAttempts}回試行）: ${lastError}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = process.argv[2] ?? DEFAULT_BASE_URL;
  try {
    await verifyDeploy({ baseUrl });
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
