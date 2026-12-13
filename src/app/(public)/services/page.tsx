import type { Metadata } from "next";
import { ServicePageView } from "@/components/public/service-page-view";
import { DIGITAL_MARKETING_PAGE } from "@/lib/service-pages-data";

export const metadata: Metadata = {
  title: "Digital Marketing",
  description:
    "Meta Ads, Google Ads, SEO, social media, content marketing, CRO, and conversion tracking by YUGCREST.",
};

export default function DigitalMarketingPage() {
  return <ServicePageView data={DIGITAL_MARKETING_PAGE} />;
}
