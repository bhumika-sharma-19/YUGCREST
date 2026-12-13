export type PortfolioCategory =
  | "Digital Marketing"
  | "Business Management"
  | "Technology & Development";

export interface PortfolioEntry {
  slug: string;
  index: string;
  name: string;
  category: PortfolioCategory;
  industry: string;
  status: "Live Platform" | "Client Blueprint";
  serviceKey: string;
  description: string;
  challenge: string;
  highlights: readonly string[];
  bestFor: string;
}

export const PORTFOLIO_ENTRIES: readonly PortfolioEntry[] = [
  {
    slug: "realty-meta-crm-funnel-blueprint",
    index: "01",
    name: "Real Estate Lead Generation & Site-Visit Funnel",
    category: "Digital Marketing",
    industry: "Real Estate & Property",
    status: "Client Blueprint",
    serviceKey: "digital-marketing",
    description:
      "A focused property campaign experience turning Meta and Google Search clicks into qualified site-visit requests with budget and location context.",
    challenge:
      "Paid traffic went to generic company homepages where serious homebuyers left before sharing unit preferences or callback timing.",
    highlights: [
      "Campaign-matched landing page built for fast mobile browsing",
      "Captures budget bracket, configuration & preferred callback channel",
      "Direct handoff into your sales desk follow-up queue",
    ],
    bestFor:
      "Property developers and channel partners growing consistent site visits across Indian cities.",
  },
  {
    slug: "yugcrest-connected-platform",
    index: "02",
    name: "YUGCREST Connected Website & Operations Portal",
    category: "Technology & Development",
    industry: "Business Software & Web",
    status: "Live Platform",
    serviceKey: "technology-development",
    description:
      "Our unified customer website and internal operations system linking incoming enquiries directly to client workspaces, milestones, and billing.",
    challenge:
      "Growing teams lose hours copying leads from website contact forms into spreadsheets, chat groups, and disconnected invoicing files.",
    highlights: [
      "Fast public website connected straight into live enquiry intake",
      "Structured workspaces for sales, marketing, delivery & finance",
      "Shared client timeline from first conversation to project sign-off",
    ],
    bestFor:
      "Growth-stage companies replacing patchwork spreadsheets with one tailored website and team portal.",
  },
  {
    slug: "multi-service-retainer-ops-blueprint",
    index: "03",
    name: "Multi-Service Retainer & ₹ Billing System",
    category: "Business Management",
    industry: "B2B & Service Businesses",
    status: "Client Blueprint",
    serviceKey: "business-management",
    description:
      "Structured client commercial operations keeping negotiated retainers, separate marketing budgets, onboarding tasks, and partial ₹ payments in sync.",
    challenge:
      "Custom service scopes, renewal schedules, and partial invoice balances lived across disconnected documents and manual follow-ups.",
    highlights: [
      "Per-client service scopes with separate retainers and ad budgets",
      "Clean proposal-to-contract transition with zero re-entry",
      "Partial ₹ payment tracking and automated onboarding checklists",
    ],
    bestFor:
      "Consultancies, service firms, and B2B teams managing ongoing client retainers and multi-step delivery.",
  },
  {
    slug: "clinic-seo-booking-blueprint",
    index: "04",
    name: "Healthcare Local Search & Patient Callback Flow",
    category: "Digital Marketing",
    industry: "Healthcare & Clinics",
    status: "Client Blueprint",
    serviceKey: "digital-marketing",
    description:
      "Local Google visibility and treatment-specific consultation flow helping neighbourhood patients compare care options and book callbacks easily.",
    challenge:
      "Patients searching on mobile struggled to understand treatment steps or know when the clinic desk would confirm an appointment.",
    highlights: [
      "Locality and treatment pages built for high-intent local search",
      "Clear doctor trust sections, FAQs & transparent next steps",
      "Front-desk callback requests organized by Phone or WhatsApp",
    ],
    bestFor:
      "Dental clinics, diagnostic centres, and specialty practices growing steady local patient enquiries.",
  },
] as const;
