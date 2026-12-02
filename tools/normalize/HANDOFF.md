# HANDOFF: read this first in a new session (last update 2026-11-29)

You continue a long job. Read in order: this file, `rules/LESSONS.md` (mistakes already made, tool gotchas), `rules/MODELS.md` (who does which step), `rules/READ_PROMPT.md` (the Haiku reading prompt), `work/STATUS.md` (counts), `work/db_cleanup.md`, `work/borrowed.tsv`.

## Goal (from the user, Vietnamese; user-facing text to the user is Vietnamese)
Every question image of the repo `practice-fe-fptu` (`backend/storage/exams/<threadId>/images/`) becomes ONE common FEPass frame (gold "MULTIPLE CHOICE" header, `(Choose N answer)`, Arial 18 px text, one option per line, FEPass logo, no source marks). Text questions are READ (Haiku, via Agent subagents, no API key) and REDRAWN with `tools/build_frames.py`; pictures/tables/figures are cropped; code is a monospace block. The reads are saved as text JSON (`work/reads/`) and a question bank (`work/qbank.db`) for later: same question across exams, one answer per question (AI + slides), questions per year for the syllabus, one image per question.
Frames are written to `out_v2/<threadId>/images/`. The user wants ALL exams not already in the frame, exam by exam, most-used first (`work/queue2.tsv`, columns: users, thread, subject, title, questions, images).

## Hard rules
- NEVER write into `backend/storage`, the database, or the VPS until the user has seen samples and says so. Production only when the user asks in that message. No Co-Authored-By lines.
- Every exam keeps its subject's standard size (50 or 60). A question that cannot be framed (repeat, truncated source, fragment) is REPLACED with a question of the same subject from another exam: `python -I tools/borrow.py <thread> <slot file name>` (logs `work/borrowed.tsv`; the answer later comes from the source question). Keep the original order (the database ties explanations and attempts to the number). Skill-split English (ENM/ENT/ENW) and JPD/CHN exams keep their own sizes.
- Do not answer or solve questions. Transcribe verbatim; fix only clear typos with `<thread>_fixes.json` ([question file, old, new], files written in UTF-8) and list them in the report.
- Haiku for reading, Sonnet only for real failures. Vietnamese-subject exams (MLN, HCM, VNR...), Japanese/Chinese (JPD, CHN), math (MAE101, MAD101, MAS291) and reading-passage exams (ENM402) are NOT sent to Haiku in the normal loop.

## The loop (one wave = about 6 exams)
1. Pick the next 6 from `work/queue2.tsv` not in `out_v2/` and not in a deferred lane; `python -I tools/make_sheets.py <thread>` (13 sheets for 50 questions, 15 for 60).
2. Per exam launch 3 Haiku agents in the background in ONE message (sheets S01-S05, S06-S09, S10-S13; 60-question exams S01-05, S06-10, S11-15; 30-question exams 2 agents). Prompt: "Follow rules/READ_PROMPT.md exactly ... Read ONLY the sheets named here ... Output work/reads/<thread>_a.json" (and `_b`, `_c`). Copy the prompt text from an earlier wave in the transcript or from LESSONS.md.
3. When the files exist: `python -I tools/build_from_reads.py <thread>` (run in the background, 1-3 minutes each, log to a file). It prints the rejects (`odd words`, `flags`, `unsure/glued`). Real words and code identifiers: approve them all in `work/reads/<thread>_ok.json` (list of question file names). Typos: `_fixes.json`. Repeats inside the exam: `<thread>_drop.json`, then `borrow.py`. Figures/tables: `python -I tools/crop_figures.py <thread> Qn.webp [--v]` (`--v` when the picture is stacked between text rows); typed tables: `_patch.json` with `{"table": {"name": "", "rows": [[...]]}}`. Rebuild, then `python -I tools/qbank.py add <thread>`.
4. Look at 2-3 built frames of each wave (montage with PIL) before saying it is done; check no frame is clipped (heights go up to 1080).
5. After each wave update `work/STATUS.md`; add new mistakes to `rules/LESSONS.md`.

## State on 2026-11-29
- 82 exams built in `out_v2/` (about 4,200 frames), all in `work/qbank.db`. Last built: 7640 7604 2273 3581 2937 6304.
- Replaced slots (borrowed): 2937 #27, 6330 #50, 6962 #44, 7816 #45, 5769 #15. 1579 and 4403 stay at 50 (database has 51).
- READ BUT NOT NEEDED AGAIN: everything with a `<thread>.json` or `_a/_b/_c` in `work/reads/`.
- NOT READ YET (sheets made, the agents died on the plan limit): 7469 (60) 7422 7418 7311 (30) 7258 (30) 7253 (60). Start with them, then continue down `work/queue2.tsv` (about 300 normal exams, 11,600 images).
- Deferred lanes (about 85 exams): math 39 (needs a LaTeX lane: KaTeX through playwright + sibling `../tool-convert-paper-fepass/assets/render_math.py`, Sonnet reads); JPD/CHN; MLN/HCM/VNR; ENM402 (reading passage: options are clipped in the sheets, needs full-width crops); 5569 (file names `Q1-2.webp`, 5 repeats, see db_cleanup.md). Names without a leading `Q` are math exams.
- Exams with names like `Q12-1a2b3c4d.webp` (hash suffix) work: `qnum()` takes the number after Q.

## Added 2026-11-29 (read)
- LAYOUT RULE (user, strict): a normal frame is 1920x720 and follows the sibling tool's column ladder (`../tool-convert-paper-fepass/rules/LAYOUT.md` section 1): one column while it fits; else the biggest code block goes to the right column, then smaller code, then 2 code columns; the frame grows (max 1080) only as a last resort and is reported. `tools/build_frames.py` does it; look at every long-code frame after each wave. Read the sibling `RULES.md`, `rules/FRAMES.md` (section 12 pixel spec), `LAYOUT.md`, `TYPES.md`, `MISTAKES.md` before changing the layout.
- Builds are parallel now (about 13 s per exam). Every built exam was redrawn with the ladder on 2026-11-29 (`work/b40.log`).
- `tools/qbank.py add` needs the LOCAL MySQL (Laragon, port 3306) running. When it was off these exams were built but NOT added to qbank.db: 7422 7418 7311 7258 7253 7469. Start MySQL, then run `python -I tools/qbank.py add <thread>` for each.
- `tools/borrow.py` (replaced slots, work/borrowed.tsv) and work/db_cleanup.md hold the database to-do list.

