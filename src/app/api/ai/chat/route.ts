import { NextResponse } from "next/server";
import { generateAiReply } from "@/lib/ai";
import { requireApiSession } from "@/lib/auth/rbac";

export async function POST(request: Request) {
  const authResult = await requireApiSession();
  if (!authResult.ok) {
    return authResult.response;
  }

  let body: { prompt?: unknown };
  try {
    body = (await request.json()) as { prompt?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return NextResponse.json(
      { error: "prompt must be a non-empty string" },
      { status: 400 }
    );
  }
  if (prompt.length > 4000) {
    return NextResponse.json(
      { error: "prompt must be at most 4000 characters" },
      { status: 400 }
    );
  }

  try {
    const result = await generateAiReply(prompt);
    return NextResponse.json({
      ok: true,
      text: result.text,
      model: result.response.modelId,
    });
  } catch (error) {
    const isProd = process.env.NODE_ENV === "production";
    const message =
      !isProd && error instanceof Error ? error.message : "AI generation failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
