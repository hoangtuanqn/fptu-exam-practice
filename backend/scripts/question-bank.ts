/**
 * Kho câu hỏi theo môn. Công cụ dò câu trùng (ngoài repo) đọc tệp xuất ra và trả về tệp nhóm.
 *
 *   npm run bank -- export --out=questions.json
 */
import fs from "node:fs/promises";
import { prisma } from "../src/configs/prisma";
import { questionBankService } from "../src/services/question-bank.service";
import { parseArgs } from "./lib/cli-args";

const USAGE = "Cú pháp: npm run bank -- export --out=<tệp>";

async function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const args = parseArgs(rest);
  if (mode === "export") {
    const out = args.get("out");
    if (!out) throw new Error(USAGE);
    const rows = await questionBankService.exportRows();
    await fs.writeFile(out, JSON.stringify(rows));
    console.log(`Đã xuất ${rows.length} câu vào ${out}`);
  } else throw new Error(USAGE);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
