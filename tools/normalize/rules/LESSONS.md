# LESSONS: mistakes already made, so they are not made again (read before every wave)

Written 2026-11-28 after 22 exams. Each line = what went wrong -> what the tools/process do now.

## Reading (Haiku / Sonnet)
- Haiku skipped code when READ_PROMPT said "do not transcribe code" -> 26 code questions per exam went to Sonnet. NOW: READ_PROMPT transcribes code (one stem item per line, 2-space nesting); gate accepts `flags.code` when the stem has >= 3 lines. Cost saved: about one Sonnet agent per code-heavy exam.
- Sonnet is for: real read failures, figures/tables the crop cannot handle, unreadable glyphs. NOT for rejects that only say "odd words": those are real words, approve them in the session with `<thread>_ok.json` (list of Q names) after glancing at the word list.
- Source typos are fixed with `<thread>_fixes.json` ([file, old, new]) and listed in the report (seen so far: Newmann, patten, corection, intructions, thevalue, compliment, atttitude, splitted, LOck, "manipulate dat"). A typo that is a printed distractor (`'/0'` in a C char array) stays.
- "Choose multiple correct answers" / "Choose the correct statement" in the stem, no "(Choose N answer)" line: choose 1, choose_line false, text stays in the stem.
- Red-divider sheets carry a left label "Question: N": tell the reader to ignore it.
- Each reader agent: 4-5 sheets, output `_a/_b/_c.json`; tell it exactly which sheets (an agent named `_a` reads only what it is told). 3 agents per exam of 50 questions.

## Gates (tools/build_from_reads.py)
- camelCase / PascalCase tokens are code identifiers: not "glued", not "odd" (Java exams went from 24 rejects to 11).
- Duplicate option check is case-SENSITIVE (`int a = 25;` vs `Int a = 25;` are two real options).
- Blank source lines inside code are dropped before grouping (they split one block in two).
- C and Java line patterns (`@Override`, `/* */`, `} catch`, `public ...;`, `Type x = ...;`) count as code lines.

## Frames (tools/build_frames.py)
- A frame never grows past 1080 px: when code + options would overflow, the largest code block moves to the right column, then the next one, until it fits (Q11/Q17 of 7131 lost their last options before this).
- Small pictures (Karnaugh maps) are enlarged up to 2x so the text is readable; a picture wider than 500 px keeps scale 1.

## Figures (tools/crop_figures.py)
- Red-divider pages: the vertical red line is erased before cropping, or it ends up inside the picture.
- Vertical layouts (stem, options, picture, question line stacked) have no side gap: the picture is the tallest full-width row band.
- Always open one built figure frame of the exam before saying it is done.

## Speed
- `build_from_reads.py` takes 1-2 minutes per exam: run it in the background and read the log; never chain two builds in one foreground command (120 s timeout).
- Per wave: make sheets for 4 exams, launch 12 Haiku agents in ONE message, build while the last agents finish, approve odd-word rejects in one python call, `qbank add` in the background.
- Math (MAE101, MAD101, MAS291) and Japanese/CJK (JPD113, JPD123, CHN123) subjects wait for their own lanes; do not mix them into normal waves.

## Added 2026-11-28 (second batch of waves)
- `_fixes.json`, `_ok.json`, `_patch.json`: ALWAYS write with `encoding='utf-8'`. A fix with a curly apostrophe written through the Windows default codepage crashed the build (7095).
- An exact repeat inside an exam (build prints `EXACT REPEAT`): write `<thread>_drop.json` with the later Q name; the tool renumbers and writes `_map.json` (6330 Q17/Q50).
- Tell each reader agent exactly its sheets AND to stop there. One agent (7458_a) read all 13 sheets and duplicated the others' work (about 25k tokens wasted).
- Exams with file names like `Q1-2.webp` (5569) break `make_sheets.py` (int parse): handle separately, do not queue.
- Tables printed as plain typed text in the middle of a stem: rebuild with `{"table": {"name": "", "rows": [[header...], [row...]]}}` via `_patch.json` (6952 Q9/Q48). `crop_figures.py` has no picture to crop there.
- Haiku writes `[?]` on a cut-off last line: re-check the sheet only if the missing text matters; otherwise strip the marker with a fix.
- Build + `qbank add` for six exams runs 12-15 minutes: start the next wave's agents first, then build.
- Two options that are really identical in the source (5484 Q49 had "32" twice): the duplicate gate now lets a question through once it is in `_ok.json`; the original error stays in the frame (not ours to fix). Look at the sheet first to be sure it is not a misread.
- 180 exams (about 9,000 images) use file names with a hash suffix (`Q1-333d4f35.webp`) and a few use odd names (`Q1-2.webp`, `MAD101_SP26_FE (1).webp`): the tools now take the number after `Q` (`qnum()`), so `make_sheets`, `build_from_reads` and `qbank` work on them; names not starting with `Q` are math exams (their lane).
- Vietnamese-language subjects (MLN111, MLN122, HCM, VNR...) with clean printed text are read by HAIKU like any other exam (user, 2026-11-30: "dùng haiku cho tiết kiệm"; test on 7553: 59 of 60 identical to Sonnet and Haiku was right on the 60th). The agent prompt must ask for exact diacritics.

