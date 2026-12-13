import type { Metadata } from "next";
import { ServicePageView } from "@/components/public/service-page-view";
import { TECHNOLOGY_DEVELOPMENT_PAGE } from "@/lib/service-pages-data";

export const metadata: Metadata = {
  title: "Technology & Development",
  description:
    "Business websites, landing pages, web apps, mobile apps, e-commerce, SaaS products, custom software, API integration, and maintenance by YUGCREST.",
};

export default function DevelopmentPage() {
  return <ServicePageView data={TECHNOLOGY_DEVELOPMENT_PAGE} />;
}
