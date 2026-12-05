import type { ReactNode } from "react";
import { GuestOnly } from "@/features/auth/guards";

export default function Layout({ children }: { children: ReactNode }) {
  return <GuestOnly>{children}</GuestOnly>;
}
