"use client";

import { useEffect } from "react";
import { useNavigate, useParams } from "@/shared/router";

// Trang "Xem đề" đã gỡ: liên kết cũ đưa sang trang xem trước, ?q=34 vẫn mở đúng câu
export function OldViewRedirect() {
  const { examId } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const question = params.get("q");
    if (question) {
      params.set("target", question);
      params.delete("q");
    }
    const query = params.toString();
    navigate(`/exam/${examId}/preview${query ? `?${query}` : ""}`, { replace: true });
  }, [examId, navigate]);
  return null;
}