## Later steps (only when the user says)
1. Show samples (`out_v2/7131`, `6153`, `7093`, `5472`...) and get approval.
2. Replace the images in storage (back up first; `replaced-originals.tar` in `../practice-fe-fptu-local-backup-20261128/` holds the old local ones). Frames keep the file names unless a `_map.json` renumbers (old exams only; borrowed slots keep numbering).
3. Database: reset `image_hash` / embeddings for replaced questions (keep explanations), delete the extra rows listed in `work/db_cleanup.md`, set `total_questions`, set the answers of borrowed slots from their source questions, run `job:similarity --force` with a high `--max-hashes`.
4. Then the original plan: one answer per same question (AI + slides the user provides), questions-per-year report for the syllabus, one image per question.

## Environment notes
- Windows, Git Bash and PowerShell; Python 3.13 with PIL/numpy; run `python -I`. Local MySQL (Laragon) is read only here (`tools/qbank.py` uses it for question ids). Plan limit: 5-hour window; when an agent fails with a 429, stop and wait, then resume with the same wave (finished reads are kept in `work/reads/`).
- Cost seen: about 4,200 tokens per question with Haiku; a wave of 6 exams is about 1 million tokens.

## Added 2026-11-29 (late)
- Builds are INCREMENTAL (`work/framecache/`): `python -I tools/build_from_reads.py <thread> [Qn.webp ...] [--force|--seed]` redraws only changed questions. Never rebuild everything for one wrong question.
- Built in out_v2 now: 94 exams, 4,810 frames, all 1920x720. Newest: 7214 7209 7112 6485 6480 6300 (reads approved with `_ok.json`, odd words were real words/code). NOT yet in qbank.db (MySQL off): 7422 7418 7311 7258 7253 7469 7214 7209 7112 6485 6480 6300.
- Next in `work/queue2.tsv`: 6298 (60) and the rows after it that are not in out_v2 and not in a deferred lane (5569 stays deferred).
- Built 2026-11-29 (wave 2): 6298 6265 5584 5570 5502 5254 too (100 exams in out_v2). Borrowed: 5584 Q34<-6962#44, 5570 Q17<-6952#40, 6298 Q23<-6473#8 (logged in work/borrowed.tsv). Add to the qbank list: 6298 6265 5584 5570 5502 5254. Next in queue2: look past 5254.
- Built 2026-11-29 (wave 3): 4762 4642 4495 4412 3869 3841 (106 exams, 5,451 frames in out_v2). Borrowed: 3841 Q49<-6330#2, 4495 Q17<-6300#1. Add to the qbank list: 4762 4642 4495 4412 3869 3841.
- Built 2026-11-29 (wave 4): 3632 2953 2479 m5f282042d1b9 7815 7780 (112 exams). Not yet in qbank (MySQL off): all of waves 1-4 listed above. Hash-suffix names (Q35-c2750f13.webp) work in crop_figures / build; those exams are already FEPass-like frames with the picture at left.
- Built 2026-11-29 (wave 5): 7760 7742 7726 7451 7263 (117 exams, 6,021 frames). 7733 (ENM302, 20 q, reading passages, option starts hidden by an overlay) is DEFERRED with ENM402: reads exist in work/reads/7733_a.json but are NOT built. USER (2026-11-29): do not sync to MySQL per wave; build ALL images first, then sync once. The pending qbank list = every exam built since 7422 (see waves above). Local MySQL note: two mysqld 8.4.3 processes run on a data dir made by 8.0.30 (root uses mysql_native_password, not loaded in 8.4): needs a restart of Laragon's own 8.0.30 server before `qbank.py add` works.
- Built 2026-11-29 (wave 6): 7128 7115 6945 6932 6917 6305 (123 exams, 6,321 frames).
- Built 2026-11-29 (wave 7): 6297 6266 6264 6255 6239 6163 (129 exams). Borrowed: 6239 Q49<-6932#1, Q50<-(see borrowed.tsv).
- Built 2026-11-29 (wave 8): 6097 (52 read, 2 exact repeats dropped -> 50 frames renumbered, _map.json) 5394 4821 (30 q) 4618 4601 4565 (135 exams, 6,876 frames). Dotted-leader blanks are normalised to "______" in build_from_reads (not in code questions).
- 3841 Q49 now = the same question from 5547 Q49 (find_same.py). Re-run `find_same.py` on the other borrowed slots after the last wave (2937 Q27, 6330 Q50, 6962 Q44, 7816 Q45, 5769 Q15, 6239 Q49/Q50, 6298 Q23) because more exams may then contain the original question.
- Built 2026-11-29 (wave 9): 4225 3766 3739 3698 3641 3575 (141 exams, 7,176 frames). 3739 Q9 truly has options A and D identical in the source (kept). Code written as multi-line OPTIONS is drawn as plain text (not monospace); the user has not complained, keep unless asked.
- Built 2026-11-29 (wave 10): 3564 3553 3086 3067 3016 2971 (147 exams, 7,496 frames). Printed question-bank ids "(24923)" are stripped from stems in build_from_reads. 3016 (RMB302 econometrics) has formulas typed with underscores (y_t = a_0 + a_1 d_t): not typeset; revisit with the math lane (KaTeX).
- Built 2026-11-29 (wave 11): 2957 2675 2461 2451 2376 2315 (153 exams, 7,796 frames). 2315: 52 read, Q51/Q52 were blank icons (dropped) -> 50. 2315 Q50 text says "matrix as shown below" but the matrix is missing in every copy of the question (kept, answerable). Remaining normal exams: about 231 (queue2 minus out_v2 minus deferred lanes).
- Built 2026-11-29 (wave 12, 12 exams at once; the Agent tool allows only 20 concurrent subagents, so launch in two rounds): 2295 2291 2263 1668 mf745df5d8b24 mf0590c6aa880 med9be6700ff4 mea1fb4768d11 m9d74d7028d69 m781b32c23363 m6ff3844212bd m48dc5cfa373c (165 exams, 8,396 frames). Borrowed: 2291 Q26<-4565#1, 2263 Q43<-3086#1, 1668 Q36<-3086#2 (garbled first digit). m781b32c23363 (IAO202) Q50 is an exact repeat of Q19 and has NO borrow candidate (only exam of that subject): kept as is. Hash-named exams (m*) are already FEPass-like frames; the table crops must be checked by eye (crop_figures failed on 2 of them, cropped manually).
- Built 2026-11-29 (wave 13, 11 exams): m24883538c6e8 m21e4d171a050 m1c374f233d5c (35 q) m15534b4467e4 7761 7752 7749 7696 7593 7470 7423 (176 exams, 8,931 frames). 7753 (VNC104, Vietnamese) deferred with the Vietnamese lane. Remaining normal exams: about 208 (queue2 minus out_v2 minus deferred lanes).

