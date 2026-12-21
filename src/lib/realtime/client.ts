"use client";

import {
  createRealtimeClient,
  type RealtimeClient,
} from "@neon/realtime/client";

let sharedClient: RealtimeClient | null = null;
let sharedUrl: string | null = null;

/**
 * Returns the browser's shared Neon Realtime WebSocket client for the given endpoint URL.
 * All live subscriptions multiplex over this single connection.
 */
export function getRealtimeClient(url: string): RealtimeClient {
  if (sharedClient && sharedUrl === url) {
    return sharedClient;
  }

  if (sharedClient) {
    sharedClient.close();
  }

  sharedClient = createRealtimeClient({ url });
  sharedUrl = url;
  return sharedClient;
}
