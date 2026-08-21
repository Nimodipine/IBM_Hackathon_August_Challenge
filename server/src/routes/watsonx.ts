import { Router, Request, Response } from 'express';
import {
    generateInsights,
    sendChatMessage,
    generateSpaceWeatherAdvisory,
    generateTravelRecommendation,
    ChatTurn,
} from '../services/watsonxService';
import { fetchDonkiEvents } from '../adapters/donki';

const router = Router();

// FIX: the digest sent to the AI only covers whatever date range the user
// currently has selected (typically 3-6 months) — so broad questions like
// "is there a CME in 2026" got a generic "I don't have that information"
// answer, since no matching data was ever in the prompt. This caches a
// full-current-year DONKI summary (real NASA data — solar flares, CMEs,
// geomagnetic storms) and includes it alongside the digest so year-level
// questions have real grounding data to answer from, regardless of the
// user's currently selected window.
let cachedYearSummary: { year: number; text: string } | null = null;

async function getYearSummary(): Promise<string> {
    const year = new Date().getFullYear();
    if (cachedYearSummary && cachedYearSummary.year === year) {
        return cachedYearSummary.text;
    }

    const startDate = `${year}-01-01`;
    const endDate = `${year}-12-31`;
    const events = await fetchDonkiEvents({ startDate, endDate });

    const counts = events.reduce<Record<string, number>>((acc, e) => {
        acc[e.category] = (acc[e.category] ?? 0) + 1;
        return acc;
    }, {});

    const notableFlares = events
        .filter((e) => e.category === 'solar_flare' && e.severity === 'high')
        .slice(0, 5);
    const notableStorms = events
        .filter((e) => e.category === 'aurora' && e.severity === 'high')
        .slice(0, 5);

    const lines = [
        `Full-year ${year} space weather summary (real NASA DONKI data):`,
        `- Solar flares recorded: ${counts.solar_flare ?? 0}`,
        `- CMEs (coronal mass ejections) recorded: ${counts.cme ?? 0}`,
        `- Geomagnetic storms recorded: ${counts.aurora ?? 0}`,
    ];
    if (notableFlares.length > 0) {
        lines.push(`Notable high-severity flares: ${notableFlares.map((f) => `${f.title} on ${f.startDate}`).join('; ')}`);
    }
    if (notableStorms.length > 0) {
        lines.push(`Notable high-severity storms: ${notableStorms.map((s) => `${s.title} on ${s.startDate}`).join('; ')}`);
    }

    const text = lines.join('\n');
    cachedYearSummary = { year, text };
    return text;
}

/** POST /api/insights  { digest: string } → { insights: string } */
router.post('/insights', async (req: Request, res: Response) => {
    const { digest } = req.body ?? {};
    if (typeof digest !== 'string') {
        res.status(400).json({ error: 'Missing required field: digest (string)' });
        return;
    }

    try {
        const insights = await generateInsights(digest);
        res.json({ insights });
    } catch (err) {
        console.error('[watsonx] generateInsights failed:', err);
        const message = err instanceof Error ? err.message : 'Unknown error';
        res.status(502).json({ error: `Failed to generate insights: ${message}` });
    }
});

/** POST /api/chat  { digest: string, messages: ChatTurn[] } → { response: string } */
router.post('/chat', async (req: Request, res: Response) => {
    const { digest, messages } = req.body ?? {};
    if (typeof digest !== 'string' || !Array.isArray(messages)) {
        res.status(400).json({ error: 'Expected { digest: string, messages: ChatTurn[] }' });
        return;
    }

    try {
        const yearSummary = await getYearSummary().catch((err) => {
            console.error('[watsonx] year summary fetch failed (continuing without it):', err);
            return '';
        });
        const combinedDigest = yearSummary ? `${digest}\n\n${yearSummary}` : digest;

        const response = await sendChatMessage(combinedDigest, messages as ChatTurn[]);
        res.json({ response });
    } catch (err) {
        console.error('[watsonx] sendChatMessage failed:', err);
        const message = err instanceof Error ? err.message : 'Unknown error';
        res.status(502).json({ error: `Failed to get chat response: ${message}` });
    }
});

/** POST /api/space-weather-advisory  { advisory, dateRange } → { advisory: string } */
router.post('/space-weather-advisory', async (req: Request, res: Response) => {
    const { advisory, dateRange } = req.body ?? {};
    if (!advisory || !dateRange) {
        res.status(400).json({ error: 'Expected { advisory, dateRange }' });
        return;
    }

    try {
        const result = await generateSpaceWeatherAdvisory({ ...advisory, dateRange });
        res.json({ advisory: result });
    } catch (err) {
        console.error('[watsonx] generateSpaceWeatherAdvisory failed:', err);
        const message = err instanceof Error ? err.message : 'Unknown error';
        res.status(502).json({ error: `Failed to generate space weather advisory: ${message}` });
    }
});

/** POST /api/travel-recommendation  { digest, weatherSummary, assessments, dateRange } → { recommendation: string } */
router.post('/travel-recommendation', async (req: Request, res: Response) => {
    const { digest, weatherSummary, assessments, dateRange } = req.body ?? {};
    if (!digest || !weatherSummary || !assessments || !dateRange) {
        res.status(400).json({ error: 'Expected { digest, weatherSummary, assessments, dateRange }' });
        return;
    }

    try {
        const result = await generateTravelRecommendation({ digest, weatherSummary, assessments, dateRange });
        res.json({ recommendation: result });
    } catch (err) {
        console.error('[watsonx] generateTravelRecommendation failed:', err);
        const message = err instanceof Error ? err.message : 'Unknown error';
        res.status(502).json({ error: `Failed to generate travel recommendation: ${message}` });
    }
});

export default router;