## Wave 14 (8 exams, 410 frames; total 184 exams, 9,341 frames)
7322, 7318, 7314, 7306 (60), 7264, 7262, 7135, 7132 built, all 1920x720. Borrowed: 7264 Q25<-7314#1, 7306 Q4<-7253#1 (source image cut off). 7262 Q47 bit string not certain (no candidate; kept as read). Deferred: 7310, 7308, 7254, 7255 (ENW492C/493C essays).
6409 Q10: source is already an FEPass frame with broken glyphs in the source itself; original copied as-is (do not rebuild it; copy again if 6409 is rebuilt with --force).

## Wave 15 (12 exams, 595 frames; total 196 exams, ~9,936 frames)
7122 7090 7086 6967 6953 6930 6926 6910(60) 6409(60) 6464 6319 6324(25) built, all 1920x720. Borrowed: 6319 Q12<-7095#49 (table missing in source). 6409 Q10 original copied as is (source already a frame, glyphs broken in the source).
Numeric audit (user complaint on 7262 Q47): 119 questions with long digit strings re-read from originals by 12 agents (work/numcheck); only false diffs (0b/0x prefix). 7262 Q47 fixed (stem, A, B). Rule in rules/LESSONS.md.

## Wave 16 (12 exams, 610 frames; total 208 exams)
6290 6288 6254 6162(60) 6124 5243 4878 4656 4521 4352 4268 4262 built, all 1920x720. Borrowed: 6162 Q22<-6473#11 (source glyphs for the exponent missing), 4878 Q49<-7168#40 (exact repeat of Q44). Figure false positives (text-only, asset removed + patch): 6162 Q7, 4268 Q32. 6288 Q4 code block fixed by patch. Numeric audit of the 16 digit-heavy questions: all match the originals (6124 Q2/Q41 IPv6 verified by eye). Kept: 4878 Q22 prints "_4, 7, 6, ..." (leading underscore is in the source).

## Wave 17 (12 exams, 560 frames; total 220 exams, ~10,496 frames)
4184(25) 4133 3729 3679(60) 3658(25) 3656 3653 3578 3562 3281 3249 3239 built, all 1920x720. Borrowed: 3653 Q20<-6335#17 (exact repeat of Q19). Screenshot-in-screenshot pages (3729 Q17/Q42, 3653 Q43, 3239 Q44): figure/table cropped by hand with PIL into work/assets (crop_figures 'vertical layout' result is wrong for these). Numeric audit of 37 digit/IP/hex questions: all match originals (only format noise).

## Wave 18 (12 exams, 641 frames; total 232 exams, ~11,137 frames)
3105(60) 3050 3032(60) 3008 2960 2704 2613(60) 2478(51) 2469 2435(60) 2354 2325 built, all 1920x720. Rate limit hit mid-wave (5-hour limit) -> failed agents relaunched. Borrowed: 2478 Q51<-6325#39 (source is a 64px emoji), 2704 Q42<-6330#50 (repeat of Q41), 2325 Q49<-6325#1 (repeat of Q4), 3050 Q26<-6466#15 (source options cut off), 2325 Q20<-6325#6 (source separators are missing glyphs). Fixes: backslash count (3050 Q42, 2469 Q46, 4622 Q42 = printf('\\') with 3 backslashes; reads had 4), 2960 Q4/9/14/17-20/28 re-read from the originals (sheet cut them), 3105 Q54 source typos kept, 2325 Q33 missing arrow written as a left arrow. 2960 Q27, 2325 Q21 cropped. Numeric audit of 42 digit-heavy questions: all match. NOTE python -I ignores PYTHONIOENCODING: use sys.stdout.reconfigure(encoding='utf-8') for printing curly quotes/arrows.

## Wave 19 (12 exams, 601 frames; total 244 exams)
1958 1656 1603 1599(51) mf6ca8a12989d mf4b13c3dcdd5 me3f1d5dbe55b me3048768c258 md6cfe6339dae md19ec6edff0c mcc52e9a537bf mc699cd06065e built. 1958 originals have a "x/50 - CAP" overlay hiding text: Q2/9/19/38/45/46/49 borrowed (Q47 = same question as 1599 Q48). 1599 Q16 (left edge clipped) and Q51 (tiny fragment) borrowed. 1656 Q14/Q43 tables cropped by hand, mf6ca Q8 figure flag false. 112 digit/amount questions re-read from originals: all match (md6cf Q38 shows a sample k8s secret with IP/password: it is exam content, images are not committed).

## Wave 20 (12 exams, 600 frames; total 256 exams, ~12,340 frames)
mc58d85b0e738 mbeaf3dffa8ba mb52e41e0ba84 mb49d4cfca3ad mb393a0f7fa15 mb2b04c9f9669 mac2a3c2dd526 ma84d361223dc ma8225f1edade m9e065239318b m9c153d349715 m8f3a697e07f6 built (accounting/management hash-named exams, almost no rejects). m8f3a Q8 = exact repeat of Q6 -> borrowed from mc58d#1. ma822 Q48 figure cropped by hand. 133 amount/digit questions re-read from originals: all match (one format-only diff "3/10").

## Wave 21 (12 exams, 630 frames; total 268 exams, 13,578 frames)
m88d3bbd9e553 m88aaf048dc12(60) m73d44fdf1f88(60) m686f79c038fc m652fd77eb861 m652b2aca92cb m56db0f7e8834 m56831f7fd993 m4a82ef367c33(60) m48d49cb01cff m3f8d991cc784 m37606910cca4 built, all 1920x720, no borrows. m4a82 Q47 stem lines joined to fit 720 px. Numeric audit: 103 digit/amount questions match the originals.
Strict re-check of every audit so far (work/strictall.py, exact digit sets, 562 questions): no wrong digits (2 expected diffs: borrowed slot 2325 Q20, table crop 1656 Q14; both verified by eye).
XML/HTML/JSP code was drawn partly in Arial: patched into explicit {"code": [...]} blocks and rebuilt (m686f Q48/Q49, mf745 Q49, 4656 Q36, 6297 Q5 (xaml attribute lines joined to fit), 7253 Q20/29/30/51, 7306 Q16/21/32/52). New waves: wrap markup code in a code block by patch; a flagged code question with fewer than 3 stem items also needs its name in _ok.json.

