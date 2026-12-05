"use client";

import dynamic from "next/dynamic";
import { PageSkeleton } from "@/shared/ui/Skeleton";

// Đăng nhập, đăng ký, quên mật khẩu import thẳng ở page.tsx: GuestOnly không vẽ chúng ở server, tách chunk chỉ làm form hiện chậm
// Các trang tài khoản chỉ vẽ ở trình duyệt (đọc query, lưu trữ, cửa sổ đăng nhập); "ssr: false" phải khai báo trong module client
const loading = () => <PageSkeleton />;
export const ResetPasswordPage = dynamic(() => import("@/features/auth/pages/ResetPasswordPage"), { ssr: false, loading });
export const VerifyEmailPage = dynamic(() => import("@/features/auth/pages/VerifyEmailPage"), { ssr: false, loading });
export const UnsubscribePage = dynamic(() => import("@/features/marketing/UnsubscribePage"), { ssr: false, loading });
export const GithubCallbackPage = dynamic(() => import("@/features/auth/github/GithubCallbackPage"), { ssr: false, loading });
