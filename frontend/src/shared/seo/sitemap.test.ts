import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NEXT_PUBLIC_SITE_URL = "https://example.test";

test("sitemap lists public, subject and lesson pages, and survives a dead API", async () => {
  const { default: sitemap } = await import("../../app/sitemap");
  const { seoFor } = await import("../../../seo.config");
  const urls = async () => (await sitemap()).map((e) => e.url);

  globalThis.fetch = async (input, init) => {
    // như backend: danh sách bài học trả 401 khi thiếu mã khách
    if (String(input).endsWith("/lessons/subjects")) {
      if (!new Headers(init?.headers).get("X-Guest-Id")) return new Response(null, { status: 401 });
      return Response.json({ data: { subjects: [{ code: "OSG202" }, { code: "NOPE999" }] } });
    }
    return Response.json({ data: [{ code: "OSG202" }, { code: "NEW101" }] });
  };
  const up = await urls();
  for (const p of ["/", "/register/", "/login/", "/learn/", "/mon/osg202/", "/mon/new101/", "/learn/osg202/"]) assert.ok(up.includes(`https://example.test${p}`), p);
  assert.ok(!up.includes("https://example.test/learn/nope999/"));
  assert.ok(!up.includes("https://example.test/mon/pro192/"));

  globalThis.fetch = async () => Promise.reject(new Error("down"));
  const down = await urls();
  assert.ok(down.includes("https://example.test/mon/pro192/"));
  assert.ok(!down.includes("https://example.test/learn/osg202/"));

  assert.equal(seoFor("/learn/osg202/").title, "Bí Kíp FE OSG202: Operating System");
  assert.equal(seoFor("/learn/osg202").index, true);
  assert.ok(!seoFor("/learn/lessons/abc").index);
  assert.ok(!seoFor("/learn/nope999").index);
});