## Wave 22 (12 exams, 600 frames; total 280 exams, 14,178 frames)
m2d4308c57342 m17612219bf50 m102387b27fb7 7818 7783 7781 7779 7778 7775 7773 7764 7763 built, all 1920x720. Numeric audit of 58 digit/amount questions: all digits equal the originals (work/strictwave.py 22).
Fixed source typos: m2d4 Q18 Tayler, Q46 "If accrues"; 7781 Q22, Q32; 7764 Q27, Q30; 7773 Q17, Q40; 7763 Q2, Q21, Q22, Q30; 7775 Q47 "more wider"; 7778 Q28 trailing fragment "Handling" removed. 7763 Q26/Q30/Q34 "(Choose/Check all that apply)" line restored.
NO BORROW CANDIDATE (kept): 7779 Q48 = exact repeat of Q1, 7779 Q11 mentions a diagram that is not in the source (only SCM202 exam); 7775 Q19 prints options A and E identical. PENDING: m17612219bf50 Q16 = exact repeat of Q10: build 7599 (same subject BPS301) in the next wave, then borrow.py m17612219bf50 Q16-83972de8.webp.
Layout (user 2026-11-30): option columns sit COL_GAP=80 px apart (23 frames redrawn, incl. mbeaf Q13). A question without a printed choose line that asks for several answers gets NO "(Choose 1 answer)" line (builder regex widened, affected frames redrawn across earlier exams).
DB step to remember: sources without a choose line are drawn "(Choose 1 answer)"; compare with the number of correct answers in the DB and redraw those that differ.

## Choose-line check (user, 2026-11-30: default 1 unless the question says otherwise)
work/ocrcue.py OCRed the originals of 6,134 questions without a printed choose line: no instruction was lost by the reader. 6048 -> Choose 1, 10 -> two (which two), 61 -> no line (all that apply...), 15 -> Choose N (written in the question). Ambiguous "Which of the following are ..." with no number stay Choose 1 (e.g. 6335 Q6, 6409 Q17, 7778 Q28): check against DB answers at the DB step.
7469 had only 51 of 60 frames (9 rejects never approved since the first waves): built now, 60/60. work/complete.py lists any exam with missing frames (0 now); run it after each wave.

Plural wording is NOT doubtful (user, 2026-11-30): the 31 questions listed in work/asprinted.py were first drawn without a choose line, then reverted to "(Choose 1 answer)" (work/revert1.py). Only explicit instructions change the line.

## Wave 23 (12 exams, 610 frames; total 292 exams, 14,797 frames)
7759 7756 7755 7754 7751 7741 7735(60) 7730 7727 7725 7724 7599 built, all 1920x720. Numeric audit of 25 digit/amount questions: all digits equal the originals. OCR check: no choose instruction lost.
Fixed source typos: 7759 Q15 Basel III; 7735 Q13, Q29 (option C carried a stray copy of option D), Q45, Q55; 7730 Q4; 7727 Q7; 7725 Q39. 7599 Q13 prints only two options, 7724 Q42 prints B and D identical, 7759 Q50 prints C and E identical (kept as printed).
m17612219bf50 Q16 borrowed from 7599 Q1 (was an exact repeat). 7734 (MAI391) moved to the math lane.
Frame layout: 7751 Q23 long code line wrapped; 7469 Q34 question text ran off the right edge (fixed). Run work/clip.py (size + text at the right edge) after every wave. Standalone "Select two." is now promoted to "(Choose 2 answers)".

## Wave 24 (12 exams, 600 frames; total 304 exams, 15,397 frames)
7723 7722 7721 7706 7702 7701 7699 7697 7693 7636 7629 7626 built, all 1920x720. Numeric audit of 42 digit/amount questions: all digits equal the originals. OCR check: no choose instruction lost. 7714 (WMC201, one-page essay paper) -> deferred lane.
Fixed source typos: 7722 Q14, 7693 Q10, 7697 Q24 ("Only pointe"), 7701 Q1 (chmod). 7723 Q47 text table drawn monospace; 7706 Q39 option lines joined to fit 720 px; short code lines put in monospace blocks (7701 Q2/Q11/Q18/Q41, 7706 Q40, 7693 Q4). 7701 Q9 distractors get_dum/get_dummie kept.

## Wave 25 (12 exams, 610 frames; total 316 exams, 16,007 frames)
7624 7623 7621 7620 7617 7616(60) 7612 7608 7607 7606 7601 7597 built, all 1920x720. 7615 (ENG303, passage gap-fill) -> deferred lane.
7624 (ELC201) keeps its picture in the right half: cropped with work/crop7624.py; Q1/Q14/Q37 are picture-only (stem "(See picture)", options A-D; the EXACT REPEAT message for them is a false hit).
Fixed source typos: 7623 Q2, Q3, Q18; 7621 Q36; 7597 Q37; 7624 Q32, Q49; 7607 Q12 dates. Numeric audit of 38 digit/amount questions: all digits equal the originals. OCR check: no choose instruction lost. 7597 Q15: option D clipped in the source ("gives you ... Sharpe ratio"), written "the highest Sharpe ratio" (no other AIE301M exam to borrow from); its table is a crop.

## Wave 26 (12 exams, 610 frames; total 328 exams, 16,617 frames)
7596 7595 7594(60) 7592(30) 7589 7546 7526 7449 7430(60) 7427 7425 7412(60) built, all 1920x720. ENH*/ENT* exams (listening, reading, essay formats) -> deferred lane (work/next12.py).
Pictures: 7594, 7526, 7449 keep the picture in the right half (crops in work/fix26.py). 7412 Q41 was an exact repeat of Q8 -> borrowed 6910#1. 7430 Q3 numbered items paired on one line to fit 720.
Numeric audit of 24 digit questions: all equal the originals. Fixed source typos: 7594 Q28; 7589 Q11, Q24; 7546 Q5, Q9, Q41; 7427 Q8, Q44; 7449 Q7, Q31, Q33; 7596 Q7, Q24, Q37, Q42, Q50; 7412 Q27; 7430 Q55.
Tool: build_frames.py widens long prose (WIDE_W) before growing the frame; build_from_reads.py reads "Check N options" as the choose count and "choose one or more" as no choose line.

## Wave 27 (12 exams, 620 frames; total 340 exams, 17,237 frames)
7319(60) 7317 7316 7315 7312 7305 7304 7302 7301(60) 7280 7279 7278 built, all 1920x720. Numeric audit of the digit questions: all equal the originals.
Pictures: 7312 Q24, 7305 Q49 (crops in work/fix27.py). 7279 Q35 repeated Q32 -> borrowed 7322#1. 7315 keeps 3 exact repeats (Q13=Q12, Q38=Q35, Q39=Q36): only MED201c exam, no source to borrow from. 7305 Q3 options A=D in the source (kept).
Fixed source typos / lost letters: 7319 Q25, Q31, Q36, Q38; 7304 Q22, Q26; 7302 Q41, Q42; 7305 Q8, Q21, Q36, Q39; 7278 Q15; 7279 Q7, Q10, Q28; 7280 Q23, Q28, Q33.
Tool: build_from_reads.py reads choose counts up to six, also glued ("Choose 5correct answers").

