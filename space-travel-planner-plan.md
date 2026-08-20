# Space Travel Planner — Implementation Plan

## Top-Level Overview

Build a full-stack web application called **Space Travel Planner** using **React + TypeScript + Vite** on the frontend and a lightweight **Node/Express proxy backend**. The app lets users explore a rolling 3–6 month window of global space phenomena — including planetary positions, auroras (geomagnetic storms), near-Earth asteroids, meteor showers, and solar events — through three combined views: a scrollable **Timeline**, a **Filter Panel**, and a **2D Sky Map** rendered in SVG/Canvas.

All event data is sourced from NASA public APIs (DONKI, NeoWs, JPL Horizons). The backend aggregates and normalizes these into a single unified `SpaceEvent` shape. A backend **digest endpoint** pre-summarizes the loaded events week-by-week into plain-text context, which is then passed from the frontend directly to **IBM Granite via watsonx.ai** to power two AI features: an auto-generated weekly insight summary on load, and a chat panel for follow-up planning questions.

---

## Architecture Summary

- **Frontend**: React 18 + TypeScript + Vite, hosted statically
- **Backend**: Node.js + Express, acts as API proxy, data aggregator, and event digest generator
- **APIs used**:
  - NASA DONKI (`/FLR`, `/CME`, `/GST`) — solar flares, CMEs, geomagnetic storms (aurora)
  - NASA NeoWs (`/feed`) — near-Earth asteroids
  - NASA Horizons (JPL) — planetary positions (Mercury through Saturn, visible planets)
  - **IBM watsonx.ai** (`ibm-granite/granite-3-8b-instruct`) — AI planning assistant, called directly from the browser
- **Shared data contract**: All events normalized to a `SpaceEvent` type on the backend before being returned to the frontend
- **AI flow**: Backend `/api/digest` converts loaded events into a week-by-week plain-text summary → frontend sends this digest as system context to watsonx.ai Granite for weekly insights and chat responses

---

## Sub-Tasks

---

### Sub-Task 1 — Project Scaffolding

**Intent**: Set up the monorepo-style project with a `client/` (Vite + React + TS) and `server/` (Node + Express + TS) directory, shared config, and a root-level dev runner.

**Expected Outcomes**:
- `client/` boots with `npm run dev` and renders a blank React app
- `server/` boots with `npm run dev` and responds to `GET /health`
- Root `package.json` has a `dev` script that starts both concurrently
- TypeScript is configured in both packages
- `.env.example` documents required NASA API key variable (`NASA_API_KEY`) and watsonx credentials

**Todo List**:
1. Create root `package.json` with `workspaces: ["client", "server"]` and a `dev` script using `concurrently`
2. Scaffold `client/` using `npm create vite@latest` with React + TypeScript template
3. Scaffold `server/` with `package.json`, `tsconfig.json`, `src/index.ts` (Express entry point)
4. Install Express, cors, dotenv, and ts-node/nodemon in `server/`
5. Add `GET /health` route returning `{ status: "ok" }`
6. Create `.env.example` with `NASA_API_KEY`, `WATSONX_API_KEY`, `WATSONX_PROJECT_ID`, and `WATSONX_URL=https://us-south.ml.cloud.ibm.com` entries; also add `VITE_WATSONX_API_KEY` and `VITE_WATSONX_PROJECT_ID` for the frontend
7. Add `.env` to `.gitignore`

**Relevant Context**:
- No existing project — this is a fresh workspace
- NASA APIs require an API key obtained from https://api.nasa.gov (free, instant)
- Use `concurrently` at the root level to run both dev servers

**Status**: [x] done

---

### Sub-Task 2 — Shared SpaceEvent Data Contract

**Intent**: Define the `SpaceEvent` type that all backend adapters must produce and the frontend will consume. Establishing this contract first keeps all subsequent work aligned.

**Expected Outcomes**:
- A `shared/types.ts` file (or equivalent) defines `SpaceEvent` and `EventCategory`
- `SpaceEvent` has at minimum: `id`, `title`, `category`, `startDate`, `endDate`, `description`, `sourceUrl`, `coordinates` (optional RA/Dec for sky map), `severity` (optional)
- Both `client/` and `server/` import from this shared type

