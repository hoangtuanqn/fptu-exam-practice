import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";

test("pageMetadata", async () => {
  const { pageMetadata } = await import("./metadata");
  const home = pageMetadata("/");
  assert.equal(home.alternates?.canonical, "https://example.test/");
  assert.deepEqual(home.robots, { index: true, follow: true });

  const priv = pageMetadata("/account/exams/");
  assert.equal(priv.alternates?.canonical, "https://example.test/account/exams/");
  assert.equal(priv.title, "Kho đề | FEPass");
  assert.deepEqual(priv.robots, { index: false, follow: false });

  assert.equal(pageMetadata("/404").alternates?.canonical, null);
});