## Wave 28 (8 exams, 410 frames; total 348 exams, 17,647 frames) - last normal wave
7275 7274(60) 7273 7272 7271 7270 7269 4600 built, all 1920x720. 4600 (OSG202) source pages are 1920x780 with a "Kizspy | Question" header: header not transcribed.
Pictures/tables cropped (work/fix28.py): 7275 Q3 Q14 Q29, 7274 Q14, 7273 Q22 Q23, 7269 Q20. 7275 Q3: crop only the photo columns, the source logo sits next to it.
7271 Q9 repeated Q6 -> borrowed 7317#1. 7270 keeps 4 exact repeats (Q31=Q24, Q32=Q34=Q26, Q40=Q36): no other PY4E exam to borrow from.
Fixed source typos / lost letters: 7275 Q10, Q22, Q29; 7270 Q42, Q43, Q49; 4600 Q42, Q43, Q44.

## Wave 29 (5569 only; total 349 exams, 17,697 frames)
5569 (PRO192, Java, FUOverflow-style 1920x780 pages) built: 55 files = Q1..Q50 plus 5 exact copies Q1-2..Q5-2; the copies are dropped (work/reads/5569_drop.json) so the exam has 50 questions Q1..Q50 (names unchanged). Q25/Q31/Q33 print "(Choose 2 answers)". Code questions drawn in monospace. Numeric audit of all 11 questions with digits: all equal the originals.

## Wave 30 (Vietnamese lane, MLN111: 7553 7494 7488 7410; total 353 exams, 17,937 frames)
Read by SONNET (not Haiku, diacritics) with the same READ_PROMPT plus "copy Vietnamese diacritics exactly". Checks: (1) cross-exam: 24 questions that repeat in other MLN111 exams were read identically; the 5 near-matches are genuinely different variants (work/xcheck.py); (2) independent audit: a second Sonnet re-read 10 random questions per exam from the originals: 39 of 40 identical, the 1 difference (7488 Q42 "L.Phoiơbắc", horned ơ) was checked on the original and the first read is right.
Builder: Vietnamese choose instructions ("Chọn 3 đáp án đúng", "Lựa chọn 2 đáp án đúng.", "Chọn hai đáp án đúng nhất:") -> "(Choose N answers)" line and the instruction leaves the stem; "(Chọn các đáp án đúng)" -> no line, text stays. Odd-word gate rejects every Vietnamese name (English vocabulary): all rejects of MLN111 were reviewed (names, split by the A-Za-z word regex) and approved. 7553 Q34 and 7410 Q26 have two identical options in the source (kept).

## Wave 31 (Vietnamese lane: 7207 6343 7707 7098 7097 6344 5338 7705 7213 7753 5272; total 364 exams, 18,577 frames)
MLN122 (8), VNR202 7213, VNC104 7753 5272 built, all 1920x720. Borrowed: 7207 Q6 (no options) <- 6343#1, 7207 Q14 (only option A) <- 6343#2. 5338 Q61 is a mascot picture, dropped (work/reads/5338_drop.json) -> 60.
Fixed source typos / stray text: 7207 Q2 Q42 Q45; 6343 Q41 Q44 Q47 Q51 Q59; 6344 Q2 Q24 Q41 Q49; 7097 Q38 Q21; 7098 Q5 Q40 (stray "A./B." text of another option inside an option); 7705 Q29 Q59; 5338 Q52; 7213 Q32; 5272 Q10.
Checks: cross-exam compare (work/xcheck.py, 207 identical repeats) and an independent second read of 8 random questions per exam: 88 compared, 3 differences = 1 ellipsis style, 1 first read right, 1 REAL read error (5338 Q36 missed the word "của", fixed). Not every Vietnamese question was read twice.
7753 keeps two identical options in Q7 (source).

## Haiku test on Vietnamese (7553, 60 questions, 3 agents, work/haikutest, compare with work/cmphaiku.py)
Haiku vs Sonnet: 59 identical, 1 different (Q25). Checked on the original: Haiku was right (horned o in "Lơxip"), Sonnet had dropped it; same name in 7494 Q3 also fixed.

## Wave 32 (second Haiku read of the 14 other Vietnamese exams; no new exams)
818 questions compared (work/cmphaiku2.py), 32 differences, each checked on the original. Built text wrong in 8 -> fixed (work/fix32.py): 7410 Q21, 6344 Q22, 7705 Q52 Q53, 7488 Q58, 5272 Q15, 7097 Q56 (first Sonnet read) and 5272 Q10 (an earlier wrong typo fix). The second Haiku read was wrong in 21 (16 wording, 5 only tone-mark position), the other differences are source typos. New source-typo fixes: 7098 Q14 Q55, 5338 Q14 Q38; the first read had already corrected 7488 Q13, 5338 Q49, 7705 Q51. Errors made identically by both reads cannot be seen by this check.

## Wave 33 (English listening / reading / fill-in / matching / essay lane; total 389 exams, 18,930 frames)
25 exams, 353 frames: 7414 7713 7729 7496 7308 7254 7255 7714 7615 7588 7552 7500 7462 7452 7559 7557 7512 7464 7426 7554 7513 7498 7454 7445 7733. Frame style approved by the user from work/samples (2026-11-30).
Pipeline: rules/READ_LANE.md (Haiku) -> work/lane/<t>.json (+ <t>_patch.json from work/lane_fix.py) -> tools/build_lane.py. All 1920x720 except the 20 reading frames of 7733 (1033 / 1151 px).
7733 is built from the clean source in tool-paper-fepass (practice copy has hidden option text); question order checked against the practice images.
Checks: long and digit pages read twice (29), passages of 7733 read twice: no difference apart from the typo fixes. Multiple-choice text: one read + odd-word list, not read twice.
Fixed source typos: 7496 Q2 Q3 Q9 Q10; 7713 Q6 Q10; 7414 Q3 Q13; 7452 Q8; 7498 Q17. Kept: 7496 Q9 "Stake Officer"; printed header "READING" on listening pages (7414, 7496). 7308 and 7254 hold the same essay.
Dropped on purpose: empty option letters of fill-in pages, empty answer boxes of matching pages, bold in essay tasks.

### NOT built: 17 exams with text hidden by a white overlay in the source (bottom-left, about 210 x 125 px; work/mask_scan.py)
7447 7716 7415 7495 7310 7549 7590 7548 7501 7457 7517 7465 7428 7555 7516 7456 7441. Need a clean copy of the source exam; never guess the hidden letters.

