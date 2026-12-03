export interface PracticeBankQuestion {
  id: number;
  topic: string | null;
  answer: string;
  status: string;
  imagePath: string;
}
export interface PracticeExam {
  id: string;
  title: string;
  questions: { number: number; bankQuestion: PracticeBankQuestion | null }[];
}
export interface PracticeItem {
  question: PracticeBankQuestion;
  exams: { id: string; title: string; number: number }[];
}

/**
 * Questions of the given exams (newest first), once each, grouped by chapter; a topic matching no chapter goes to number 0.
 * Inside a chapter the most repeated questions come first.
 */
export function groupPractice(exams: PracticeExam[], chapters: { number: number; title: string }[]) {
  const items = new Map<number, PracticeItem>();
  for (const exam of exams)
    for (const { number, bankQuestion } of [...exam.questions].sort((a, b) => a.number - b.number)) {
      if (!bankQuestion) continue;
      const item = items.get(bankQuestion.id) ?? { question: bankQuestion, exams: [] };
      if (!item.exams.some((e) => e.id === exam.id)) item.exams.push({ id: exam.id, title: exam.title, number });
      items.set(bankQuestion.id, item);
    }
  const numberOf = new Map(chapters.map((c) => [c.title, c.number]));
  const titleOf = new Map(chapters.map((c) => [c.number, c.title]));
  const grouped = new Map<number, PracticeItem[]>();
  for (const item of items.values()) {
    const n = numberOf.get(item.question.topic ?? "") ?? 0;
    grouped.set(n, [...(grouped.get(n) ?? []), item]);
  }
  return [...grouped]
    .sort(([a], [b]) => (a || Infinity) - (b || Infinity))
    .map(([number, questions]) => ({
      number,
      title: titleOf.get(number) ?? "Khác",
      questions: questions.sort((a, b) => b.exams.length - a.exams.length || a.question.id - b.question.id),
    }));
}
