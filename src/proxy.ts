import { auth } from "@/lib/auth/server";

export default auth.middleware({
  loginUrl: "/login",
  publicRoutes: [
    "/",
    "/login",
    "/services",
    "/business-management",
    "/development",
    "/portfolio",
    "/about",
    "/contact",
    "/robots.txt",
    "/sitemap.xml",
    "/api/enquiries",
    "/api/health",
    "/api/cron/automations",
    "/api/ai/models",
    "/api/ai/chat",
  ],
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)"],
};
