import { env } from "../configs/env";
import { prisma } from "../configs/prisma";
import { FLASHCARD_URL_TTL_MS } from "../constants/flashcard";
import { lessonRepository } from "../repositories/lesson.repository";
import { userRepository } from "../repositories/user.repository";
import { AppError } from "../rules/error";
import { signExamFile } from "../utils/exam-path";
import { answerLetters, canOpenLesson, figureKey, isAdmin, LESSON_PASS, passExpiry, PRACTICE_EXAM_COUNT, withFigureUrls } from "../utils/lesson";
import { examsAsking } from "../utils/lesson-practice";
import { userCache } from "../utils/user-cache";
import { walletService } from "./wallet.service";

type Lesson = NonNullable<Awaited<ReturnType<typeof lessonRepository.byId>>>;

/** End date of the viewer's pass while it is still running, else null. */
async function activePass(user: unknown, subjectCode: string) {
  const id = (user as { id?: string } | undefined)?.id;
  const end = id ? await lessonRepository.passEnd(prisma, id, subjectCode) : null;
  return end && end > new Date() ? end : null;
}

/** The lesson this person may read. */
async function open(id: string, user: unknown) {
  const lesson = await lessonRepository.byId(id);
  if (!lesson || (!lesson.published && !isAdmin(user))) throw AppError.notFound("Không tìm thấy bài học");
  if (!canOpenLesson(lesson, user, !!(await activePass(user, lesson.subjectCode)))) throw AppError.forbidden("Bạn cần mở khoá Bí Kíp FE của môn này. Chương 1 học thử miễn phí.");
  return lesson;
}

/** Guests read published free-chapter lessons only. Anything else, unknown ids included, asks them to sign in. */
async function openAsGuest(id: string) {
  const lesson = await lessonRepository.byId(id);
  if (!lesson || !canOpenLesson(lesson, undefined, false)) throw AppError.unauthorized();
  return lesson;
}

/** Guest pictures are public and end up in cached and indexed HTML: one stable link, valid for at least a year. */
const guestPictureExpiry = () => Date.UTC(new Date().getUTCFullYear() + 2, 0, 1);

/** A question is marked only while the lesson and the bank both trust its answer. */
const gradable = (q: Lesson["questions"][number]) => q.graded && q.bankQuestion.status === "OK" && !!q.bankQuestion.answer;

async function nextId(lesson: Lesson, user: unknown) {
  const siblings = await lessonRepository.ofSubject(lesson.subjectCode, isAdmin(user));
  return siblings[siblings.findIndex((l) => l.id === lesson.id) + 1]?.id ?? null;
}