**Todo List**:
1. Create `shared/types.ts` at the project root
2. Define `EventCategory` as a string union: `"aurora" | "asteroid" | "solar_flare" | "cme" | "planet" | "meteor_shower"`
3. Define the `SpaceEvent` interface with all required and optional fields
4. Configure `tsconfig.json` path aliases in both `client` and `server` to resolve `@shared/types`

**Relevant Context**:
- `coordinates` will be right ascension (RA) and declination (Dec) in degrees — used to plot events on the 2D sky map
- Planets from Horizons will always have coordinates; DONKI events will not (they are plotted on the timeline only)
- `severity` is used for aurora/solar events to drive color coding

**Status**: [x] done

---

### Sub-Task 3 — Backend: NASA API Adapters

**Intent**: Build three independent adapter modules on the backend — one per NASA API — each fetching raw data and mapping it to `SpaceEvent[]`. These are the core data pipeline.

**Expected Outcomes**:
- `server/src/adapters/donki.ts` — fetches GST (geomagnetic storms → aurora), FLR (solar flares), CME (coronal mass ejections) from DONKI and returns `SpaceEvent[]`
- `server/src/adapters/neows.ts` — fetches near-Earth asteroid feed from NeoWs and returns `SpaceEvent[]`
- `server/src/adapters/horizons.ts` — queries JPL Horizons for the 7 visible planets' positions over the date range and returns `SpaceEvent[]` (one entry per planet per notable date, or a summarized entry per planet)
- Each adapter accepts `{ startDate: string, endDate: string }` parameters
- All adapters are covered by basic integration smoke tests using a mocked HTTP layer

**Todo List**:
1. Install `axios` in `server/`
2. Create `server/src/adapters/donki.ts` — query DONKI GST, FLR, CME endpoints; map response fields to `SpaceEvent`
3. Create `server/src/adapters/neows.ts` — query NeoWs `/feed`; filter to significant asteroids (e.g. diameter > 100m or hazardous flag); map to `SpaceEvent`
4. Create `server/src/adapters/horizons.ts` — call the JPL Horizons API (telnet or HTTPS batch endpoint) for each planet; extract RA/Dec and map to `SpaceEvent`
5. Write a `server/src/adapters/index.ts` that exports all three adapters and a `fetchAllEvents(start, end)` aggregator function
6. Add error handling per adapter — if one API fails, return partial results rather than crashing

**Relevant Context**:
- DONKI base URL: `https://api.nasa.gov/DONKI/`
- NeoWs base URL: `https://api.nasa.gov/neo/rest/v1/feed`
- JPL Horizons HTTPS API: `https://ssd.jpl.nasa.gov/api/horizons.api`
- NASA API key is passed as query param `api_key`
- NeoWs `/feed` only supports a max 7-day window per call — the aggregator must paginate across the 3–6 month range in weekly chunks

**Status**: [x] done

---

### Sub-Task 4 — Backend: Events API Route

**Intent**: Expose a single REST endpoint `GET /api/events?start=YYYY-MM-DD&end=YYYY-MM-DD` that calls all adapters in parallel, merges results, and returns them sorted by date.

