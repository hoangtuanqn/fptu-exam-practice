"use client";

import type { ReactNode } from "react";
import { ImpersonationBanner } from "@/features/auth/ImpersonationBanner";
import { AuthProvider } from "@/features/auth/AuthContext";
import { ToastProvider } from "@/shared/context/ToastContext";
import { ThemeProvider } from "@/shared/theme/ThemeContext";
import { SeasonProvider } from "@/shared/season/SeasonContext";

export function Providers({ children, xmas }: { children: ReactNode; xmas: boolean }) {
  return (
    <ThemeProvider>
      <SeasonProvider initialFlag={xmas}>
        <ToastProvider>
          <AuthProvider>
            {children}
            <ImpersonationBanner />
          </AuthProvider>
        </ToastProvider>
      </SeasonProvider>
    </ThemeProvider>
  );
}