## Wave 34 (17 exams with hidden text; total 406 exams, 19,149 frames)
User 2026-11-30: "những đề bị mất 1 mảng trắng ở dưới, bạn có thể tự suy nghĩ ra đề làm cho câu hợp lệ" -> rewrite the hidden starts.
219 frames. rules/READ_DMG.md (visible text, § marks) -> work/dmg/<t>.json / <t>.q.json; rewritten options in work/guess/g*.json; tools/build_dmg.py (all 17 take about 6 min, keep it under the 10 min limit).
Reading pages: passage = original pixels (not retyped), question + options redrawn; matching pages: original page, hidden lines redrawn.
The builder refuses a guess that does not end with the visible text. 402 rewritten options, list and review notes in work/guess/REPORT.md.
Review items: 7548 Q18 (stored answer D conflicts with visible text; right answer in the new frame is C), 7456 Q9 C ("Hide your real name", chosen to match the passage).
Only the three exams with MATH LANE remain: 7734, 7467 (MAI391), 7703 (MAS202).

## Wave 35 (math 7734 7467 MAI391, 7703 MAS202; total 409 exams, 19,282 frames)
Picture questions: options read (Haiku) and compared with the originals; picture cropped from the right half (work/mathcrop.py), pictures that ran under the logo shrunk (work/logofix.py). 7703 text questions read twice (identical), digit questions checked on the originals; Q31 keeps the "Let z..." line as a picture (subscripts). Last page of each exam = formula sheet (927x2400), copied unchanged, so clip.py lists those 3 files as wrong size.

### What is still NOT normalized (627 exam folders in storage, census work/rest4.py -> work/rest.json)
- 125 exams already in the gold FEPass frame (nothing to do), 18 folders without images.
- MAE101 / MAD101 / MAS291: 39 exams, 1,960 images (6 are partly gold).
- JPD / CHN: 34 exams, 832 images.
- 3927, 3930: 44 screenshot pages.
Earlier reports that said only the three math exams were left were wrong: queue2.tsv no longer listed these deferred lanes.

## Wave 36 (blue-header math, 15 exams: 6263 6282 6310 6332 6334 6479 6483 6955 6978 7167 7211 7212 7442 7466 7740; total 424 exams)
758 frames (the 8 last pages Q51 = formula sheets copied unchanged). Pipeline: work/prepD.py (sheets) -> Haiku reads (work/reads/<t>_a.json) -> second independent read from the originals (work/haikutest/<t>_a.json) compared with work/cmpD.py: 15 exams, 750 questions, only 8 differences, all checked on the originals (fixed: 6332 Q45 "abbbbcccddcba", 6334 Q8 "increase?"; the others: first read right or trivial) -> work/catD.py (where is the content) -> work/mathD.py (picture crop of the right half, patches, build, Q51 copy) -> work/logofixD.py.
Faint "Let z0.05 = ..." lines on the right are kept as small pictures (subscripts). Source defects kept: pictures cut at the right edge of the source page (6483 Q19, 7167 Q40), 6263 Q11 symbol missing in the source ("error in measurement of  at most"), stray ids (.7, .6, .14, (210001)) removed.
Bug fixed in tools/build_from_reads.py: "incorrect answers" was taken for "correct answers" (choose line dropped on 6282 Q30).
Still not normalized: MAE101/MAD101/MAS291 older exams in other layouts (red divider 2995 3620 3846 4494 4573 4935 4959 4964 5475 5486 5538 5573 5574 5767, Kizspy header; "Cau" pages 6158 6161 6802 7192) and 6 hash-named exams, JPD/CHN 34 exams, 3927 3930.

## Wave 37 (Kizspy red-divider math, 9 exams: 4935 4959 4964 5475 5486 5538 5573 5574 5767; total 433 exams, 20,489 frames)
Pages 1920x780: red divider at x=809-811, options left, question or picture right. Pipeline: tools/make_sheets.py -> Haiku read -> second read from the originals (work/haikutest) -> work/cmpD.py -> work/catK.py -> work/mathK.py (crops the right part when EITHER read says "(See picture)" or flags figure/table; text questions keep the typed text) -> work/logofixK.py.
IMPORTANT: on these pages "(See picture)" on the left does NOT mean a drawing: the right part can be plain text (4959 Q5, Q15, 4964 Q35, 5475 Q15): the first read sometimes typed it. The picture is always used when the page says (See picture) (stem patched from the second read).
Compared: 450 questions, differences only on that point and 5574 Q47 (first read right) and 5538 Q31 digits (first read right, checked on the original). 5574 Q11 option D is empty in the source: written as the empty set (B - A = empty), listed in the report.
Left: older red-divider "fuoverflow" pages 2995 3620 3846 4494 4573 (1012 / 892 px), "Cau" pages 6158 6161 6802 7192 and 6 hash-named math exams, JPD/CHN 34 exams, 3927 3930.

## Wave 38 (older math: fuoverflow screenshots 2995 3620 3846 4494 4573 and "Cau" pages 6158 6802 7192; total 441 exams)
402 frames. Pipeline: tools/make_sheets.py -> Haiku read -> second read from the originals -> work/cmpF.py (skips questions where either read says (See picture), compares typed text and options) -> work/mathF.py (D pages with red divider: right panel crop, options cut off when they are in the panel; C pages: crop under the options block; crops when either read says (See picture) or flags figure/table/formula) -> work/logofixF.py.
File numbers != on-screen numbers on 3620 3846 2995 and 6158 ("Cau 9" in Q5.webp): kept by FILE name.
Source defects kept: 2995 Q35/Q36 and 4573 Q7/Q8 are two scroll views of the SAME question (pictures cut by the screen), tools/borrow.py cannot be used (these subjects are not in queue2/qbank.db); 6802/7192 pictures keep the round watermark.
NOT done: 6161 (MAD101_SP26_FE (n).webp, no Qn names), 6 hash-named math exams, JPD/CHN 34 exams, 3927 3930.

## Wave 39 (2026-12-01): hash-named math 6 exams, 6161, B52 watermark, JPD/CHN header recolour; total 476 exams
- 6 hash-named math exams (m0c2c9ec9aeee m5915d0002da3 m76c9e9bc0ede m7db08f0fa994 m95b0cf422b94 ma449d04dadbd): already the gold frame, copied unchanged.
- 6161 (MAD101, files "MAD101_SP26_FE (n).webp"): staged as work/stage/6161/images/Qn.webp (n from the file number), then work/mathF.py with SRCROOT=work/stage/ NOSECOND=1 (the second read had 4 pairs of questions swapped: Q22/Q23, Q24/Q25, Q32/Q33, Q38/Q39, Q47/Q48: not used). Source numbering: file Q30 shows "Cau 31", file Q31 shows "Cau 30" (kept by file number).
- B52 watermark (round plane logo) on the "Cau" pages of 6802 and 7192 (all pages): removed by template matching (work/b52_tpl.png) inside work/mathF.py; grey FUOVERFLOW.COM tag removed too. Scan of all 476 exams: only 6802 and 7192 had it.
- 28 JPD/CHN exams on the 1920 page with the blue source header: tools/recolor_header.py recolours the header to the gold FEPass header (user choice "doi header sang vang, giu nguyen phan con lai"); the Japanese/Chinese text is NOT re-read. Exams: 6273 6278 6329 6973 6975 7206 7210 7281 7407 7409 7413 7444 7446 7474 7476 7478 7480 7487 7531 7534 7538 7540 7542 7625 7648 7774 7776 7785.
- Still NOT done: 4468 4497 4961 (JPD Kizspy screenshots 1920x1012), 5428 (1920x930, 41 frames), 5546 5564 (screenshots of varied sizes), 3927 3930 (screenshots), 18 storage folders with no images.

