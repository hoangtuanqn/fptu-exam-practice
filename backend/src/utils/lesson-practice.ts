export interface ExamQuestionRefs {
  id: string;
  title: string;
  questions: { number: number; bankQuestionId: number | null }[];
}

/** For each bank question, the exams (given newest first) that ask it and under which number. */
export function examsAsking(exams: ExamQuestionRefs[]) {
  const map = new Map<number, { id: string; title: string; number: number }[]>();
  for (const exam of exams)
    for (const { number, bankQuestionId } of [...exam.questions].sort((a, b) => a.number - b.number)) {
      if (bankQuestionId === null) continue;
      const refs = map.get(bankQuestionId) ?? [];
      if (refs.at(-1)?.id !== exam.id) refs.push({ id: exam.id, title: exam.title, number });
      map.set(bankQuestionId, refs);
    }
  return map;
}
