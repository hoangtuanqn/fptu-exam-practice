# Stage 2: fix your chapter

Now you may edit the lesson files of YOUR chapter only: backend/content/lessons/OSG202/chNN-*.md. Read tools/normalize/work/review/fix-chNN.json (your flagged questions with the stored answer) and your notes-chN.md. tools/normalize/work/lessons/slides-chN.txt is the slide text; course slides decide.

Rules:
- The JSON header between the --- lines stays byte for byte identical (it holds the answers). Keep image lines and the "Nguồn:" lines. Keep each file's line endings. No git, no database, no code.
- Fix every comprehension note that is real: explain a term in plain Vietnamese the first time it appears (English term in bold + short meaning); fill the missing step in a calculation or walk-through; remove contradictions; add rows missing from overview/summary tables; split walls of text into short paragraphs, lists or tables.
- For partly/no questions: add the missing teaching, including why the tempting option is wrong. Only add facts you can support from the slides or solid textbook knowledge. If the stored answer looks wrong or the question is broken, do NOT teach the doubtful claim and do not bend the lesson to it: report it.
- Exam boxes ("> 🎯"): the explanation must come before the box in the body; a box must not be the only place a fact is taught, and should say why, not only "đề hỏi X → Y".
- Never paste a question stem, never write an option letter. Do not shorten or delete teaching.
Final reply (short): files changed, notes fixed, notes left and why, questions you believe are broken or have a wrong stored answer (id + one line).
