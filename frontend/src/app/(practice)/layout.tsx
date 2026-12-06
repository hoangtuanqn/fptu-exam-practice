import type { ReactNode } from "react";
import { PracticeShell } from "./PracticeShell";

// Slot @latest chỉ lấy "Mới đăng" ở "/"; vào thẳng /exam/:id không gọi API này
export default function Layout({ children, latest }: { children: ReactNode; latest: ReactNode }) {
  return <PracticeShell latest={latest}>{children}</PracticeShell>;
}