## Full exams (user rule, 2026-11-29)
- Every exam keeps its full 50 or 60 questions. A question that cannot be framed (repeat inside the exam, image truncated in the source, fragment) is REPLACED, never dropped: `python -I tools/borrow.py <thread> <slot file name>` takes the most frequent question of the same subject that this exam does not have yet (no figure/table/unreadable), writes it as a patch for the slot, restores the original numbering, and logs `work/borrowed.tsv` (thread, slot, source thread, source number, source DB question id).
- First look for the SAME question in another exam (`question_group_members` in the local DB, or a stem search in qbank.db): if a complete copy exists, use that copy for the slot. For 2937 Q27 the only copy was the same truncated image, so a replacement was borrowed.
- When the borrowed question reaches the database, its answer must come from its source question (`source DB question id`), not from the replaced slot. Replaced slots so far: 2937 #27, 6330 #50, 6962 #44, 7816 #45, 5769 #15 (qbank `reader` column = `borrowed:<thread>#<n>`).
- Exceptions kept at their database size: 1579 and 4403 (51 in the database, 50 questions; the user asked for 50).
- Clarified (user, 2026-11-29): how many questions are really distinct does not matter; every exam must end with its subject's standard size (50 or 60; the most common size of that subject). Short exams are filled with `borrow.py` (extra slots appended after the last question), exams above the size lose the repeated / non-question rows (db_cleanup.md). Order: keep the original order (explanations, attempts and saved questions are keyed by question number); borrowed questions go to the slot they replace or to the end. Reordering (random or easy first) is allowed by the user but would renumber the database, so it is NOT done unless asked again.
- Skill-split English exams (ENM/ENT/ENW, suffix L/R/W) and Japanese/Chinese exams have their own sizes (10-40): not forced to 50/60.

