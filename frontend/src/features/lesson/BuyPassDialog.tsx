import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { useAuth } from "@/features/auth/AuthContext";
import { depositLink } from "@/features/explanation/depositLink";
import { errorMessage } from "@/shared/api/errors";
import { Button, buttonClass } from "@/shared/ui/Button";
import { ChargeSummary } from "@/shared/ui/ChargeSummary";
import { FormError } from "@/shared/ui/Feedback";
import { Modal, ModalActions, ModalTitle } from "@/shared/ui/Modal";
import { formatCredit, formatDate } from "@/shared/utils/formatters";
import { lessonApi, type LessonPass } from "./lesson.api";

// Xác nhận mở khoá một môn: số tiền trừ, số dư còn lại, hạn dùng. Chưa đăng nhập thì dẫn đi đăng nhập, thiếu credit thì dẫn đi nạp.
export function BuyPassDialog({ code, pass, onClose, onBought }: { code: string; pass: LessonPass; onClose: () => void; onBought: () => void }) {
  const { user, setUser } = useAuth();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const balance = user?.balance ?? 0;
  const short = balance < pass.price;
  const base = pass.expiresAt ? new Date(pass.expiresAt) : new Date();
  const until = new Date(base.getTime() + pass.days * 86_400_000).toISOString();

  const buy = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await lessonApi.purchase(code, pass.price);
      if (user) setUser({ ...user, balance: result.balanceAfter });
      onBought();
      onClose();
    } catch (err) {
      setError(errorMessage(err, "Chưa mở khoá được, bạn thử lại nhé"));
      setBusy(false);
    }
  };

  return (
    <Modal onClose={busy ? undefined : onClose}>
      <ModalTitle icon={BookOpen}>Mở khoá Bí Kíp FE môn {code}</ModalTitle>
      <ul className="md-body-medium mt-3 space-y-1.5 text-on-surface-variant">
        <li>
          Học mọi chương đã có của môn này trong <b className="text-on-surface">{pass.days} ngày</b>, đến <b className="text-on-surface">{formatDate(until)}</b>.
        </li>
        <li>Trả một lần, không tự gia hạn. Hết hạn muốn học tiếp thì mua lại. Gói Pro không bao gồm Bí Kíp FE.</li>
      </ul>
      {user && (
        <div className="mt-4">
          <ChargeSummary amount={pass.price} balance={balance} />
        </div>
      )}
      {error && (
        <div className="mt-3">
          <FormError message={error} />
        </div>
      )}
      <ModalActions>
        <Button grow onClick={onClose} disabled={busy}>
          Để sau
        </Button>
        {!user ? (
          <Link to="/login" state={{ from: location.pathname }} className={buttonClass({ variant: "filled", grow: true })}>
            Đăng nhập để mở khoá
          </Link>
        ) : short ? (
          <Link to={depositLink(pass.price - balance, location.pathname)} className={buttonClass({ variant: "filled", grow: true })}>
            Nạp thêm {formatCredit(pass.price - balance)}
          </Link>
        ) : (
          <Button variant="filled" grow onClick={() => void buy()} disabled={busy}>
            {busy ? "Đang mở khoá…" : `Trả ${formatCredit(pass.price)}`}
          </Button>
        )}
      </ModalActions>
    </Modal>
  );
}
