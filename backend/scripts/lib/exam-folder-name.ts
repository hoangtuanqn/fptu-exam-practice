// Folder name of a normalized exam -> title in the system: "<CODE> - <TERM> - [variant] - FE|RE|TE<n>".
// "SU23", "SUM23" or reversed "23SU01"
const TERM = /^(?:(SP|SU|FA|SUM)(\d\d)|(\d\d)(SP|SU|FA))(\d*)$/i;
const MIDTERM = /^ME\d*$/i;
const TYPE = /^(FE|RE|2ndFE|TE\d+)$/i;
// Skill or sitting glued to the type: "RFE", "LRE2", "GVFE", then "FEC1", "FEH1", "FE2"
const GLUED = /^(L|R\d?|VG|GV)(FE|RE)(\d?)$|^()(FE|RE)([CH]?\d)$/i;

// Odd one-off names, term confirmed by the owner
const ALIASES: Record<string, string> = {
  "TRS601 - F26H2 - T1AM - V": "TRS601 - FA26 - H2 - T1AM - V",
  "KOR321 - ELSP24": "KOR321 - SP24 - L",
};

/** Quiz and PE exams are never imported (owner's rule). */
export const isSkippedExam = (name: string) => /quiz|(?<![a-z0-9])PE(?![a-z0-9])/i.test(name);

export function examTitleOf(folder: string): { title: string; code: string } | null {
  const [code, ...parts] = (ALIASES[folder] ?? folder).replace(/\s*_\s*/g, " - ").split(/\s+-\s+/).map((p) => p.trim());
  let term = "";
  let type = "";
  const variants: string[] = [];
  for (const part of parts) {
    const t = TERM.exec(part);
    const g = type ? null : GLUED.exec(part);
    if (t && !term) {
      term = `${(t[1] ?? t[4])!.toUpperCase().slice(0, 2)}${t[2] ?? t[3]}`;
      if (t[5]) variants.push(t[5]);
    } else if (g) {
      type = (g[2] ?? g[5])!.toUpperCase();
      variants.push(...[g[1] ?? g[4], g[3] ?? g[6]].filter(Boolean).map((v) => v!.toUpperCase()));
    } else if (TYPE.test(part) && !type) type = /^2ndFE$/i.test(part) ? "RE" : part.toUpperCase();
    else variants.push(part);
  }
  // A name with a term but no type is an FE (owner's rule); midterms (ME) are not imported
  if (!type && !parts.some((p) => MIDTERM.test(p))) type = "FE";
  return code && term && type ? { code, title: [code, term, ...variants, type].join(" - ") } : null;
}
