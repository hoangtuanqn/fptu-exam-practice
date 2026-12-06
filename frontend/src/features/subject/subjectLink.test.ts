import assert from "node:assert/strict";
import { test } from "node:test";
import type { KeyboardEvent } from "react";
import { subjectLink } from "./subjectLink";

test("subject link is activated by Space like the button it replaced", () => {
  let picked = 0;
  let prevented = 0;
  const el = {};
  const key = (k: string, target: object = el) => ({ key: k, target, currentTarget: el, preventDefault: () => prevented++ }) as unknown as KeyboardEvent;
  const { onKeyDown } = subjectLink("PRF192", () => picked++);
  onKeyDown(key(" "));
  assert.deepEqual([picked, prevented], [1, 1]);
  onKeyDown(key("a"));
  onKeyDown(key(" ", {})); // Space trong phần tử con khác (ví dụ ô nhập) không chọn môn
  assert.equal(picked, 1);
});
