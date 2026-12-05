"use client";

import dynamic from "next/dynamic";
import { PageSkeleton } from "@/shared/ui/Skeleton";

// Các trang tài khoản chỉ vẽ ở trình duyệt (đọc query, lưu trữ, cửa sổ đăng nhập); "ssr: false" phải khai báo trong module client
const loading = () => <PageSkeleton />;
export const LoginPage = dynamic(() => import("@/features/auth/pages/LoginPage"), { ssr: false, loading });
export const RegisterPage = dynamic(() => import("@/features/auth/pages/RegisterPage"), { ssr: false, loading });
export const ForgotPasswordPage = dynamic(() => import("@/features/auth/pages/ForgotPasswordPage"), { ssr: false, loading });
export const ResetPasswordPage = dynamic(() => import("@/features/auth/pages/ResetPasswordPage"), { ssr: false, loading });
export const VerifyEmailPage = dynamic(() => import("@/features/auth/pages/VerifyEmailPage"), { ssr: false, loading });
export const UnsubscribePage = dynamic(() => import("@/features/marketing/UnsubscribePage"), { ssr: false, loading });
export const GithubCallbackPage = dynamic(() => import("@/features/auth/github/GithubCallbackPage"), { ssr: false, loading });
