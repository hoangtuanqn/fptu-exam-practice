import { pageMetadata } from "@/shared/seo/metadata";
import { CrawlJobsPage } from "@/app/admin/adminPages";

export const metadata = pageMetadata("/admin/crawl-jobs");

export default function Page() {
  return <CrawlJobsPage />;
}
