import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import eventsRouter from './routes/events';
import digestRouter from './routes/digest';
import watsonxRouter from './routes/watsonx';
import realMissionRouter from './routes/realMission';

// Find .env by walking up from __dirname (works for both ts-node and compiled dist/)
const envCandidates = [
  path.resolve(__dirname, '.env'),
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];
const envPath = envCandidates.find((p) => fs.existsSync(p));
if (envPath) {
  dotenv.config({ path: envPath });
  console.log(`[env] Loaded from: ${envPath}`);
} else {
  console.warn('[env] WARNING: .env file not found — using process environment only');
}

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/events', eventsRouter);
app.use('/api/digest', digestRouter);
app.use('/api', watsonxRouter);
app.use('/api/real-mission', realMissionRouter);

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

export default app;
