// Folder name of a normalized exam -> title in the system: "<CODE> - <TERM> - [variant] - FE|RE|TE<n>".
const TERM = /^(SP|SU|FA|SUM)(\d\d)(\d*)$/i;
const TYPE = /^(FE|RE|2ndFE|TE\d+)$/i;

/** Quiz and PE exams are never imported (owner's rule). */
export const isSkippedExam = (name: string) => /quiz|(?<![a-z0-9])PE(?![a-z0-9])/i.test(name);

export function examTitleOf(folder: string): { title: string; code: string } | null {
  const [code, ...parts] = folder.replace(/\s*_\s*/g, " - ").split(/\s+-\s+/).map((p) => p.trim());
  let term = "";
  let type = "";
  const variants: string[] = [];
  for (const part of parts) {
    const t = TERM.exec(part);
    if (t && !term) {
      term = `${t[1]!.toUpperCase().slice(0, 2)}${t[2]}`;
      if (t[3]) variants.push(t[3]);
    } else if (TYPE.test(part) && !type) type = /^2ndFE$/i.test(part) ? "RE" : part.toUpperCase();
    else variants.push(part);
  }
  return code && term && type ? { code, title: [code, term, ...variants, type].join(" - ") } : null;
}
