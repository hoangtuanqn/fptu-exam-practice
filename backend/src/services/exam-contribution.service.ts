import sharp from "sharp";
import { storage } from "../configs/storage";
import { prisma } from "../configs/prisma";
import {
  CONTRIBUTION_IMAGE_MAX_SIDE,
  CONTRIBUTION_INPUT_MAX_PIXELS,
  CONTRIBUTION_MAX_PENDING_PER_USER,
  CONTRIBUTION_TX_TIMEOUT_MS,
  CONTRIBUTION_WEBP_QUALITY,
} from "../constants/exam-contribution";
import { HTTP_STATUS } from "../constants/httpStatus";
import { examContributionRepository } from "../repositories/exam-contribution.repository";
import { subjectRepository } from "../repositories/subject.repository";
import { AppError } from "../rules/error";
import { badgeService } from "./badge.service";
import type { CreateContributionBody, ListContributionsQuery, ReviewContributionBody } from "../rules/requests/exam-contribution.request";
import { contributionDirRel, contributionImageRel, isAllowedImageSignature } from "../utils/exam-contribution";
import { toMeta, type PaginationQuery } from "../utils/pagination";

const removeImages = (id: string) => storage.removePrefix(contributionDirRel(id)).catch((err: Error) => console.error(`[contribution] không xoá được thư mục ảnh: ${err.message}`));

const tooManyPending = () => AppError.conflict("Bạn đang có nhiều đóng góp chờ duyệt. Hãy đợi admin duyệt xong rồi gửi tiếp.");
const invalidImage = (n: number) => new AppError(`Ảnh thứ ${n} không hợp lệ`, HTTP_STATUS.BAD_REQUEST);
const notPending = () => AppError.conflict("Đóng góp không còn ở trạng thái chờ duyệt");

// Một ảnh -> WebP (xoay theo EXIF, thu nhỏ cạnh dài). Lỗi giải mã = ảnh không hợp lệ
async function toWebp(buf: Buffer, n: number) {
  if (!isAllowedImageSignature(buf)) throw invalidImage(n);
  try {
    return await sharp(buf, { limitInputPixels: CONTRIBUTION_INPUT_MAX_PIXELS, failOn: "error" })
      .rotate()
      .resize({ width: CONTRIBUTION_IMAGE_MAX_SIDE, height: CONTRIBUTION_IMAGE_MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: CONTRIBUTION_WEBP_QUALITY })
      .toBuffer();
  } catch {
    throw invalidImage(n);
  }
}

export const examContributionService = {
  /** Kiểm tra rẻ trước khi multer đọc ảnh: đã đủ số đóng góp chờ duyệt thì từ chối ngay. */
  async assertCanSubmit(userId: string) {
    if ((await examContributionRepository.countPendingByUser(prisma, userId)) >= CONTRIBUTION_MAX_PENDING_PER_USER) throw tooManyPending();
  },

  /**
   * Ảnh được chuyển lần lượt, rồi trong một transaction: tạo dòng + ghi ảnh vào contributions/<id>/.
   * Lỗi ở bất kỳ bước nào thì xoá các ảnh đã ghi: không bao giờ còn nửa đóng góp.
   */
  async create(userId: string, body: CreateContributionBody, files: Express.Multer.File[]) {
    if (files.length === 0) throw new AppError("Vui lòng chọn ít nhất một ảnh đề thi", HTTP_STATUS.BAD_REQUEST, { images: "Chưa có ảnh" });
    if (!(await subjectRepository.findByCode(body.subjectCode))) {
      throw new AppError("Không tìm thấy môn học này", HTTP_STATUS.BAD_REQUEST, { subjectCode: "Môn học không tồn tại" });
    }
    await examContributionService.assertCanSubmit(userId);

    const images: Buffer[] = [];
    for (const [i, file] of files.entries()) images.push(await toWebp(file.buffer, i + 1));
    let createdId = "";
    try {
      // Đếm lại trong transaction; hai lần gửi cùng lúc của một tài khoản đã bị chặn bởi onePerUser ở route
      return await prisma.$transaction(async (tx) => {
        if ((await examContributionRepository.countPendingByUser(tx, userId)) >= CONTRIBUTION_MAX_PENDING_PER_USER) throw tooManyPending();
        const row = await examContributionRepository.create(tx, { userId, ...body, imageCount: files.length });
        createdId = row.id;
        for (const [i, image] of images.entries()) await storage.write(contributionImageRel(row.id, i + 1), image);
        return row;
      }, { timeout: CONTRIBUTION_TX_TIMEOUT_MS });
    } catch (err) {
      if (createdId) await removeImages(createdId); // transaction lỗi khi đang hoặc sau khi ghi ảnh
      throw err;
    }
  },

  async mine(userId: string, query: PaginationQuery) {
    const { items, total } = await examContributionRepository.listByUser(userId, query);
    return { items, meta: toMeta(query, total) };
  },

  // ----- Admin
  async list(query: ListContributionsQuery) {
    const { status, ...page } = query;
    const { items, total } = await examContributionRepository.listAdmin(page, status);
    return { items, meta: toMeta(page, total) };
  },

  /** Khoá trong storage của ảnh thứ `index` (đếm từ 1). Đóng góp bị từ chối thì ảnh đã bị xoá. */
  async imagePath(id: string, index: number) {
    const row = await examContributionRepository.findImageCount(id);
    if (!row || row.status === "REJECTED" || index > row.imageCount) throw AppError.notFound("Không tìm thấy ảnh");
    return contributionImageRel(id, index);
  },

  async approve(adminId: string, id: string, { note }: ReviewContributionBody) {
    if (!(await examContributionRepository.review(id, { status: "APPROVED", reviewNote: note, reviewedById: adminId }))) throw notPending();
    void examContributionRepository.findUserId(id).then((r) => r && badgeService.evaluate(r.userId)).catch(() => undefined);
    return { id, status: "APPROVED" as const };
  },

  async reject(adminId: string, id: string, { note }: ReviewContributionBody) {
    if (!(await examContributionRepository.review(id, { status: "REJECTED", reviewNote: note, reviewedById: adminId }))) throw notPending();
    await removeImages(id);
    return { id, status: "REJECTED" as const };
  },

  countPending: () => examContributionRepository.countPending(),
};
