import { createNeon, type NeonChatModelId } from "@neon/ai-sdk-provider";
import { generateText } from "ai";
import { getAiGatewayEnv } from "@/lib/env";

export interface GatewayModelSummary {
  id: string;
  name?: string;
  owned_by?: string;
  enabled?: boolean;
  unavailable_reason?: string;
}

function getNeonProvider() {
  const { apiKey, baseUrl } = getAiGatewayEnv();
  return createNeon({
    apiKey,
    baseURL: baseUrl,
  });
}

/**
 * Queries the branch's AI Gateway /v1/models endpoint to discover available models.
 */
export async function listAiGatewayModels(): Promise<{
  status: number;
  models: GatewayModelSummary[];
}> {
  const { apiKey, baseUrl } = getAiGatewayEnv();
  const response = await fetch(`${baseUrl}/v1/models`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    cache: "no-store",
  });

  const payload = (await response.json()) as { data?: GatewayModelSummary[] };
  return {
    status: response.status,
    models: Array.isArray(payload.data) ? payload.data : [],
  };
}

/**
 * Generates a text response through Neon AI Gateway using @neon/ai-sdk-provider.
 */
export async function generateAiReply(
  prompt: string,
  modelId: NeonChatModelId = "gpt-5-mini"
) {
  const provider = getNeonProvider();
  return generateText({
    model: provider(modelId),
    prompt,
  });
}
