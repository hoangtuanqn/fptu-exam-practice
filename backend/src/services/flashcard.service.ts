import { env } from "../configs/env";
import { FLASHCARD_PREVIEW_LIMIT, FLASHCARD_URL_TTL_MS } from "../constants/flashcard";
import { flashcardRepository } from "../repositories/flashcard.repository";
import { AppError } from "../rules/error";
import { lettersOf } from "../utils/exam-answers";
import { signExamFile } from "../utils/exam-path";
import { flashcardFileName, flashcardRel } from "../utils/flashcard";
import { isProUser } from "../utils/pro";

/** Thẻ người này được xem: Pro và admin xem hết, còn lại vài thẻ đầu. */
async function cardsFor(code: string, user: unknown) {
  const cards = await flashcardRepository.cardsOfSubject(code);
  const full = isProUser(user) || (user as { role?: string } | undefined)?.role === "ADMIN";
  return { cards, shown: full ? cards : cards.slice(0, FLASHCARD_PREVIEW_LIMIT) };
}

export const flashcardService = {
  listSubjects: () => flashcardRepository.subjectsWithCards().then((items) => ({ items })),

  /**
   * Thẻ của một môn theo số câu. Người dùng đã đăng nhập (route đã chặn khách); gói thường chỉ nhận FLASHCARD_PREVIEW_LIMIT thẻ đầu: phần còn lại không rời máy chủ
   * (không có link ảnh cũng không có đáp án), chỉ báo số lượng. Link ảnh ký ngắn hạn cho đúng từng ảnh được phép xem.
   */
  async forSubject(codeRaw: string, user: unknown) {
    const code = codeRaw.toUpperCase();
    const { cards, shown } = await cardsFor(code, user);
    const exp = Date.now() + FLASHCARD_URL_TTL_MS;
    return {
      subject: code,
      total: cards.length,
      locked: shown.length < cards.length,
      hidden: cards.length - shown.length,
      items: shown.map((c) => ({
        number: c.number,
        ...flashcardShape(c.answer),
        imageUrl: `${env.API_URL}/api/v1/flashcards/images/${code}/${flashcardFileName(c.number)}?${signExamFile(flashcardRel(code, c.number), exp, env.JWT_SECRET)}`,
      })),
    };
  },

  /** Đáp án một thẻ, chỉ cho thẻ người này được xem. */
  async reveal(codeRaw: string, number: number, user: unknown) {
    const card = (await cardsFor(codeRaw.toUpperCase(), user)).shown.find((c) => c.number === number);
    if (!card) throw AppError.notFound("Không tìm thấy thẻ");
    return { number, answer: lettersOf(card.answer) };
  },
};

const flashcardShape = (answer: string) => ({ answer: [] as string[], multiple: lettersOf(answer).length > 1 });