**Expected Outcomes**:
- `GET /api/events` with valid date params returns a JSON array of `SpaceEvent[]` sorted by `startDate`
- Missing or invalid date params return a `400` with a clear error message
- The window is capped at 6 months to prevent abuse
- Response includes a `Cache-Control` header to avoid redundant re-fetches (events don't change per minute)

**Todo List**:
1. Create `server/src/routes/events.ts` with the GET handler
2. Validate `start` and `end` query params — must be valid ISO dates, `end - start` ≤ 6 months
3. Call `fetchAllEvents(start, end)` from the adapters aggregator
4. Sort merged results by `startDate` ascending
5. Set `Cache-Control: public, max-age=3600` on the response
6. Register the route in `server/src/index.ts` under `/api/events`

**Relevant Context**:
- Use `Promise.allSettled` to call all three adapters in parallel so one failure doesn't block the others
- The frontend will call this endpoint once on load and on date range changes

**Status**: [x] done

---

### Sub-Task 5 — Frontend: API Client + State ✓

**Intent**: Build the frontend data-fetching layer — an API client module that calls the backend, and a React context (or Zustand store) that holds the loaded events, selected date range, and active filters.

**Expected Outcomes**:
- `client/src/api/eventsClient.ts` exports a `fetchEvents(start, end)` function
- A `SpaceEventsContext` (or Zustand store) holds `events`, `dateRange`, `filters`, `loading`, and `error` state
- On app mount, events are fetched for today + 3 months by default
- The date range can be extended to 6 months via a UI control
- Filters can toggle categories on/off

**Todo List**:
1. Create `client/src/api/eventsClient.ts` using `fetch` (no extra library needed)
2. Define a `DateRange` type (`{ start: string; end: string }`)
3. Create `client/src/store/useSpaceStore.ts` using Zustand with `events`, `dateRange`, `filters`, `loading`, `error` fields
4. Implement `loadEvents()` action in the store that calls `eventsClient` and populates state
5. Call `loadEvents()` in the root `App.tsx` on mount
6. Add a date range toggle UI (3 months / 6 months buttons) that triggers a reload

**Relevant Context**:
- Zustand is lightweight and avoids React Context boilerplate
- The `filters` field is a `Set<EventCategory>` — all categories enabled by default
- Use the shared `SpaceEvent` and `EventCategory` types from `@shared/types`

**Status**: [x] done

---

### Sub-Task 6 — Frontend: Timeline View

**Intent**: Build the horizontal scrollable timeline that plots `SpaceEvent` items across the selected date window, grouped by month, and color-coded by category.

**Expected Outcomes**:
- A horizontal scrollable `<TimelineView>` component renders all events on a date axis
- Events are represented as labeled chips/nodes positioned by their `startDate`
- Color coding maps `EventCategory` to a distinct color (aurora = green, asteroid = orange, solar_flare = yellow, planet = blue, etc.)
- Clicking an event opens an `<EventDetailCard>` panel/modal
- Month separators mark the start of each month in the window

**Todo List**:
1. Create `client/src/components/TimelineView.tsx`
2. Calculate the pixel-per-day scale based on the container width and date range
3. Render month separator lines and labels
4. Render each event as a positioned chip with icon + title, colored by category
5. Handle overlap/stacking for events on the same day (vertical offset rows)
6. Wire up click → `setSelectedEvent` in the store
7. Add horizontal scroll with keyboard arrow support

**Relevant Context**:
- Use a ref on the scroll container and calculate positions in a `useMemo` based on the date range
- Category color map should be a shared constant in `client/src/constants/categories.ts`

**Status**: [x] done

---

### Sub-Task 7 — Frontend: Filter Panel

**Intent**: Build the filter sidebar/toolbar that lets users toggle event categories on/off, affecting both the timeline and sky map simultaneously.

**Expected Outcomes**:
- A `<FilterPanel>` component renders a toggle button per `EventCategory`
- Each toggle shows the category icon, label, and color
- Toggling a category updates the `filters` set in the store
- An "All" / "None" shortcut is provided
- Both `<TimelineView>` and `<SkyMapView>` reactively re-filter based on the store

**Todo List**:
1. Create `client/src/components/FilterPanel.tsx`
2. Read `filters` and `setFilters` from the Zustand store
3. Render one toggle per category using the shared color/icon map from `categories.ts`
4. Implement "Select All" and "Clear All" buttons
5. Memoize the filtered event list in the store as a derived selector

**Relevant Context**:
- The filter should not re-fetch data — it only hides/shows already-loaded events
- Icons can be simple emoji or small inline SVGs per category (e.g. 🌌 aurora, ☄️ asteroid, 🌞 solar, 🪐 planet)

**Status**: [x] done

---

### Sub-Task 8 — Frontend: 2D Sky Map View

**Intent**: Build a 2D SVG/Canvas star map that plots events with known RA/Dec coordinates (primarily planets and notable asteroids) on a simplified celestial sphere projection.

**Expected Outcomes**:
- A `<SkyMapView>` component renders a dark circular canvas representing the sky
- A fixed set of bright background stars is rendered as static white dots
- Events with `coordinates` (RA/Dec) are plotted as colored labeled markers
- Events without coordinates are excluded from the sky map
- Hovering a marker shows its name and date in a tooltip
- Clicking a marker opens the same `<EventDetailCard>` as the timeline
- The map responds to the active filters

**Todo List**:
1. Create `client/src/components/SkyMapView.tsx` using an SVG element
2. Implement `raDec_to_xy(ra, dec, width, height)` — simple equirectangular projection mapping RA (0–360°) → x and Dec (-90–90°) → y
3. Render a fixed set of ~50 bright named stars as static background (hardcoded from a small JSON file)
4. Filter events to those with `coordinates` and render each as a colored circle + label
5. Implement tooltip on hover using SVG `<title>` or a floating div
6. Wire click → `setSelectedEvent`

**Relevant Context**:
- Equirectangular projection: `x = (ra / 360) * width`, `y = ((90 - dec) / 180) * height`
- Background stars JSON can be a small static asset with ~50 rows of `{ name, ra, dec, magnitude }`
- Planets will always have coordinates from Horizons; DONKI aurora/flare events will not

**Status**: [x] done

---

### Sub-Task 9 — Frontend: Event Detail Card

**Intent**: Build the detail panel that appears when a user clicks an event in either the timeline or sky map, showing full event metadata.

**Expected Outcomes**:
- A `<EventDetailCard>` component renders as a slide-in panel or modal
- Displays: title, category badge, date range, description, severity (if present), and a "Source" link to NASA
- A close button dismisses the panel
- The panel is triggered by `selectedEvent` in the store

**Todo List**:
1. Create `client/src/components/EventDetailCard.tsx`
2. Read `selectedEvent` and `setSelectedEvent` from the Zustand store
3. Render all `SpaceEvent` fields in a clean card layout
4. Add a close button that sets `selectedEvent` to `null`
5. Animate open/close using a simple CSS transition

**Relevant Context**:
- `sourceUrl` from the `SpaceEvent` type links to the raw NASA record
- Severity should render as a color-coded badge (low = yellow, medium = orange, high = red)

**Status**: [x] done

---

### Sub-Task 11 — Backend: Weekly Digest Endpoint

**Intent**: Add a `GET /api/digest?start=YYYY-MM-DD&end=YYYY-MM-DD` endpoint to the backend that fetches all events for the window and serializes them into a compact week-by-week plain-text summary. This digest is the prompt context fed to Granite — keeping token usage low by summarizing rather than forwarding raw JSON.

**Expected Outcomes**:
- `GET /api/digest` returns a JSON response `{ digest: string }` where `digest` is a structured plain-text block
- The digest groups events by ISO week (e.g. "Week of June 2–8") and lists each event as a single line: category, title, and date
- The digest is capped at approximately 6000 characters to stay within Granite's context window
- The endpoint reuses the same `fetchAllEvents` aggregator from Sub-Task 3 — no duplicate NASA calls
- Response is cached server-side for 1 hour

**Todo List**:
1. Create `server/src/routes/digest.ts` with the GET handler
2. Validate `start` and `end` params (reuse the same validator from `events.ts`)
3. Call `fetchAllEvents(start, end)` to get `SpaceEvent[]`
4. Group events by ISO week using a `Map<weekLabel, SpaceEvent[]>`
5. Serialize each week into a text block: `"## Week of {date}\n- [{category}] {title} on {startDate}\n..."`
6. Truncate to 6000 characters if the result exceeds the cap, appending `"... (truncated)"`
7. Return `{ digest: string }` JSON
8. Register the route in `server/src/index.ts` under `/api/digest`

**Relevant Context**:
- The digest must be human-readable plain text — Granite performs better with structured prose than minified JSON
- ISO week grouping: use a simple date arithmetic helper, no heavy date library required
- The frontend fetches this digest once on load (alongside `/api/events`) and stores it in the Zustand store for the AI panel to use

**Status**: [x] done

---

### Sub-Task 12 — Frontend: Granite AI Planning Assistant Panel

**Intent**: Build the AI-powered planning assistant that uses the pre-fetched backend digest as context and calls IBM Granite via watsonx.ai directly from the browser. It provides two features: an auto-generated weekly insight summary visible on load, and a chat panel for follow-up questions.

**Expected Outcomes**:
- On app load, after the digest is fetched, a call is made to watsonx.ai with a system prompt containing the digest and a fixed instruction to produce a "week-by-week highlight" summary — this renders in an `<InsightSummary>` section
- A `<PlanningChat>` panel lets users type free-form questions (e.g. "Which week has the most activity?" or "When is the best week to observe planets?")
- Each user message is sent to Granite with the digest as system context plus the conversation history
- Responses appear after a loading indicator
- The digest context is loaded once per session — follow-up chat messages only resend the digest plus conversation history (not re-fetched)
- The watsonx API key is read from `VITE_WATSONX_API_KEY` and `VITE_WATSONX_PROJECT_ID` env variables in the frontend `.env`

**Todo List**:
1. Create `client/src/api/watsonxClient.ts` — a typed wrapper around the watsonx.ai REST API (`POST /ml/v1/text/generation`) using model `ibm-granite/granite-3-8b-instruct`
2. Add `digest`, `weeklyInsights`, and `aiMessages` fields to the Zustand store in `useSpaceStore.ts`
3. On app load (after events load), call `GET /api/digest` and store the result; then call `generateWeeklyInsights(digest)` via `watsonxClient` and store the response as `weeklyInsights` in the store
4. Create `client/src/components/InsightSummary.tsx` — renders the auto-generated weekly insight text in a styled panel with a "AI Insights" header
5. Create `client/src/components/PlanningChat.tsx` — a chat panel with a message input, send button, scrollable message history, and a loading indicator
6. In `PlanningChat.tsx`, on send: append user message to `aiMessages`, call `watsonxClient.chat(digest, aiMessages)`, append the Granite response to `aiMessages`
7. Add the `InsightSummary` and `PlanningChat` components to the main app layout as a collapsible right sidebar or bottom drawer
8. Handle watsonx API errors gracefully — show an "AI unavailable" message without breaking the rest of the app

**Relevant Context**:
- watsonx.ai REST endpoint: `POST {WATSONX_URL}/ml/v1/text/generation?version=2023-05-29`
- Required request body fields: `model_id`, `project_id`, `input` (string), `parameters` (max_new_tokens, temperature)
- System context prompt structure: `"You are a space travel planning assistant. Here is a summary of upcoming space events:\n\n{digest}\n\nAnswer the user's question helpfully and concisely."`
- Auto-insight prompt used on load: `"Based on these upcoming space events, provide a brief week-by-week highlight of what a space enthusiast should look out for."`
- `VITE_` prefix is required for Vite to expose env vars to the browser
- IBM watsonx.ai Lite plan provides trial credits sufficient for development

**Status**: [x] done

---

### Sub-Task 13 — Layout, Styling, and Final Integration

**Intent**: Assemble all components into the final app layout, apply a cohesive dark space-themed visual style, and verify the end-to-end data flow works.

**Expected Outcomes**:
- The app renders a dark-themed layout with: header, filter panel (left or top), timeline (center/bottom), and sky map (right or top)
- All three views are visible simultaneously on a widescreen layout; mobile stacks them vertically
- End-to-end: loading the app fetches events, populates the timeline and sky map, filters work, clicking events opens the detail card
- No console errors from API failures (graceful degradation shown via a subtle error banner)

**Todo List**:
1. Build `client/src/App.tsx` layout with CSS Grid: header / filter + skymap / timeline + AI panel
2. Apply global dark theme in `client/src/index.css` (deep navy/black background, white/cyan text)
3. Style each component with space-appropriate colors using the shared category color map
4. Style `<InsightSummary>` and `<PlanningChat>` to match the space theme (subtle glow border, readable chat bubbles)
5. Add a loading skeleton state while events are fetching
6. Add an error banner component for partial API failures and AI unavailability
7. Test the full end-to-end flow: scaffold → backend starts → events + digest fetched → timeline/sky map populated → AI insights appear → chat works → filters and detail card work

**Relevant Context**:
- Final layout: top bar (header + date range toggle), left column (filter panel + sky map), center (timeline), right collapsible drawer (AI insights + chat)
- Keep styling in plain CSS modules or a single `index.css` — no CSS-in-JS library needed
- The AI panel should be collapsible so it does not crowd the main views on smaller screens

**Status**: [x] done
