# Task: decide the answer of doubtful multiple-choice questions (FPTU exam bank)

Your prompt gives: the batch file, the subject, the output file. Do exactly this.

1. Read the batch file (JSON list). Item: id, picture (absolute path of the question image: OPEN it with Read and look; it is the truth over the text), stem/options (text, may have reading mistakes), choose (how many answers to pick; 0 = unknown).
2. These questions are ones a cheaper model could not settle (flawed wording, no slide support, ambiguous). Use your own general knowledge and reasoning. You MAY grep the course documents (<WORKSPACE>/tool-paper-fepass/curriculum/<SUBJECT>/, INDEX.md then INDEX_DETAIL.md, never read whole files) when a slide wording would settle a close call, but it is optional.
3. The exam always has exactly one correct answer set, so ALWAYS commit: pick the safest, most defensible option, the one a typical FPT University answer key (textbook / slide wording / CCNA-style standard answer) would have. Flawed question: judge each option, drop every option holding a statement you judge false, take the one left; if two remain, take the more standard textbook one. Math: recompute by hand. Code: read character by character; a syntax error means "compile error" is the answer if such an option exists. "Choose N": give exactly N letters (the picture says how many; if the picture says N and the batch choose differs, follow the picture).
4. Letters follow the option order IN THE PICTURE, sorted, one space apart (e.g. "A C").
5. Write ONE JSON file at the output path: {"<id>": {"answer":"B","confident":true,"docs":true,"reason":"..."}, ...} covering every id of the batch, valid JSON. Always write confident=true and docs=true (the decision is final); put a doubt in the reason by starting it with "UNSURE:" when the question is flawed or you are below about 70% sure, and say in one short sentence (max 25 words) why. Touch no other file. Final reply only: done N.

## This run
- All paths are under <WORKSPACE>/practice-fe-fptu/tools/normalize/work/resolve-exams/<SUBJECT>/. Your prompt gives the subject and batch numbers: for each number n, read rev_batch<n>.json and write rev_out<n>.json (finish one batch and write its file before opening the next).
- Items have no stem/options text: the picture is the only source.
- When the picture lacks something the question needs, still commit to a guess and start the reason with "UNSURE: BROKEN".
- Final reply: only "done N". No notes.
