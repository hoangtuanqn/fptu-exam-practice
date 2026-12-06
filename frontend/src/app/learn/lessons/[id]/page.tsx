import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { LessonPage as PrivateLessonPage } from "@/app/privatePages";
import { RequireAuth } from "@/features/auth/guards";
import type { Lesson, LessonOutline, LessonSubjects } from "@/features/lesson/lesson.api";
import LessonPage from "@/features/lesson/LessonPage";
import { serverGet } from "@/shared/api/server";
import { excerpt } from "@/shared/seo/excerpt";
import { Breadcrumbs } from "@/shared/seo/JsonLd";
import { pageMetadata } from "@/shared/seo/metadata";

type Props = { params: Promise<{ id: string }> };

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// Bài học thử (khách đọc được) thì server dựng sẵn nội dung; bài khác trả null và trang đòi đăng nhập như cũ.
// Đối chiếu mã với danh sách bài công khai (đã cache) TRƯỚC khi gọi API theo mã: mã bịa không tạo thêm cache hay tải.
async function load(params: Props["params"]) {
  const id = (await params).id.toLowerCase(); // UUID viết hoa vẫn mở được; địa chỉ chuẩn dùng chữ thường
  await connection();
  if (!ID.test(id)) notFound();
  const { subjects } = await serverGet<LessonSubjects>("/lessons/subjects");
  const outlines = await Promise.all(subjects.map((s) => serverGet<LessonOutline>(`/lessons/subjects/${encodeURIComponent(s.code)}`)));
  const listed = outlines.flatMap((o) => o.chapters.flatMap((c) => c.lessons)).find((l) => l.id === id);
  if (!listed) notFound();
  // Máy chủ API cũ trả 401 cho khách: coi như bài phải đăng nhập. Lỗi khác ném ra để trang không bị noindex nhầm.
  const lesson = listed.locked
    ? null
    : await serverGet<Lesson>(`/lessons/${id}`).catch((err: Error) => {
        if (err.message.startsWith("API 401")) return null;
        throw err;
      });
  return { id, lesson };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, lesson } = await load(params);
  const path = `/learn/lessons/${id}`;
  return lesson ? pageMetadata(path, { title: `${lesson.title} (${lesson.subject})`, description: excerpt(lesson.content) || `Bài học ${lesson.title} môn ${lesson.subject} soạn theo đề thi FE, đọc xong luyện ngay.`, index: true }) : pageMetadata(path);
}

export default async function Page({ params }: Props) {
  const { id, lesson } = await load(params);
  if (!lesson)
    return (
      <RequireAuth>
        <PrivateLessonPage />
      </RequireAuth>
    );
  const subject = `/learn/${lesson.subject.toLowerCase()}`;
  return (
    <>
      <Breadcrumbs items={[["Trang chủ", "/"], ["Bí Kíp FE", "/learn"], [lesson.subject, subject], [lesson.title, `/learn/lessons/${id}`]]} />
      <LessonPage initial={lesson} />
    </>
  );
}