## Wave 40 (2026-12-01): last screenshot exams; total 484 exams, 22118 frames
- Japanese screenshot exams 4468 4497 4961 5428 5546 5564 (191 frames): rules/READ_JA.md, first read Sonnet (work/lane/ja_<t>.json), second read Haiku from the crops (work/haikutest/ja_<t>.json), compared with work/cmpJa2.py / cmpJa3.py, differences checked on enlarged originals (work/jpatch.py -> ja_<t>_patch.json), tools/build_ja.py (text 26 px, YuGothic Medium, so near-identical kanji stay readable). Sheets: tools/make_sheets_shot.py.
- Java quiz screenshots 3927 3930 (PRO192, 44 frames): rules/READ_JAVA.md, two Haiku reads identical; work/java_build.py merges questions split over two screenshots (3927 Q13+Q14; 3930 Q5+Q6, Q12+Q13, Q14+Q15) into the first slot and fills the fragment slots with 5569 Q8 Q12 Q18 Q36 (work/borrowed.tsv). 3930 Q22 options A and B identical in the source (kept). 3927 Q13/Q16 and 3930 Q4/Q12 have no question sentence in the source (not invented).

## Wave 41 (2026-12-01): review of the Japanese exams (user: "kiem tra ky cai de tieng nhat")
All 191 rebuilt frames compared side by side with the originals (work/jside.py -> work/side/), 112 questions with look-alike options zoomed (work/jopt.py, work/jgrid.py): no wrong character, no wrong option order. Fixed cosmetic items (work/jfix.py): underscore blanks lost (4961 Q20 Q22 Q23 Q24 Q26 Q27, 4497 Q1), instruction-line colon (4961 Q6 Q9 Q10 Q11 Q14), one gap (5564 Q17). 28 recoloured JPD/CHN exams (641 frames): body identical to the source apart from WebP noise (work/recheck.py), headers gold.
Open for the user: 5428 holds 11 questions twice (Q31-41 repeat Q22 Q38=Q2 ... ); source wording kept (5428 Q9 "どこです。", "バーベーキュー" in 4961 Q22 Q30, 4497 Q25).

## Wave 42 (2026-12-01, user: "1. OK  2. Sua lai cho dung")
- 5428: Q31-Q41 (exact copies of Q22 Q23 Q1 Q27 Q28 Q29 Q30 Q2 Q6 Q15 Q19) dropped, 30 questions left (work/reads/5428_drop.json; tools/build_ja.py honours it). WHEN COPYING TO STORAGE / DB: also remove those 11 images, their database questions and ans.txt lines (numbers 1-30 do not change).
- Source typos corrected: "どこです。" -> "どこですか。" (5428 Q9, 4497 Q8); "バーベーキュー" -> "バーベキュー" (4497 Q25, 4961 Q22, 4961 Q30 stem and option).
- Total now 484 exams, 22,107 frames.

## Wave 43 (user "ok": practical / written exams whose pictures are in files/, no images/ folder)
- New output root `out_files/<thread>/<same relative path as in storage>` (513 pictures, 170 folders; 18 other folders hold only zip/pdf). out_v2 untouched in count (484). WHEN COPYING TO STORAGE: copy out_files/<t>/files/... over the same paths.
- Build order: `python -I tools/build_files.py` then `python -I tools/unstamp_b52.py` (always both: build_files copies the 4 B52 exams unstamped).
- build_files: gold header pages copied byte for byte; blue headers recoloured; paper pages get a gold header on top; nothing retyped. Source watermark "MST SOFTWARE.VN" erased and FEPass logo put there (tools/wm.py).
- MISSED IN WAVE 39, fixed now: 6 recoloured JPD/CHN exams in out_v2 still had the MST watermark (6278 6329 6973 6975 7206 7444; tools/recolor_header.py now removes it).
- B52 plane stamp repeated down 8 tall pages of m241da0139a59 m24a28d39ae64 m8860c7fd6875 mbd4a4fb2da4c (56 stamps) removed by un-blending (tools/unstamp_b52.py). A few letters under the stamp are slightly rough but readable. The label "Python file" on the one dark screenshot under a stamp (m24a28d39ae64 page 1) was typed again.
- Cut-off corner logo on the 12 long matching / fill-in pages of the damaged exams (MST on 7447 7716 7415, old frog head on others) removed: tools/build_dmg.py drop_corner_logo.
- 7558 had the white patch: options C/D of Q1-Q10 and items 6-10 of Q11 were rewritten from the visible ends (list: work/guess/REPORT_7558.md, from tools/build_files.py G7558 / L7558).
- Whole-picture template search (work/fullscan.py files|v2|gold) for B52 and MST: 0 hits on 513 + 22,107 + 6,352 pictures.
- OPEN (not changed, ask the user): some practical pages that already had the gold header carry pale tiled watermark leftovers and a few grey letters over the text (seen on m1c01e66dadc4 m1e320687ed6b m41b27b6a75f1 m5c58f9c5a512 mcb5f6a958c21 mdc15cb1b4581; list from a visual pass of one slice per page, may be incomplete).

## CLOSED (user: "tính là hoàn thành đi")
- The image-normalizing job is COMPLETE: out_v2 484 exams, out_files 170 exams, 125 storage exams already in the gold frame.
- The 18 PDF / zip-only folders are another exam type: user said leave them as they are. Do not convert them.
- Faint watermark leftovers on some practical pages (see Wave 43) stay as they are unless the user asks.
- Nothing was copied to backend/storage, DB or VPS. Only when the user asks: back up, copy out_v2 and out_files, then the follow-ups (work/borrowed.tsv answers, 7548 Q18 -> C, review 7456 Q9, remove 5428 Q31-41).

