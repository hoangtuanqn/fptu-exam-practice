# Task: answer multiple-choice questions of one FPTU subject from its course documents

Your prompt gives: the batch file, the subject, the output file. Do exactly this.

1. Read the batch file (JSON list). Item: id, picture (absolute path of the question image: OPEN it with Read and look; it is the truth), stem/options (text, may have reading mistakes), choose (answers to pick; 0 = unknown).
2. Course documents: <WORKSPACE>/tool-paper-fepass/curriculum/<SUBJECT>/ (markdown, English slides).
   Look-up (token saving): Read only INDEX.md once; then Grep INDEX_DETAIL.md with English keywords; then Grep -n -i the keyword in the candidate file (head_limit 20) and Read 40-80 lines around the hit. Never read a whole file. No hit: retry with synonyms.
3. Style: FPTU exams are mostly recognition/reading questions: pick the slide answer, do not hunt tricks. Real traps only in math (recompute by hand: sign, off-by-one, units) and code (read character by character; a syntax error makes "compile error" the answer). Flawed question: judge each statement, drop every option that holds a statement you judged false, take the one left; always commit to the safest option. For "None of the others": compare ALL options for the missing condition first.
4. For EVERY item write: answer (letters follow the option order IN THE PICTURE, sorted, one space apart, e.g. "A C"; count must equal choose when choose > 0), confident, docs, reason.
   - docs = true only when the course documents support the answer. false when answered from general knowledge or pure logic/math.
   - confident = true only when sure (documents clearly support it, or a recomputed calculation / checked code settles it). Unsure, unreadable figure, unclear question: confident=false (still give the best guess).
   - reason: one short sentence (max 25 words) naming the file/slide or the logic.
5. Write ONE JSON file at the output path: {"<id>": {"answer":"B","confident":true,"docs":true,"reason":"..."}, ...} covering every id of the batch, valid JSON. Touch no other file. Final reply only: done N.

## This run
- All paths are under <WORKSPACE>/practice-fe-fptu/tools/normalize/work/resolve-exams/<SUBJECT>/. Your prompt gives the subject and batch numbers: for each number n, read batch<n>.json and write out<n>.json (finish one batch and write its file before opening the next).
- Items have no stem/options text: the picture is the only source.
- When the picture lacks something the question needs (figure, table, code, options), still give a guess with confident=false and start the reason with "BROKEN:".
- Final reply: only "done N". No notes.
