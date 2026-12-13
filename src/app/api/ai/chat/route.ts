import { NextResponse } from "next/server";
import { generateAiReply } from "@/lib/ai";
import { auth } from "@/lib/auth/server";

export async function POST(request: Request) {
  const { data: session } = await auth.getSession();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

  try {
    const result = await generateAiReply(prompt);
    return NextResponse.json({
      ok: true,
      text: result.text,
      model: result.response.modelId,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "AI generation failed";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
