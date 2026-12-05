"use client";

import dynamic from "next/dynamic";
import { PageSkeleton } from "@/shared/ui/Skeleton";

// Các trang riêng tư (và trang đọc query của một đề) chỉ vẽ ở trình duyệt; "ssr: false" phải khai báo trong module client
const loading = () => <PageSkeleton />;
export const ExamPreviewPage = dynamic(() => import("@/features/exam-preview/ExamPreviewPage"), { ssr: false, loading });
export const ExamTrialPage = dynamic(() => import("@/features/exam-store/ExamTrialPage"), { ssr: false, loading });
export const AttemptReviewPage = dynamic(() => import("@/features/history/pages/AttemptReviewPage"), { ssr: false, loading });
export const FlashcardSubjectPage = dynamic(() => import("@/features/flashcard/FlashcardSubjectPage"), { ssr: false, loading });
export const LessonPage = dynamic(() => import("@/features/lesson/LessonPage"), { ssr: false, loading });
export const LessonPracticePage = dynamic(() => import("@/features/lesson/LessonPracticePage"), { ssr: false, loading });
export const PublicDepositPage = dynamic(() => import("@/features/account/pages/PublicDepositPage"), { ssr: false, loading });
export const OverviewPage = dynamic(() => import("@/features/account/pages/OverviewPage"), { ssr: false, loading });
export const AttemptsPage = dynamic(() => import("@/features/history/pages/AttemptsPage"), { ssr: false, loading });
export const AttemptDetailPage = dynamic(() => import("@/features/history/pages/AttemptDetailPage"), { ssr: false, loading });
export const DepositPage = dynamic(() => import("@/features/account/pages/DepositPage"), { ssr: false, loading });
export const ExamStorePage = dynamic(() => import("@/features/exam-store/ExamStorePage"), { ssr: false, loading });
export const FrequentPage = dynamic(() => import("@/features/frequent/FrequentPage"), { ssr: false, loading });
export const MaterialsPage = dynamic(() => import("@/features/materials/MaterialsPage"), { ssr: false, loading });
export const MaterialResultPage = dynamic(() => import("@/features/materials/MaterialResultPage"), { ssr: false, loading });
export const ReviewPage = dynamic(() => import("@/features/review/ReviewPage"), { ssr: false, loading });
export const ReviewPracticePage = dynamic(() => import("@/features/review/ReviewPracticePage"), { ssr: false, loading });
export const SavedPage = dynamic(() => import("@/features/saved/SavedPage"), { ssr: false, loading });
export const MyReportsPage = dynamic(() => import("@/features/account/pages/MyReportsPage"), { ssr: false, loading });
export const ContributePage = dynamic(() => import("@/features/exam-contribution/ContributePage"), { ssr: false, loading });
export const GradesPage = dynamic(() => import("@/features/grade/GradesPage"), { ssr: false, loading });
export const ReferralPage = dynamic(() => import("@/features/account/pages/ReferralPage"), { ssr: false, loading });
export const GiftCodePage = dynamic(() => import("@/features/account/pages/GiftCodePage"), { ssr: false, loading });
export const TransactionsPage = dynamic(() => import("@/features/account/pages/TransactionsPage"), { ssr: false, loading });
export const ClaimTurnPage = dynamic(() => import("@/features/link-reward/ClaimTurnPage"), { ssr: false, loading });
export const CourseraPage = dynamic(() => import("@/features/coursera/CourseraPage"), { ssr: false, loading });
export const ProfilePage = dynamic(() => import("@/features/account/pages/ProfilePage"), { ssr: false, loading });
export const BadgesPage = dynamic(() => import("@/features/badges/BadgesPage"), { ssr: false, loading });
export const NotificationsPage = dynamic(() => import("@/features/notifications/NotificationsPage"), { ssr: false, loading });
// Thư viện thành phần M3 (chỉ khi chạy npm run dev)
export const M3Gallery = process.env.NODE_ENV === "development" ? dynamic(() => import("@/features/design-system/M3Gallery"), { ssr: false }) : () => null;
