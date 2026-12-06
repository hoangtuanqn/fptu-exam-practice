import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";

test("pageMetadata", async () => {
  const { pageMetadata } = await import("./metadata");
  const home = pageMetadata("/");
  assert.equal(home.alternates?.canonical, "https://example.test/");
  assert.deepEqual(home.robots, { index: true, follow: true });
  assert.equal((home.openGraph as { siteName?: string }).siteName, "FEPass");

  const priv = pageMetadata("/account/exams/");
  assert.equal(priv.alternates?.canonical, "https://example.test/account/exams/");
  assert.equal(priv.title, "Kho đề | FEPass");
  assert.deepEqual(priv.robots, { index: false, follow: false });

  const second = pageMetadata("/mon/pro192", undefined, 2);
  assert.equal(second.alternates?.canonical, "https://example.test/mon/pro192/?page=2");
  assert.match(String(second.title), /\(trang 2\) \| FEPass$/);

  assert.equal(pageMetadata("/404").alternates?.canonical, null);
});
