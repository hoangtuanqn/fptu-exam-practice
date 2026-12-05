import assert from "node:assert/strict";
import { test } from "node:test";
import type { CatalogPage } from "./catalog.api";
import { loadExamPage } from "./publicPage";

test("loadExamPage only asks for pages that exist", async () => {
  const asked: number[] = [];
  const get = async (page: number) => (asked.push(page), { meta: { page, totalPages: 2 } }) as CatalogPage;
  assert.equal((await loadExamPage({}, get))?.page, 1);
  assert.equal((await loadExamPage({ page: "2" }, get))?.exams.meta.page, 2);
  assert.equal((await loadExamPage({ page: "9", kind: "PE" }, get))?.page, 1);
  asked.length = 0;
  for (const page of ["0", "3", "-1", "abc", "1.5", "02", "", "9".repeat(400), ["2", "2"]]) assert.equal(await loadExamPage({ page }, get), null);
  assert.deepEqual(asked, Array(9).fill(1));
});
