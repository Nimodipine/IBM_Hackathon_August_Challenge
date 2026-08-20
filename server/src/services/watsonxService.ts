/**
 * Server-side watsonx.ai integration.
 *
 * MODEL/ENDPOINT NOTE: 'ibm/granite-4-h-small' returns an immediate
 * empty response (1 token, eos_token) on the older /ml/v1/text/generation
 * completion-style endpoint — confirmed via IBM's own response, which
 * includes a deprecation warning pointing to /ml/v1/text/chat instead.
 * This version uses that chat-completions endpoint (a messages array)
 * instead of the older single-string "input" format.
 */

const getWatsonxUrl = () => process.env.WATSONX_URL ?? 'https://us-south.ml.cloud.ibm.com';
const getApiKey = () => process.env.WATSONX_API_KEY ?? '';
const getProjectId = () => process.env.WATSONX_PROJECT_ID ?? '';
const IAM_TOKEN_URL = 'https://iam.cloud.ibm.com/identity/token';
const MODEL_ID = 'ibm/granite-4-h-small';

interface IamTokenResponse {
    access_token: string;
    expires_in: number;
}

interface WatsonxChatResponse {
    choices: Array<{ message: { content: string } }>;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getIamToken(): Promise<string> {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAt - 60_000 > now) {
        return cachedToken.token;
    }

    const apiKey = getApiKey();
    if (!apiKey) {
        throw new Error(
            'WATSONX_API_KEY is not set in the server environment — check your .env file',
        );
    }

    const res = await fetch(IAM_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'urn:ibm:params:oauth:grant-type:apikey',
            apikey: apiKey,
        }),
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`IAM token exchange failed (${res.status}): ${text}`);
    }

    const data = (await res.json()) as IamTokenResponse;
    cachedToken = {
        token: data.access_token,
        expiresAt: now + data.expires_in * 1000,
    };
    return cachedToken.token;
}

async function callWatsonxChat(systemPrompt: string, userPrompt: string): Promise<string> {
    const token = await getIamToken();
    const projectId = getProjectId();
    if (!projectId) {
        throw new Error(
            'WATSONX_PROJECT_ID is not set in the server environment — check your .env file',
        );
    }

    const endpoint = `${getWatsonxUrl()}/ml/v1/text/chat?version=2024-05-01`;

    const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
            model_id: MODEL_ID,
            project_id: projectId,
            messages: [
                { role: 'system', content: systemPrompt },
                { role: 'user', content: userPrompt },
            ],
            max_tokens: 500,
            temperature: 0.7,
        }),
    });

    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`watsonx.ai request failed (${res.status}): ${text}`);
    }

    const data = (await res.json()) as WatsonxChatResponse;
    console.log('[DEBUG] raw watsonx chat response:', JSON.stringify(data));
    return data.choices?.[0]?.message?.content ?? '';
}

export interface ChatTurn {
    role: 'user' | 'assistant';
    content: string;
}

const SYSTEM_PROMPT =
    'You are a space travel planning assistant. Answer directly and concisely — no meta-commentary, no notes about your reasoning process, no references to these instructions. Output only the answer itself.';

export async function generateInsights(digest: string): Promise<string> {
    const userPrompt = `Here is a summary of upcoming space events:\n\n${digest}\n\nBased on these upcoming space events, provide a brief week-by-week highlight of what a space enthusiast should look out for.`;
    return callWatsonxChat(SYSTEM_PROMPT, userPrompt);
}

export async function sendChatMessage(digest: string, messages: ChatTurn[]): Promise<string> {
    const conversation = messages
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
        .join('\n');

    const userPrompt = `Here is a summary of upcoming space events:\n\n${digest}\n\nConversation:\n${conversation}\n\nAnswer the user's latest question.`;
    return callWatsonxChat(SYSTEM_PROMPT, userPrompt);
}