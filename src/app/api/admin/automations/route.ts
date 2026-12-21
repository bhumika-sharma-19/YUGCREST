import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission, requireApiPermission } from "@/lib/auth/rbac";
import {
  AUTOMATION_RULE_KEYS,
  getAutomationsOverview,
  getWorkflowEngineOverview,
  runAutomationRule,
  updateWorkflowRuleConfig,
} from "@/lib/automations/service";
import { retryWorkflowExecution } from "@/lib/workflows/engine";
import {
  isSignedContractRequiredForProject,
  updateAgencySetting,
} from "@/lib/workflows/settings";
import { parseInput } from "@/lib/validation";

const postSchema = z.union([
  z.object({
    ruleKey: z.enum(["all", ...AUTOMATION_RULE_KEYS]),
  }),
  z.object({
    action: z.literal("retry_execution"),
    executionId: z.string().trim().min(1),
  }),
]);

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_rule"),
    ruleId: z.string().trim().min(1),
    isEnabled: z.boolean().optional(),
    conditions: z.record(z.string(), z.unknown()).optional(),
    notificationConfig: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    action: z.literal("set_contract_prereq"),
    requireSignedContract: z.boolean(),
  }),
]);

export async function GET() {
  await connection();
  const authResult = await requireApiPermission("automations.read");
  if (!authResult.ok) return authResult.response;

  const [overview, workflowEngine, requireSignedContract] = await Promise.all([
    getAutomationsOverview(),
    getWorkflowEngineOverview(),
    isSignedContractRequiredForProject(),
  ]);

  return NextResponse.json({
    ok: true,
    overview,
    workflowEngine,
    requireSignedContract,
  });
}

export async function POST(request: Request) {
  await connection();
  const authResult = await requireApiPermission("automations.manage");
  if (!authResult.ok) return authResult.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(postSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    if ("action" in parsed.data && parsed.data.action === "retry_execution") {
      const outcome = await retryWorkflowExecution(
        parsed.data.executionId,
        authResult.context,
        ipAddress
      );
      const [overview, workflowEngine] = await Promise.all([
        getAutomationsOverview(),
        getWorkflowEngineOverview(),
      ]);
      return NextResponse.json({ ok: true, outcome, overview, workflowEngine });
    }

    const results = await runAutomationRule(
      (parsed.data as { ruleKey: "all" | (typeof AUTOMATION_RULE_KEYS)[number] }).ruleKey,
      authResult.context.user.id,
      { ipAddress }
    );
    const [overview, workflowEngine] = await Promise.all([
      getAutomationsOverview(),
      getWorkflowEngineOverview(),
    ]);

    return NextResponse.json({ ok: true, results, overview, workflowEngine });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/not found/i.test(message)) {
      return NextResponse.json({ ok: false, error: message }, { status: 404 });
    }
    if (/disabled|cannot retry|already succeeded/i.test(message)) {
      return NextResponse.json({ ok: false, error: message }, { status: 400 });
    }
    console.error("Automation execution failed:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          process.env.NODE_ENV === "production"
            ? "Automation execution failed."
            : message || "Automation execution failed.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  await connection();
  const authResult = await requireApiPermission("automations.manage");
  if (!authResult.ok) return authResult.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  const parsed = parseInput(patchSchema, body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: parsed.error, fieldErrors: parsed.fieldErrors },
      { status: 400 }
    );
  }

  const ipAddress =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

  try {
    if (parsed.data.action === "set_contract_prereq") {
      if (!hasPermission(authResult.context, "settings.manage")) {
        return NextResponse.json(
          {
            ok: false,
            error: "Forbidden: missing permission 'settings.manage'",
          },
          { status: 403 }
        );
      }
      await updateAgencySetting(
        "require_signed_contract_for_project",
        { enabled: parsed.data.requireSignedContract },
        authResult.context.user.id,
        ipAddress
      );
      const requireSignedContract = await isSignedContractRequiredForProject();
      return NextResponse.json({ ok: true, requireSignedContract });
    }

    const updatedRule = await updateWorkflowRuleConfig(
      parsed.data.ruleId,
      {
        isEnabled: parsed.data.isEnabled,
        conditions: parsed.data.conditions,
        notificationConfig: parsed.data.notificationConfig,
      },
      authResult.context.user.id,
      ipAddress
    );
    const workflowEngine = await getWorkflowEngineOverview();
    return NextResponse.json({ ok: true, updatedRule, workflowEngine });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (/not found/i.test(message)) {
      return NextResponse.json({ ok: false, error: message }, { status: 404 });
    }
    console.error("Failed to update workflow setting:", error);
    return NextResponse.json(
      {
        ok: false,
        error:
          process.env.NODE_ENV === "production"
            ? "Failed to update workflow setting."
            : message || "Failed to update workflow setting.",
      },
      { status: 500 }
    );
  }
}
