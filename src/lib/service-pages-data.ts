export interface ServiceCapability {
  title: string;
  summary: string;
  points: readonly string[];
}

export interface ServiceDeliverableGroup {
  group: string;
  items: readonly string[];
}

export interface ServiceFaq {
  question: string;
  answer: string;
}

export interface ServicePageData {
  slug: string;
  pillarLabel: string;
  title: string;
  intro: string;
  ctaServiceKey: string;
  capabilities: readonly ServiceCapability[];
  deliverables: readonly ServiceDeliverableGroup[];
  faqs: readonly ServiceFaq[];
}

export const DIGITAL_MARKETING_PAGE: ServicePageData = {
  slug: "/services",
  pillarLabel: "Digital Marketing",
  title: "Digital Marketing That Brings Genuine Enquiries",
  intro:
    "Targeted Meta and Google campaigns, search visibility, creative production, and conversion tracking built to bring qualified leads straight into your sales pipeline.",
  ctaServiceKey: "digital-marketing",
  capabilities: [
    {
      title: "Meta & Google Paid Ads",
      summary:
        "Structured paid campaigns designed for buyer intent rather than empty clicks.",
      points: [
        "Audience targeting & search keyword planning",
        "Ad copywriting & creative direction",
        "Dedicated high-converting landing pages",
      ],
    },
    {
      title: "Technical & Local SEO",
      summary:
        "Search-ready pages and local visibility that build steady organic demand.",
      points: [
        "On-page structure & local keyword mapping",
        "Service-page content architecture",
        "Monthly search & content roadmap",
      ],
    },
    {
      title: "Social Media & Creative Design",
      summary:
        "Consistent visual communication that builds trust during buyer evaluation.",
      points: [
        "Monthly content calendars & creative briefs",
        "Campaign visuals tailored for Indian audiences",
        "Brand-consistent messaging across channels",
      ],
    },
    {
      title: "Conversion Tracking & Reporting",
      summary:
        "Clear tracking tied to real enquiries, with ad spend kept separate from our fee.",
      points: [
        "Pixel, Conversion API & Google Tag setup",
        "Dated lead, cost-per-lead & click tracking",
        "100% separation between media budget & retainers",
      ],
    },
  ],
  deliverables: [
    {
      group: "Paid Acquisition",
      items: [
        "Meta & Google Search campaign setup and ongoing optimization",
        "Pixel, Conversion API & form/call conversion tracking",
        "Dated performance logs (impressions, clicks, CPC, CTR, CPL)",
      ],
    },
    {
      group: "SEO, Content & Conversion",
      items: [
        "On-page SEO hygiene & service-page keyword targeting",
        "Monthly content & creative production schedules",
        "Landing page copy & conversion rate improvements",
      ],
    },
  ],
  faqs: [
    {
      question: "Is my Meta or Google ad budget included in the agency fee?",
      answer:
        "No. Your advertising budget is paid directly to the ad platform and tracked separately from YUGCREST service retainers so your service fees and media spend stay completely transparent.",
    },
    {
      question: "Can I combine Digital Marketing with landing page or CRM work?",
      answer:
        "Yes. You can engage individual services—such as Meta Ads Management, SEO Management, or Website Maintenance—under one client account with separate clear deliverables.",
    },
    {
      question: "How do you track campaign performance?",
      answer:
        "Each campaign maintains dated performance records (impressions, reach, clicks, CPC, CTR, leads, CPL, and conversions) tied to the exact platform and reporting period.",
    },
  ],
};

