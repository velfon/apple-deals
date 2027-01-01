// 公開前の検査: 日本時間 10:00〜11:30 の公開停止時間帯でないこと、および手元の実装が GitHub の main と同じかを検査する。
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

// deals.json は公開のたびに公開中のデータを取り込むので、main と違ってよい
const ALLOWED = new Set(["public/data/deals.json"]);
const BASE = "refs/remotes/origin/main";
const BLACKOUT_START_MINUTES = 10 * 60; // 10:00 JST
const BLACKOUT_END_MINUTES = 11 * 60 + 30; // 11:30 JST (inclusive)

const jstFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Tokyo",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function getJstTime(date = new Date()) {
  const parts = jstFormatter.formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value);
  const minute = Number(parts.find((p) => p.type === "minute")?.value);
  return {
    hour,
    minute,
    formatted: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
  };
}

export function isInBlackoutWindow(date = new Date()) {
  const { hour, minute } = getJstTime(date);
  const totalMinutes = hour * 60 + minute;
  return totalMinutes >= BLACKOUT_START_MINUTES && totalMinutes <= BLACKOUT_END_MINUTES;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const stop = (message) => {
  console.error(`公開を止めました。${message}`);
  process.exit(1);
};

function main() {
  const now = new Date();
  const jst = getJstTime(now);
  if (isInBlackoutWindow(now)) {
    stop(
      `日本時間 ${jst.formatted}（10:00〜11:30）は Muse の日次更新と重なるため公開できません。11:30 以降に GitHub Actions の workflow_dispatch（または npm run deploy）で再実行してください。`,
    );
  }

  try {
    git("fetch", "--quiet", "origin", `+refs/heads/main:${BASE}`);
  } catch (e) {
    stop(`GitHub の main を確認できません。\n${e.stderr ?? e.message}`);
  }

  const list = (out) => out.split("\0").filter(Boolean);
  const changed = [
    ...list(git("diff", "--name-only", "--no-renames", "-z", BASE)),
    ...list(git("ls-files", "--others", "--exclude-standard", "-z", "--full-name", ":/")),
  ].filter((file) => !ALLOWED.has(file));
  if (changed.length) {
    stop(`手元の実装が GitHub の main と違います。最新の main を取り込み、変更はプルリクエストでマージしてから公開してください。\n- ${changed.join("\n- ")}`);
  }

  console.log(`公開前の検査: 問題なし（日本時間 ${jst.formatted}）`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
