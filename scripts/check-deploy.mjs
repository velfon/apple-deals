// 手元の実装が GitHub の main と同じかを検査する。違えば公開を止める。
import { execFileSync } from "node:child_process";

// deals.json は公開のたびに公開中のデータを取り込むので、main と違ってよい
const ALLOWED = new Set(["public/data/deals.json"]);
const BASE = "refs/remotes/origin/main";

const git = (...args) =>
  execFileSync("git", args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
const stop = (message) => {
  console.error(`公開を止めました。${message}`);
  process.exit(1);
};

try {
  git("fetch", "--quiet", "origin", `+refs/heads/main:${BASE}`);
} catch (e) {
  stop(`GitHub の main を確認できません。\n${e.stderr ?? e.message}`);
}

const list = (out) => out.split("\0").filter(Boolean);
const changed = [
  ...list(git("diff", "--name-only", "--no-renames", "-z", BASE)),
  ...list(
    git(
      "ls-files",
      "--others",
      "--exclude-standard",
      "-z",
      "--full-name",
      ":/",
    ),
  ),
].filter((file) => !ALLOWED.has(file));
if (changed.length) {
  stop(
    `手元の実装が GitHub の main と違います。最新の main を取り込み、変更はプルリクエストでマージしてから公開してください。\n- ${changed.join("\n- ")}`,
  );
}

console.log("公開前の検査: 問題なし");
