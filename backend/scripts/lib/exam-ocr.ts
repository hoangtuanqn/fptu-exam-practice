// ocr.json of one exam folder, written by tool-normalize-practice-fepass (format: exam_output/IMPORT.md)
export type Material = { type: "image"; file: string } | { type: "table"; rows: string[][] } | { type: "code"; lines: string[] };
export type FolderQuestion = { text: string; choose?: number | null; stem?: string[]; options?: string[]; materials: Material[] };
export type ExamOcr = { title: string; questions: Record<string, FolderQuestion> };

export function textColumns(q: FolderQuestion) {
  const blocks = q.materials.flatMap((m) => (m.type === "table" ? m.rows.map((r) => r.join(" | ")) : m.type === "code" ? m.lines : []));
  const figures = q.materials.flatMap((m) => (m.type === "image" ? [m.file] : []));
  return {
    text: q.text,
    stem: [...(q.stem ?? []), ...blocks].join("\n") || null,
    options: q.options ?? undefined,
    chooseCount: q.choose ?? null,
    hasFigure: figures.length > 0,
    source: "READ",
    checkState: null,
    figures,
  };
}

/** "Q12.webp" -> 12 by question name; null unless the names are exactly Q1..Qn (the importer renumbers gaps). */
export function numbersOf(names: string[]) {
  const map = new Map(names.map((name) => [name, Number(/^Q(\d+)\.webp$/i.exec(name)?.[1])]));
  const numbers = new Set(map.values());
  return numbers.size === names.length && names.every((_, i) => numbers.has(i + 1)) ? map : null;
}
