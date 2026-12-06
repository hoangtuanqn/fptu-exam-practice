"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "@/shared/router";
import { Loader2 } from "lucide-react";
import { referralApi, referralCodeStore } from "@/features/referral/referral.api";
import { authApi } from "@/features/auth/auth.api";
import { Button } from "@/shared/ui/Button";
import { FormError } from "@/shared/ui/Feedback";
import { Input, PasswordInput } from "@/shared/ui/Input";
import { useAuth } from "@/features/auth/AuthContext";
import { useToast } from "@/shared/context/ToastContext";
import { useApi } from "@/shared/hooks/useApi";
import { useSubmit } from "@/shared/hooks/useSubmit";
import { SocialLogin } from "@/features/auth/social/SocialLogin";
import { GiftCard } from "@/features/auth/components/GiftCard";
import { PasswordRules, passwordValid } from "@/features/auth/components/PasswordRules";
import { AuthLayout } from "./AuthLayout";
import { waitText, withoutWait } from "@/shared/api/errors";

export default function RegisterPage() {
  const { signIn } = useAuth();
  const toast = useToast();
  const { run, loading, error, fieldErrors, retryIn } = useSubmit("Chưa tạo được tài khoản, bạn thử lại nhé", ["fullName", "email", "password"]);
  const [form, setForm] = useState({ fullName: "", email: "", password: "" });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  // Mã giới thiệu từ ?ref=...: nhớ lại (đi vòng qua trang khác rồi đăng ký vẫn được tính) và hiện lời mời nếu mã hợp lệ
  const [params] = useSearchParams();
  const [invite, setInvite] = useState<{ bonus: number } | null>(null);
  const refParam = params.get("ref")?.trim().toUpperCase();
  useEffect(() => {
    if (refParam && /^[A-Z0-9]{4,12}$/.test(refParam)) referralCodeStore.set(refParam);
    const code = referralCodeStore.get();
    if (!code) return;
    let cancelled = false;
    referralApi
      .publicInfo(code)
      .then((r) => !cancelled && r.valid && setInvite({ bonus: r.bonus }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refParam]);

  // Quà đăng ký (admin cấu hình): cho người xem thấy giá trị trước khi điền form. Không có quà hoặc đã có lời mời giới thiệu thì thôi.
  const signupCredit = useApi(() => authApi.signupBonus(), []).data?.credit ?? 0;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { fullName, email, password } = form;
      signIn(await authApi.register({ fullName, email, password, referralCode: referralCodeStore.get() ?? undefined }));
      referralCodeStore.clear();
      toast.success("Đăng ký thành công. Hãy kiểm tra email để xác minh tài khoản.");
    });
  };

  return (
    <AuthLayout title="Tạo tài khoản" subtitle="Điền 3 ô là xong. Dùng email để đăng nhập sau này.">
      <SocialLogin verb="Đăng ký" />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FormError message={retryIn > 0 ? withoutWait(error) : error} />
        {invite && invite.bonus > 0 ? (
          <GiftCard eyebrow="Bạn bè mời bạn" amount={invite.bonus} caption="Đăng ký xong là nhận ngay, dùng để lấy đề đầu tiên." />
        ) : (
          signupCredit > 0 && <GiftCard eyebrow="Quà đăng ký lần đầu" amount={signupCredit} caption="Nhận ngay khi tạo tài khoản, dùng để lấy đề đầu tiên." />
        )}
        <Input
          label="Họ và tên"
          autoComplete="name"
          autoFocus
          value={form.fullName}
          onChange={set("fullName")}
          error={fieldErrors.fullName}
        />
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          value={form.email}
          onChange={set("email")}
          error={fieldErrors.email}
          placeholder="ban@example.com"
        />
        <PasswordInput
          label="Mật khẩu"
          autoComplete="new-password"
          value={form.password}
          onChange={set("password")}
          error={fieldErrors.password}
        />
        <PasswordRules password={form.password} />
        <Button
          variant="primary"
          type="submit"
          disabled={loading || retryIn > 0 || !form.fullName || !form.email || !passwordValid(form.password)}
          className="w-full !py-2.5"
        >
          {loading && <Loader2 size={16} className="animate-spin" />}
          {retryIn > 0 ? `Thử lại sau ${waitText(retryIn)}` : "Đăng ký"}
        </Button>
      </form>

      <p className="mt-4 text-center text-xs text-slate-500">
        Khi đăng ký, bạn đồng ý với{" "}
        <Link to="/dieu-khoan" className="font-medium text-brand-700 hover:underline">
          Điều khoản
        </Link>{" "}
        và{" "}
        <Link to="/bao-mat" className="font-medium text-brand-700 hover:underline">
          Chính sách bảo mật
        </Link>
        .
      </p>

      <p className="mt-6 text-center text-sm text-slate-500">
        Đã có tài khoản?{" "}
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Đăng nhập
        </Link>
      </p>
    </AuthLayout>
  );
}
