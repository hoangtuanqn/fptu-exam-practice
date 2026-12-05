import assert from "node:assert/strict";
import { test } from "node:test";
import { pageHref, putState, readState, stripSlash } from "./navState";

const store = new Map<string, string>();
Object.defineProperty(globalThis, "sessionStorage", {
  configurable: true,
  value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
});

test("state is returned for the same path", () => {
  putState("/login", { from: "/pro" });
  assert.deepEqual(readState("/login"), { from: "/pro" });
  assert.deepEqual(readState("/login/"), { from: "/pro" });
});
test("state is not returned for another path", () => assert.equal(readState("/register"), null));
test("navigating without state clears it", () => {
  putState("/login", undefined);
  assert.equal(readState("/login"), null);
});

test("page hrefs get a trailing slash, query and hash kept", () => {
  assert.equal(pageHref("/pro"), "/pro/");
  assert.equal(pageHref("/pro?buy=sprint#x"), "/pro/?buy=sprint#x");
  assert.equal(pageHref("/account/deposit?back=/a.b"), "/account/deposit/?back=/a.b");
});
test("other hrefs are left alone", () => {
  for (const to of ["/", "/pro/", "/?a=1", "?q=1", "#a", "/api", "/api/x?y=1", "/robots.txt", "https://a.vn/b", "//a.vn/b", "mailto:a@b.vn"]) assert.equal(pageHref(to), to);
});
test("pathname loses the trailing slash except at root", () => {
  assert.equal(stripSlash("/pro/"), "/pro");
  assert.equal(stripSlash("/"), "/");
});
