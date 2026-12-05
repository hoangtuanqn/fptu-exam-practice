import type { ReactNode } from "react";
import { RequireAuth } from "@/features/auth/guards";
import { AdminLayout } from "@/features/admin/AdminLayout";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth role="ADMIN">
      <AdminLayout>{children}</AdminLayout>
    </RequireAuth>
  );
}
