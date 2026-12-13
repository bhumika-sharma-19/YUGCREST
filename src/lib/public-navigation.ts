export interface PublicNavChildItem {
  label: string;
  description: string;
  href: string;
}

export interface PublicNavItem {
  label: string;
  href: string;
  activeMatchPrefixes?: readonly string[];
  children?: readonly PublicNavChildItem[];
}

export const PUBLIC_NAV_ITEMS: readonly PublicNavItem[] = [
  { label: "Home", href: "/" },
  {
    label: "Services",
    href: "/services",
    activeMatchPrefixes: ["/services", "/development"],
    children: [
      {
        label: "Digital Marketing",
        description: "Performance ads, SEO, creative & analytics",
        href: "/services",
      },
      {
        label: "Technology & Development",
        description: "Websites, custom web apps & integrations",
        href: "/development",
      },
    ],
  },
  { label: "Solutions", href: "/business-management" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;

export const PUBLIC_PILLAR_LINKS = [
  { label: "Digital Marketing", href: "/services" },
  { label: "Technology & Development", href: "/development" },
  { label: "Business Management Solutions", href: "/business-management" },
] as const;

export const PUBLIC_COMPANY_LINKS = [
  { label: "Home", href: "/" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
] as const;

export const PUBLIC_PRIMARY_CTA = {
  label: "Book a Consultation",
  href: "/contact",
} as const;

export const YUGCREST_BRAND = {
  name: "YUGCREST",
  tagline: "Digital Growth, Business Management & Technology Solutions",
  motto: "One Platform to Acquire, Manage, Deliver, Measure, and Grow.",
  market: "India",
} as const;
