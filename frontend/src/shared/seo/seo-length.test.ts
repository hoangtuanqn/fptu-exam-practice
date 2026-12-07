import assert from "node:assert/strict";
import { test } from "node:test";
import { fit, fullTitle, learnSeo, PUBLIC_PAGES, subjectPath, subjectSeo, SUBJECTS } from "../../../seo.config";

test("fit cuts at a word boundary and adds an ellipsis", () => {
  assert.equal(fit("Short name", 20), "Short name");
  const cut = fit("Principles of Marketing and Management", 24);
  assert.ok(cut.length <= 24, cut);
  assert.ok(cut.endsWith("…") && !cut.endsWith(" …"), cut);
});

test("public page titles and descriptions fit Google's limits", () => {
  for (const [path, seo] of Object.entries(PUBLIC_PAGES)) {
    assert.ok(fullTitle(path, seo).length <= 60, `${path} title ${fullTitle(path, seo).length}`);
    assert.ok(seo.description.length >= 110 && seo.description.length <= 160, `${path} description ${seo.description.length}`);
  }
});

test("every subject page title and description fit, and name the subject code", () => {
  for (const s of SUBJECTS) {
    const sub = subjectSeo(s);
    assert.ok(fullTitle(subjectPath(s.code), sub).length <= 60, `${s.code} title`);
    assert.ok(sub.description.length <= 160 && sub.description.length >= 110, `${s.code} description ${sub.description.length}`);
    assert.ok(sub.title.includes(s.code) && sub.description.includes(s.code));
    const learn = learnSeo(s);
    assert.ok(fullTitle("/learn/x", learn).length <= 60, `${s.code} learn title`);
    assert.ok(learn.description.length <= 160 && learn.description.length >= 110, `${s.code} learn description`);
  }
});

test("no retired partner name in any page copy", () => {
  const all = JSON.stringify([PUBLIC_PAGES, SUBJECTS.map(subjectSeo)]);
  assert.doesNotMatch(all, /fuoverflow/i);
});

test("fit does not end on a connecting word", () => {
  assert.equal(fit("Những vấn đề cơ bản về ngữ âm và từ vựng", 36), "Những vấn đề cơ bản về ngữ âm…");
  assert.ok(!/(\s&|\svà|\sand)…$/.test(fit("Japanese business language & culture", 31)));
});

// Tên các trang khác được ghép từ mảnh để chính file này cũng không chứa chúng
const OTHER_SITES = [["fbox", "edu"], ["4ex", "am"], ["4us", "er"], ["fu", "flex"], ["fu", "rush"], ["mentor", "quiz"], ["ft", "es.vn"]].map((p) => p.join(""));

test("page copy has no other site's name and carries the phrases students search", () => {
  const all = JSON.stringify([PUBLIC_PAGES, SUBJECTS.map(subjectSeo), SUBJECTS.map(learnSeo)]).toLowerCase();
  for (const name of OTHER_SITES) assert.ok(!all.includes(name), name);
  assert.match(PUBLIC_PAGES["/"]!.title, /đề thi FE FPTU có đáp án/i);
  assert.match(PUBLIC_PAGES["/kho-de"]!.title, /Ngân hàng đề/);
  const sub = subjectSeo({ code: "PRJ301", name: "Java Web" });
  assert.match(sub.title, /Đề thi FE PRJ301 có đáp án/);
  assert.match(sub.description, /Luyện đề PRJ301 online/);
});