export const lessonService = {
  /** Landing page: subjects that have lessons, and the viewer's running passes. */
  async subjects(user: unknown) {
    const subjects = await lessonRepository.subjects(isAdmin(user));
    const id = (user as { id?: string } | undefined)?.id;
    const passes = id ? await lessonRepository.runningPasses(id, subjects.map((s) => s.code), new Date()) : [];
    const ends = new Map(passes.map((p) => [p.subjectCode.toUpperCase(), p.expiresAt]));
    return {
      ...LESSON_PASS,
      subjects: subjects.map((s) => ({ ...s, expiresAt: ends.get(s.code.toUpperCase()) ?? null })),
    };
  },

  /** Pay from the wallet. The user row is locked first, so two purchases run one after the other. */
  async purchase(userId: string, codeRaw: string, expectedPrice: number) {
    const code = codeRaw.toUpperCase();
    if (!(await lessonRepository.hasPublished(code))) throw new AppError("Môn này chưa mở bán");
    if (expectedPrice !== LESSON_PASS.price) throw AppError.conflict("Giá vừa thay đổi, vui lòng tải lại trang");
    const result = await prisma.$transaction(async (tx) => {
      await userRepository.incrementBalance(tx, userId, 0);
      const entry = await walletService.charge(tx, { userId, amount: LESSON_PASS.price, type: "LESSON_CHARGE", note: `Mở khoá Bí Kíp FE môn ${code} ${LESSON_PASS.days} ngày` });
      const expiresAt = passExpiry(await lessonRepository.passEnd(tx, userId, code));
      await lessonRepository.savePass(tx, userId, code, expiresAt);
      return { expiresAt, balanceAfter: entry.balanceAfter };
      // ReadCommitted: after waiting for the lock, see the pass the other purchase just saved (not the old snapshot)
    }, { isolationLevel: "ReadCommitted" });
    userCache.invalidate(userId); // the balance changed
    return result;
  },

  /** Public outline of a subject: chapters, lessons and which ones this viewer cannot open. */
  async outline(codeRaw: string, user: unknown) {
    const code = codeRaw.toUpperCase();
    const [lessons, titles, expiresAt] = await Promise.all([lessonRepository.ofSubject(code, isAdmin(user)), lessonRepository.chapterTitles(code), activePass(user, code)]);
    const forSale = lessons.some((l) => l.published); // the list already holds every published lesson
    const titleOf = new Map(titles.map((t) => [t.number, t.title]));
    const numbers = [...new Set(lessons.map((l) => l.chapter))].sort((a, b) => (a || Infinity) - (b || Infinity));
    return {
      subject: code,
      pass: { ...LESSON_PASS, expiresAt, forSale },
      chapters: numbers.map((number) => ({
        number,
        title: titleOf.get(number) ?? "Khác",
        lessons: lessons
          .filter((l) => l.chapter === number)
          .map((l) => ({ id: l.id, title: l.title, questionCount: l._count.questions, locked: !canOpenLesson(l, user, !!expiresAt), draft: !l.published })),
      })),
    };
  },

  /** The reading part of a lesson. Picture links are signed; short-lived for members. */
  async read(id: string, user: unknown) {
    const lesson = user ? await open(id, user) : await openAsGuest(id);
    const exp = user ? Date.now() + FLASHCARD_URL_TTL_MS : guestPictureExpiry();
    return {
      id: lesson.id,
      subject: lesson.subjectCode,
      chapter: lesson.chapter,
      title: lesson.title,
      content: withFigureUrls(lesson.content, (file) => `${env.API_URL}/api/v1/lessons/figures/${lesson.subjectCode}/${file}?${signExamFile(figureKey(lesson.subjectCode, file), exp, env.JWT_SECRET)}`),
      questionCount: lesson.questions.length,
      nextId: await nextId(lesson, user),
    };
  },

  /** Every question of the lesson (or of its whole chapter), most repeated first, with the newest exams asking it. No answers. */
  async practice(id: string, user: unknown, wholeChapter = false) {
    const lesson = await open(id, user);
    const parts = wholeChapter
      ? await Promise.all((await lessonRepository.ofSubject(lesson.subjectCode, isAdmin(user))).filter((l) => l.chapter === lesson.chapter).map((l) => open(l.id, user)))
      : [lesson];
    const chapterTitle = wholeChapter ? (await lessonRepository.chapterTitles(lesson.subjectCode)).find((c) => c.number === lesson.chapter)?.title : undefined;
    const exams = await lessonRepository.latestExams(lesson.subjectCode, PRACTICE_EXAM_COUNT);
    const asking = examsAsking(exams);
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    const questions = parts.flatMap((part) =>
      part.questions.map((q) => ({
        lessonId: part.id,
        number: q.position,
        imageUrl: `${env.API_URL}/api/v1/lessons/${part.id}/questions/${q.position}/image?${signExamFile(q.bankQuestion.imagePath, exp, env.JWT_SECRET)}`,
        graded: gradable(q),
        multiple: answerLetters(q.bankQuestion.answer).length > 1,
        exams: asking.get(q.bankQuestion.id) ?? [],
      })),
    );
    return {
      id: lesson.id,
      subject: lesson.subjectCode,
      title: wholeChapter ? `Chương ${lesson.chapter}: ${chapterTitle ?? "Khác"}` : lesson.title,
      examCount: exams.length,
      nextId: wholeChapter ? null : await nextId(lesson, user),
      questions: questions.sort((a, b) => b.exams.length - a.exams.length), // stable: ties keep reading order
    };
  },

  async answer(id: string, number: number, user: unknown) {
    const q = (await open(id, user)).questions.find((x) => x.position === number);
    if (!q) throw AppError.notFound("Không tìm thấy câu hỏi");
    return { answer: gradable(q) ? answerLetters(q.bankQuestion.answer) : [] };
  },

  async imagePath(id: string, number: number) {
    return (await lessonRepository.imagePathOf(id, number))?.bankQuestion.imagePath ?? null;
  },
};
