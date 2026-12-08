import assert from "node:assert/strict";
import { test } from "node:test";
import { examTitleOf, isSkippedExam } from "../scripts/lib/exam-folder-name";

test("folder names become the standard exam title", () => {
  const cases: [string, string][] = [
    ["AIG202c - FA25 - FE", "AIG202c - FA25 - FE"],
    ["CEA201 - FA22 - FE - 01", "CEA201 - FA22 - 01 - FE"],
    ["JPD113 - SP24 - LFE2", "JPD113 - SP24 - L - 2 - FE"],
    ["JPD113 - SP25 - FEC1", "JPD113 - SP25 - C1 - FE"],
    ["ENT203 - SP25 - H1 - GVFE", "ENT203 - SP25 - H1 - GV - FE"],
    ["SWR302 - 2ndFE - SUM23", "SWR302 - SU23 - RE"],
    ["SWT301 - FE - SUM23", "SWT301 - SU23 - FE"],
    ["HOD401 - RE - SU23362111", "HOD401 - SU23 - 362111 - RE"],
    ["WED201C - SU23 - TE2 _ Ch", "WED201C - SU23 - Ch - TE2"],
    ["CSD201 - SP25 - B5 - 1", "CSD201 - SP25 - B5 - 1 - FE"],
    ["TTM202 - 23SU01 - SA87162", "TTM202 - SU23 - 01 - SA87162 - FE"],
    ["KOR321 - ELSP24", "KOR321 - SP24 - L - FE"],
  ];
  for (const [folder, title] of cases) assert.equal(examTitleOf(folder)?.title, title);
  assert.equal(examTitleOf("ACC101 - notes"), null);
  assert.equal(examTitleOf("JPD113 - FA23 - ME1 - 2"), null);
});

test("quiz and PE folders are skipped", () => {
  assert.ok(isSkippedExam("ACC101 - SP25 - B3 - Quiz2"));
  assert.ok(isSkippedExam("PRN222 - SU25 - PE"));
  assert.ok(!isSkippedExam("PRP201c - SU24 - TE1"));
});
