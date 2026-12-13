import { NextResponse } from "next/server";
import { createWebsiteEnquiry } from "@/lib/enquiries/create-enquiry";
import { checkEnquiryRateLimit } from "@/lib/enquiries/rate-limit";
import { createEnquirySchema } from "@/lib/enquiries/schema";
import { parseInput } from "@/lib/validation";

function extractClientIp(request: Request): string | undefined {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp.slice(0, 45);
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  const firstHop = forwardedFor?.split(",")[0]?.trim();
  return firstHop ? firstHop.slice(0, 45) : undefined;
}

export async function POST(request: Request) {
  const ipAddress = extractClientIp(request);
  const rateLimit = checkEnquiryRateLimit(ipAddress ?? "anonymous");

  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Too many enquiry attempts. Please wait a few minutes before trying again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(createEnquirySchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error,
        fieldErrors: parsed.fieldErrors,
      },
      { status: 400 }
    );
  }

  if (parsed.data.website && parsed.data.website.trim().length > 0) {
    return NextResponse.json(
      { ok: false, error: "Invalid request payload" },
      { status: 400 }
    );
  }

  try {
    const result = await createWebsiteEnquiry(parsed.data, ipAddress);
    return NextResponse.json(
      {
        ok: true,
        referenceCode: result.leadCode,
      },
      { status: result.deduplicated ? 200 : 201 }
    );
  } catch (error) {
    console.error("Failed to create website enquiry:", error);
    return NextResponse.json(
      {
        ok: false,
        error: "Unable to submit your enquiry right now. Please try again.",
      },
      { status: 500 }
    );
  }
}
