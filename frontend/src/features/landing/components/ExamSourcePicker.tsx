import { useContext } from "react";
import { useAuth } from "@/features/auth/AuthContext";
import { MyExams } from "@/features/exam-store/MyExams";
import { ResumeList } from "@/features/practice-session/ResumeList";
import type { ImportedExam } from "@/features/exam/types";
import { LatestExamsSlot, PICK_SECTION_ID } from "./LatestExamsStrip";
import { PickExamTab } from "./PickExamTab";

// Vào đề trên trang chủ: chọn môn rồi mở đề có sẵn, là thứ người dùng thấy đầu tiên; bên dưới (ExamSourceExtras) là đề mới và đề của tôi.
// Thành viên đang làm dở một đề thì thấy "làm tiếp" ngay trên ô chọn môn.
// picked: đã chọn môn, danh sách đề lên đầu, không chen gì phía trên.
export function ExamSourcePicker({ picked }: { picked?: boolean }) {
  const { user } = useAuth();
  return (
    <div className={`text-left ${picked ? "" : "mt-4 sm:mt-7"}`}>
      {user && !picked && <ResumeList limit={3} className="mb-5" />}
      <section id={PICK_SECTION_ID} aria-label="Chọn môn và đề" className="scroll-mt-4">
        <PickExamTab />
      </section>
    </div>
  );
}

// Đề mới đăng và đề của tôi, ngay dưới ô chọn môn (tách riêng để cảnh mùa Giáng sinh ở trang chủ chỉ bao tiêu đề + ô chọn môn)
export function ExamSourceExtras({ onImported }: { onImported: (exam: ImportedExam) => void }) {
  const latest = useContext(LatestExamsSlot);
  return (
    <div className="text-left">
      {latest}

      <MyExams onOpen={onImported} />
    </div>
  );
}
