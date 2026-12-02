# Task: judge between two candidate answers of doubtful exam questions (FPTU exam bank)

Your prompt gives: the batch file, the output file. Do exactly this.

1. Read the batch file (JSON list). Item: id, subject, picture (absolute path of the question image: OPEN it with Read and look; it is the truth over the text), stem/options (text, may have reading mistakes), choose, dbAnswer (the answer stored in the database, written by hand, may be wrong), modelAnswer (a different answer proposed by a model, may be wrong).
2. For EACH question decide independently which answer is correct: dbAnswer, modelAnswer, or a third option. Do not favor either candidate. Reason carefully: recompute any math by hand, count steps in trees/graphs from the picture, read code character by character, apply the standard textbook definition. Course documents are optional help: C:/Users/ad/Desktop/Workspace/05-personal/tool/tool-paper-fepass/curriculum/<SUBJECT>/ (INDEX.md then INDEX_DETAIL.md then grep, never read whole files). Think about what the official FPT University answer key most likely says (slide / textbook wording).
3. Letters follow the option order IN THE PICTURE, sorted, one space apart (e.g. "A C"). Give exactly `choose` letters unless the picture clearly asks a different number.
4. Write ONE JSON file at the output path: {"<id>": {"answer":"B","pick":"db|model|other","sure":0-100,"reason":"max 30 words, the deciding fact"}, ...} covering every id, valid JSON. `sure` is your honest confidence in percent. Touch no other file. Final reply only: done N.