## OCR of every exam (user: "OCR luon cho toi", then "chay xong ban can cho haiku check lai")
- Result: `ocr/<thread>.json`, one entry per picture (779 exams, 28,972 pictures). The 18 PDF/zip folders are left out. Built by `tools/ocr_all.py`.
- source "read" = text saved while building frames (21,145); source "ocr" = local Tesseract + checks.
- 8,934 pictures (all "ocr" ones + the "(See picture)" ones) got an independent Haiku read (`tools/check_sheets.py`, rules/READ_CHECK.md), differing ones a third read (`--round2`), merged character by character (`tools/check_final.py`): field "check" = agreed 8,297 / doubt 630 / one-read 7; places listed in work/check/DOUBT.md. Backup of the pre-check files: work/ocr_before_check/.
- The other 20,038 saved texts were compared with local OCR only (`tools/check_reads.py`, then work/rv2.py): 15,631 equal, 1,687 differ only by OCR look-alikes or extra picture text, 2,720 listed in work/check/reads_suspect.json (not re-read by a model; 6 sampled number differences were all OCR errors). Question-number prefixes "(12345)" not shown on the frames were removed from 88 texts.
- OPEN (ask the user): Haiku read of the 2,720 suspects (about 60 batches); a stronger-model pass on the 630 doubtful pictures.
- Do NOT rerun check_final.py after editing ocr/ by hand: it rewrites "text" from the three reads.

## Check of the saved texts against the ORIGINAL pictures (user chose "cho haiku doc di")
- tools/check_source.py (local OCR, free): 16,952 of 19,974 character-exact; the other 3,022 read by Haiku (tools/source_sheets.py, source_judge.py), 467 unclear read a second time on the whole screen (work/sheets4.py, judge3.py), the rest checked by eye. Omission check work/omit.py, omit2.py.
- Real mistakes found and fixed: 3575 Q39, 7095 Q4 Q7, 6249 Q28, 2295 Q22, 2354 Q46, 3656 Q6 Q10 (patches work/reads/<t>_patch.json, old frames work/bak43/). Full list incl. source typos silently corrected: work/check4/REPORT.md.
- This replaces work/check/reads_suspect.json (that one compared with the NEW pictures, which cannot show reading mistakes).
- Not re-checked: damaged-page exams (rewritten text), 48 borrowed slots, 16 without an original of the same name. OPEN: 630 doubtful OCR pictures (DOUBT.md).

## Doubtful pictures resolved (user: "fix het di")
- 5426 Q24 (source cut off): borrowed 4877#15 (work/borrowed.tsv, answer must come from 4877 when the DB is updated); frame rebuilt. 6409 Q10 (source has missing-glyph boxes in a formula, no same-subject candidate): NOT fixed, ask the user.
- 630 doubtful pictures read by Sonnet (work/check5 = pictures, work/check6 = math pages), merged by work/final5.py / final6.py: ocr/ "check" is now agreed 8,641 / sonnet 286 (all other reads differed, Sonnet's text kept, old places in "doubt_before") / one-read 7 / checked-original 8 / "-" 20,030 (saved text, see above). Backups: work/ocr_before_check, work/ocr_before_sonnet.
- Sonnet-alone places are mostly formula typing differences; none re-checked by eye except a sample of 6.

## Stray emoji files removed (2026-12-01, user)
6 files of 64x64 emojis downloaded as exam pictures: 6547 (its only file), 4403 Q51, 2478 Q51, 2315 Q51+Q52, 1599 Q51. Removed from storage (user asked) with their blank ans.txt lines; the borrowed frames 2478/1599 Q51 removed too, so all four exams are 50. Backup work/bak_icons, script work/remove_icons.py. DB not touched: its questions 51/52 of those exams must go at the next sync.

## Synced into LOCAL (2026-12-01, user: "dong bo vao local")
- tools/sync_local.py backup|plan|apply|verify: 22,617 pictures into backend/storage, 20 removed repeats deleted, DB rows of 10 exams removed/renumbered, 43 borrowed-slot answers+topics copied from their source, 7548 Q18 -> C, ans.txt of 38 exams, 264 attachment sizes. Verify: 0 problems. Backup work/backup_local_20261201 (db dump, storage files, MySQL data dir). SQL: work/sync_local.sql.
- Borrowed sources are matched by PICTURE NAME: DB numbers are shuffled in about 34 exams and the id column of borrowed.tsv is unreliable there.
- VPS not touched. Before VPS: user still wants to settle answers (7456 Q9 review); question image_hash of rebuilt pictures was left as it was (matches newly crawled originals). A VPS sync must be planned against the VPS DB (plan reads the DB it is pointed at); do not replay the local SQL there.
- Local MySQL: never start it yourself. Laragon 8.4.3, data in C:/laragon/data/mysql-8.4, my.ini needs mysql_native_password=ON.

## 2026-12-01 later
- 6409 Q10 fixed (user): Word linear-format formulas typeset by work/fix6409.py (frame in out_v2 and local storage, ocr/ updated). Replaces the old "copy the original" note; rerun fix6409.py after any rebuild of 6409.
- 3927 / 3930 are not in any current DB: the user had the Quiz exams deleted (local + prod) on 2026-11-24; only the picture folders remain (the prod delete used the wrong storage path). Rows are still in the prod backup of 2026-11-24 00:36. User: delete them. Done LOCALLY (moved to work/backup_local_20261201/removed_quiz); VPS folders /home/fepass/storage/exams/{3927,3930} still there.

## Question bank (2026-12-01)
- tools/bank_group.py (+_test.py) groups copies of a question; data in work/bank/. Run: practice repo `npm run bank -- export`, `bank_group.py group --questions --out --verdicts`, `npm run bank -- apply --groups --answers`, `verify`. Local DB only. Model verdicts are keyed by picture md5 pairs (work/bank/verdicts.json); AI answers carry their option list.
- Pre-existing defect seen: frames of exam questions 2238 and 2312 carry a small leftover panel.

## Review of hidden-text rewrites (2026-12-01)
- Local fixes applied (owner approved): bank 2629 picture now exams/7170 Q31 (BC header was cropped); 7456 Q9 C is "Use your real name ..." (was guessed "Hide"), answer B. Rows before: work/bank/fix-pictures-2026-12-01.before.json.
- Width check of the rewritten options (end of each original line is visible): 292 match, 83 differ (59 questions, 16 exams), list in work/guess/WIDTH_CHECK.md. NOT changed yet. A matching width does not prove the wording.
- Merging new exams (2026-12-01): practice repo skill bank-merge. bank_group.py has mode `need` and reads stored bank text from `export --new`; --storage / BANK_STORAGE override the storage folder. Previous version: work/bank/bank_group.before-merge-flow.py.
- 2026-12-01 applied (owner approved): 90 hidden options in 64 frames of 16 exams replaced in local storage (53 original texts from tool-import-paper-fepass/courses, 37 rewritten to fit). Overrides: work/guess/g_z_review.json. Old pictures: work/bank/frames-before-rewrite-2026-12-01/. VPS not touched.
- New exams and the bank: follow `../practice-fe-fptu/.claude/skills/bank-merge/SKILL.md` (full runbook, updated 2026-12-01). Redraw/fix pictures before merging.
