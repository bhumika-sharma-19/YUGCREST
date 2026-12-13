import type { Metadata } from "next";
import { ServicePageView } from "@/components/public/service-page-view";
import { BUSINESS_MANAGEMENT_PAGE } from "@/lib/service-pages-data";

export const metadata: Metadata = {
  title: "Business Management Solutions",
  description:
    "Business growth strategy, CRM implementation, lead management, sales funnel optimization, reporting, and process automation by YUGCREST.",
};

export default function BusinessManagementPage() {
  return <ServicePageView data={BUSINESS_MANAGEMENT_PAGE} />;
}
