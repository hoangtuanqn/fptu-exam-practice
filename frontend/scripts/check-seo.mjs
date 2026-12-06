// Fails the build when a page route has no title entry in seo.config.ts (the tab would show "Khong tim thay trang").
// Run by `npm run build`; also runnable by hand: node scripts/check-seo.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const seo = fs.readFileSync(path.join(root, "seo.config.ts"), "utf8");

// ---- Paths the app serves: one per src/app/**/page.tsx; (groups) and @slots are not part of the URL, [param] becomes :param
const routes = new Set(
  fs
    .readdirSync(path.join(root, "src", "app"), { recursive: true })
    .map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => /(^|\/)page\.tsx$/.test(f))
    .map((f) => "/" + f.split("/").slice(0, -1).filter((s) => !/^(\(.*\)$|@)/.test(s)).map((s) => s.replace(/^\[+(?:\.\.\.)?(.*?)\]+$/, ":$1")).join("/")),
);
if (routes.size < 2) throw new Error("check-seo: found no pages under src/app");

// Pages that are not meant to have their own title
const skip = (p) => p === "/dev/m3" || p.startsWith("/mon/"); // /mon/<code> titles come from seo.subjects.json

// ---- What seo.config.ts knows
const keys = new Set([...seo.matchAll(/^\s*"(\/[^"]*)":/gm)].map((m) => m[1]));
const patterns = [...seo.matchAll(/test:\s*(\/.*\/)\s*,\s*seo:/g)].map((m) => new Function(`return ${m[1]}`)());
if (patterns.length === 0) throw new Error("check-seo: could not read PATTERN_PAGES from seo.config.ts");

const missing = [...routes]
  .filter((p) => !skip(p))
  .filter((p) => (p.includes(":") ? !patterns.some((re) => re.test(p.replace(/:[^/]+/g, "x"))) : !keys.has(p)))
  .sort();

if (missing.length) {
  console.error("\x1b[31mseo.config.ts has no title for these routes (the tab would read \"Khong tim thay trang\"):\x1b[0m");
  for (const p of missing) console.error("  " + p);
  console.error("Add an entry to PRIVATE_PAGES / PUBLIC_PAGES / PATTERN_PAGES in frontend/seo.config.ts.");
  process.exit(1);
}
console.log(`\x1b[36m==> SEO titles: ${routes.size} routes checked, all have a title\x1b[0m`);
