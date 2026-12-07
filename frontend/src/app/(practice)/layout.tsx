import type { ReactNode } from "react";
import { PracticeShell } from "./PracticeShell";

// Slot @latest ("Mới đăng") và @subjects ("Môn có đề sẵn") chỉ lấy dữ liệu ở "/"; vào thẳng /exam/:id không gọi API này
export default function Layout({ children, latest, subjects }: { children: ReactNode; latest: ReactNode; subjects: ReactNode }) {
  return <PracticeShell latest={latest} subjects={subjects}>{children}</PracticeShell>;
}
