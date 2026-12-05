import { pageMetadata } from "@/shared/seo/metadata";
import { ChatbotPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/chatbot");

export default function Page() {
  return <ChatbotPage />;
}
