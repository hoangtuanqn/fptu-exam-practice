import assert from "node:assert/strict";
import { test } from "node:test";
import { entryFields, pageHref, stripSlash } from "./navState";

const login = { to: "/login", state: { from: "/pro" } };

test("the write for the target url takes the pending state", () => {
  assert.deepEqual(entryFields("pushState", { __fpIdx: 1 }, "/login", login), { used: true, __fpIdx: 2, __fpState: { from: "/pro" } });
});
test("a new entry without pending state has none", () => {
  assert.equal(entryFields("pushState", { __fpState: "old" }, "/login", null).__fpState, undefined);
});
test("rewriting the current entry keeps its state and does not consume another target", () => {
  assert.deepEqual(entryFields("replaceState", { __fpIdx: 3, __fpState: "mine" }, "/pro", login), { used: false, __fpIdx: 3, __fpState: "mine" });
});
test("navigating to a url without state clears it", () => {
  assert.equal(entryFields("replaceState", { __fpState: "old" }, "/pro", { to: "/pro", state: undefined }).__fpState, undefined);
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