export const BUSINESS_MANAGEMENT_PAGE: ServicePageData = {
  slug: "/business-management",
  pillarLabel: "Business Management Solutions",
  title: "CRM, Lead Pipelines & Operations Built for Growing Teams",
  intro:
    "Replace scattered spreadsheets and missed WhatsApp follow-ups with structured CRM pipelines, clear commercial workflows, and automated operational reporting.",
  ctaServiceKey: "business-management",
  capabilities: [
    {
      title: "CRM & Lead Pipeline Setup",
      summary:
        "Track every incoming enquiry from first contact through conversion without losing context.",
      points: [
        "Clear pipeline stages & owner assignment",
        "Structured follow-up history & reminders",
        "Qualification criteria & lost-reason tracking",
      ],
    },
    {
      title: "Sales Funnel & Intake Design",
      summary:
        "Turn website visitors into organized enquiries ready for timely team callbacks.",
      points: [
        "Website forms connected straight to CRM",
        "Routing for Email, Phone & WhatsApp calls",
        "Faster response & qualification workflows",
      ],
    },
    {
      title: "Proposals, Contracts & ₹ Billing",
      summary:
        "Keep agreed scopes, client-specific pricing, and invoice balances aligned cleanly.",
      points: [
        "Multi-service retainer & custom pricing setup",
        "Structured proposal-to-contract handoffs",
        "Clear invoice & partial payment tracking",
      ],
    },
    {
      title: "Process Automation & Reporting",
      summary:
        "Eliminate manual copy-paste work with automated team updates and live visibility.",
      points: [
        "Client onboarding task checklists",
        "Internal team notifications & reminders",
        "Departmental KPI & operational reporting",
      ],
    },
  ],
  deliverables: [
    {
      group: "CRM & Sales Operations",
      items: [
        "Lead pipeline stages (Enquiry → Contacted → Qualified → Proposal → Won/Lost)",
        "Sales follow-up cadence & qualification playbooks",
        "Proposal & contract handoff workflow into client records",
      ],
    },
    {
      group: "Automation & Reporting",
      items: [
        "Enquiry-to-CRM capture and team notification workflows",
        "Client onboarding task templates & milestone checklists",
        "Operational dashboard setup & quarterly process reviews",
      ],
    },
  ],
  faqs: [
    {
      question: "Do we need custom software to improve our CRM and processes?",
      answer:
        "Not always. We first design clean pipeline stages, ownership rules, and reporting cadences—then implement them in your existing CRM or a custom internal portal depending on your workflow.",
    },
    {
      question: "How does Business Management connect with Digital Marketing?",
      answer:
        "Marketing drives enquiries; Business Management ensures every enquiry is qualified, followed up on schedule, converted with clear commercial scope, and tracked accurately.",
    },
    {
      question: "Can you support ongoing consulting after setup?",
      answer:
        "Yes. We offer both one-time implementation engagements and monthly operations consulting retainers.",
    },
  ],
};

export const TECHNOLOGY_DEVELOPMENT_PAGE: ServicePageData = {
  slug: "/development",
  pillarLabel: "Technology & Development",
  title: "Fast Business Websites, Custom Portals & Reliable Automation",
  intro:
    "We design and build high-speed business websites, campaign landing pages, custom web applications, e-commerce stores, tool integrations, and ongoing maintenance.",
  ctaServiceKey: "technology-development",
  capabilities: [
    {
      title: "Business Websites & Landing Pages",
      summary:
        "Fast, mobile-first websites engineered for search visibility and higher conversion rates.",
      points: [
        "Custom brand design without bloated templates",
        "Campaign landing pages built to launch quickly",
        "Clean mobile responsiveness & fast page loads",
      ],
    },
    {
      title: "Custom Web Apps & Team Portals",
      summary:
        "Tailored internal tools, client portals, and dashboards built around your exact workflow.",
      points: [
        "Role-based team & client access permissions",
        "Structured business data & approval flows",
        "Clean interfaces teams enjoy using daily",
      ],
    },
    {
      title: "E-Commerce & Digital Platforms",
      summary:
        "Dependable online storefronts and product platforms ready to grow with your catalog.",
      points: [
        "Smooth catalog, cart & checkout experiences",
        "Order & customer record synchronization",
        "Payment gateway & notification setup",
      ],
    },
    {
      title: "Integrations, Automation & Care",
      summary:
        "Connect your website, CRM, and billing tools with ongoing reliability support.",
      points: [
        "Form-to-CRM & WhatsApp/email integrations",
        "Automated workflows removing manual entry",
        "Monthly maintenance, updates & monitoring",
      ],
    },
  ],
  deliverables: [
    {
      group: "Websites, Portals & Storefronts",
      items: [
        "Search-friendly business websites & campaign landing pages",
        "Custom web applications, dashboards & internal team portals",
        "E-commerce storefronts & custom product platforms",
      ],
    },
    {
      group: "Integrations, Reliability & Support",
      items: [
        "Structured business databases & clean enquiry routing",
        "Third-party tool integrations & workflow automation",
        "Ongoing maintenance, updates & reliability monitoring",
      ],
    },
  ],
  faqs: [
    {
      question: "What types of websites and software does YUGCREST build?",
      answer:
        "We build fast business websites, high-converting campaign landing pages, e-commerce platforms, custom client or team portals, and workflow integrations tailored to how your business operates.",
    },
    {
      question: "Do you offer ongoing website or application maintenance?",
      answer:
        "Yes. Website and application maintenance can be engaged as an ongoing monthly retainer separate from one-time build projects.",
    },
    {
      question: "Will we understand and own what is built for us?",
      answer:
        "Yes. We deliver clean, organized builds with clear documentation, proper access ownership, and straightforward handover.",
    },
  ],
};