## Sibling rules mirrored (user, 2026-11-29: "read the full rules of tool-convert-paper-fepass, update what is missing, but the rules of this session still win")
Read from `../tool-convert-paper-fepass`: RULES.md, rules/FRAMES.md (section 12 pixel spec), LAYOUT.md, TYPES.md, MISTAKES.md. Now applied here:
- **Mistake (user, 5547 Q20, 2026-11-29): a long code question was drawn as ONE tall column (frame about 900 px, code at the airy text pitch).** Rule (LAYOUT.md section 1, column ladder): ONE column while the whole question fits 1920x720; if not, `build_frames.draw` now tries in order: biggest code block to the RIGHT column (code pitch 26), the next code block, smaller code text, the code split in 2 columns, and only then lets the frame grow (max 1080, reported). A normal MCQ stays 1920x720. Every frame of every built exam was redrawn with this rule.
- One font size and one option pitch for the whole subject; options one per line with a hanging indent; `(Choose 1 answer)` line by default, none only when the stem itself asks for several answers without a number (already so).
- Code: always a `{"code": [...]}` block re-indented by nesting (2 spaces), no line numbers (a numbered listing is typed without the numbers unless the options need them), a `$` in code is `\$`.
- Frames are drawn in parallel processes (13 s instead of minutes for 50 frames): `build_from_reads.py` does it now; it prints "frames above 720 px" so they get reported.
- Only the broken frames are redone for a local fix (rebuild with the exam's reads; `borrow.py` for slots); never delete a built exam by hand.
- Every mistake or user correction goes into this file in the same session, with the rule now.
- Where the sibling differs from what the user asked in this session, this session wins: it numbers a borrowed question after the last source number and renumbers after dropping a repeat; here a replaced slot keeps its number (database tied to numbers) and a repeat the user does not mind may stay.
- Mistake (user, 2026-11-29): Python code questions came out as plain sans-serif text with the indentation lost (6947 Q5). Now `py_group` in build_from_reads turns Python lines (def/class/for..in../if..:/print(...) etc.) of ANY question into one monospace block with the source indentation (no re-indent: Python is whitespace-sensitive).
- All code blocks use ONE compact row pitch (26 px), left or right column; a layout needing up to 740 px still counts as 720 (SLACK). Multi-line options use the compact pitch for the whole question and, if still too tall, are split in two columns (A,B left; C,D right).
- OPTION COLUMNS SIT CLOSE TOGETHER (user, 2026-11-30, mbeaf Q13: "do nó dài quá nên tách ra 2 cột, nhưng phải gần nhau cho người dùng dễ đọc"): the next column starts COL_GAP (80 px) after the widest line of the column before it, never at the middle of the frame (RIGHT_X is only the upper limit). Same for the one-column-per-option layout. `draw()` in build_frames.py does this; after a change there redraw the affected frames BY NAME.
- CHOOSE LINE when the source prints none (user, 2026-11-30: "nếu k thì mặc định là 1"): default "(Choose 1 answer)"; "all that apply" / "choose|check|select two..." in the question -> the builder draws no line; "Which two/three ..." with ONE item per option -> patch {"choose": 2|3, "choose_line": true} (options that are pairs or triples stay 1). ORDINARY wording is never doubtful (user, 2026-11-30: "ghi bình thường thì có gì đâu mà nghi ngờ"): "Which of the following are ...", "What are some benefits ..." stay "(Choose 1 answer)". Only an explicit instruction in the question changes the line; never guess from the grammar or from ans.txt. False hits to watch: "How would you select all <p> elements" is the question itself, not an instruction (7132 Q15, 7423 Q12): patch {"choose": 1, "choose_line": true}. After each wave run work/ocrcue.py (OCR of the originals, finds instructions the reader dropped) then work/cuemore.py.
- Images must be sharp (user, 2026-11-29): frame size limit raised from 20 KB to 90 KB (quality 95 down), small figure crops are enlarged up to 3x with a light unsharp mask, figure cap 880x590. Check a built frame with a figure by eye.
- `python -I tools/build_all.py [threads]` rebuilds every exam in parallel (about 4 minutes for all 88).
- Rebuilds are INCREMENTAL (user, 2026-11-29: "sai câu nào sửa câu đó"): `build_from_reads.py <thread>` keeps a content hash per frame in `work/framecache/<thread>.json` and redraws only questions whose parsed content changed. `<thread> Q11.webp Q12.webp` redraws just those; `--force` redraws all; `--seed` only records hashes of the frames that exist. A change in `build_frames.py` layout is NOT in the hash: redraw the affected questions by name. Never run build_all.py for one wrong question.
- Pseudocode / SQL / HTML lines that the C-like patterns miss stay as plain sans text. The build prints `CHECK mixed code/text Qn.webp` for every question with text lines between code lines: look at them after each wave. `py_group` skips C/Java sources; adjacent code blocks are merged into one column in `draw()`.
- A literal backspace character (\x08) slipped into a regex through a non-raw python heredoc ('\b'): the inline "Choose N correct answers." phrase was never stripped. Write regexes in raw strings or via a file, and after editing a regex run it on a sample. The `choose_line=false` + inline-text check must look at the STRIPPED stem and be skipped when the inline phrase was promoted.
- Options that are long code (4 x 15 lines): ladder = normal pitch, 2 option columns, small text (14 px), then ONE column per option (3-4 options), small text. The stem keeps full width.
- crop_figures on RED-DIVIDER pages ("Question: NN" left, picture right, no blue header band) must start at y=6, not 36: the first table row was cut. Fixed 2026-11-29 and re-cropped 7 older exams (4254 4403 5502 5503 5576 5584 5769). After any crop change, redraw the frames BY NAME (the frame hash does not see the asset file).
- `borrow.py` works without MySQL now (subject from queue2.tsv, hashes from `work/reads/<thread>.json`, which must exist: build once first).
- Typos from a line break in the source ("struc-ture", "De-bugging") are fixed in the frame (user, 2026-11-29: text must be sensible; fix clear errors, list them in the report). A fix must match the text in the READ exactly (the 6265 Q3 fix first used "struc ture" and did nothing): after writing a `_fixes.json`, look at the frame.
- Reads of print-layout quirks: a question split into separate stem lines ("... inputs", "85", "?") is merged with `_patch.json` {"stem": [...]}; options with a typo of the source (Tranditional, deadclock) are fixed in `_fixes.json` and listed in the wave report; characters the reader marks `[?]` are looked up in the source image (zoom the crop) and either fixed or the question is borrowed.
- `borrow.py` falls back to the reads of built exams of the same subject when qbank.db has no candidate (MySQL off).
- Proper names: when a name in one question is inconsistent with the rest of the same stem (7815 "Bizini ... Burt's") or a known celebrity name is misspelled ("Maria Carey" -> "Mariah Carey"), fix it with `_fixes.json` and list it. Names that match the source image (Teakap, Miles Cyprus) stay.
- A figure asset that is a screenshot of CODE which the reader also transcribed: delete the asset (text wins, no duplicate). Keep the asset when the code was not transcribed.
- `borrow.py` deletes `work/reads/<thread>.json`; run `build_from_reads.py <thread>` between two borrows of the same exam (a second borrow right away fails with FileNotFoundError).
- Source images whose figure is missing (the question says "the graph below" but the picture is not in the file) cannot be framed: borrow a replacement (6239 Q49, Q50).
- BROKEN-QUESTION ORDER (user, 2026-11-29): for a question that cannot be framed (missing figure, unreadable glyph, garbled formula) FIRST run `python -I tools/find_same.py <thread> <slot> [--dry]` (looks for the same question, text similarity >= 0.8, in the other built exams and brings its crop along); only when it says "no match" use `tools/borrow.py` (random same-subject question). Exact repeats inside one exam have no other copy: go straight to borrow.py. Checked 2026-11-29 on all earlier borrowed slots: only 3841 Q49 had the same question elsewhere (5547 Q49); the others have no copy yet (re-run find_same when more exams are built).

## Numbers must be exact (user, 2026-11-29)
7262 Q47 (bit de-stuffing) came out with wrong digits (stem + options A, B) from the contact-sheet read. The user: "đề bài rất quan trọng, không được sai dù 1 số nhỏ". Rule: every digit string (binary, hex, large numbers, version/ids) must be re-checked against the ORIGINAL full-res image, not the 4-per-sheet contact sheet. `work/numcheck/` holds the check (jobs.json, list_NN.txt, out_NN.json). For new waves: after build, extract questions with digit runs (>=5 digits or binary >=6) and verify them from the original before approving.
- After every wave run `python -I work/clip.py` (all frames 1920x720, no text at the right edge) and `python -I work/complete.py` (no missing frames). Never run `python -I -` with empty stdin on this machine: the Python REPL starts and hangs.
- A cropped picture is placed only when the question flags figure or table is true AND work/assets/<thread>/<Qn>.png exists: never switch those flags off for a question with an asset.
- Pictures of an equation need flags.figure true (flags.formula alone does not place the crop).
- Run tools/borrow.py before the final rebuild of that exam: it only records the replacement, the next build draws it.
- Some exports lose "Fil"/"Clo" glyphs (7280: "Iters", "ud Storage", "get ser"): check short odd words against the sentence.
- Source logo next to a photo: crop by photo columns (columns with > 40 ink pixels, stop at the first gap > 20 px), never by the full ink box.
- Vietnamese lane: Haiku reads (3 agents per 60-question exam), then (a) work/xcheck.py to compare repeated questions across the exams of one subject, (b) a second independent Haiku read into work/haikutest/ compared with work/cmphaiku.py, looking at the original only where the two differ; approve the odd-word rejects after looking at the list. Foreign names lose the horn of "ơ/ư" easily (Lơxip, Béccơren): check them. Measured over 818 questions (2026-11-30): one Haiku read has about 2% wrong wording, one Sonnet read under 1%, so a single read is never enough for Vietnamese: always compare two reads and look at every difference.
- English listening / reading / fill-in / essay exams use rules/READ_LANE.md + tools/build_lane.py. Before reading them run work/mask_scan.py: many tall source pages have a white overlay bottom-left that hides the start of the options. Look for a clean copy in tool-paper-fepass; never guess hidden text.
- Long transcription of copyrighted reading passages by a subagent can be blocked by the API content filter: keep passages as original pixels and read only the question crops.
- Pages with hidden text use rules/READ_DMG.md + tools/build_dmg.py; every invented text goes into work/guess/REPORT.md for the user. Never invent text unless the user allowed it for that batch.
- Never start `python -I -` (stdin script) on this machine: the REPL hangs. Write the script to a file first.
- Template-search the WHOLE picture for source stamps (work/fullscan.py), not only the bottom-right corner: practical pages repeat a stamp every screen height, and a cut page keeps half a corner logo. Header recolouring or copying a page does not clean it: look at the corners of every output.
- Readers silently "correct" the source (b'abcde' -> b'abcd', rlstrim -> rlstrip, a dropped table). Check saved text against the ORIGINAL picture (tools/check_source.py), never against the frame drawn from it; "saved text is a subset of the page" is not a pass: look for dropped blocks too (work/omit2.py).
- Hidden text (2026-12-01): before inventing anything, search `../tool-import-paper-fepass/courses/<SUBJECT>/` for a clean copy of the question (questions.json text, else local OCR). The end of each original line is visible, so its length checks any candidate (fit character widths on uncovered lines, error about 1.5 px). 53 of 169 recoverable guesses had been wrong, 7456 Q9 changed the correct answer.
