import type { AiMessage } from '../store/useSpaceStore';

// This file only calls OUR OWN server — it never talks to IBM directly.
// iam.cloud.ibm.com and watsonx.ai's endpoints reject direct browser
// requests (no CORS headers for arbitrary origins like localhost:5173).
// All watsonx logic lives server-side in server/src/services/watsonxService.ts
// and server/src/routes/watsonx.ts instead.
const SERVER_URL = 'http://localhost:3001';

export async function generateInsights(digest: string): Promise<string> {
  const res = await fetch(`${SERVER_URL}/api/insights`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ digest }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to generate insights (${res.status}): ${body}`);
  }

  const data = await res.json();
  return data.insights as string;
}

export async function sendChatMessage(
  digest: string,
  messages: AiMessage[],
): Promise<string> {
  const res = await fetch(`${SERVER_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ digest, messages }),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Failed to get chat response (${res.status}): ${body}`);
  }

  const data = await res.json();
  return data.response as string;
}