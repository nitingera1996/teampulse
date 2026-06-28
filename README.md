# TeamPulse — Service Feedback Triage

Gather open-ended feedback from your team about a service you own, then triage the
responses into clear themes — either **manually** (drag-and-drop grouping + voting)
or with **AI** (an LLM merges similar answers and highlights unique perspectives).

Built on the same architecture as the Family Feud / "Chhupa Rustam" app:
**Vite + React 19 + TypeScript + Tailwind v4 + Supabase**.

## How it works

```
Owner signs in → creates a session (async or live, manual or AI triage)
  → adds ~10 free-text questions → Publishes (status: collecting)
Team members open /s/<CODE> → join with a name → post answers + upvote/downvote
Owner opens the Host Console → "Close intake & triage"
  → Manual: drag answer cards into groups, rename/merge, mark unique
  → AI: click "Run AI triage" → answers grouped + summarized + unique takes flagged
  → "Publish results" → everyone sees the triaged themes
```

### Two triage versions (chosen per session)

- **Manual** — host groups answers on a drag-and-drop board (`@dnd-kit`); participants
  upvote/downvote each other's answers.
- **AI** — a Supabase Edge Function calls Gemini with structured output to cluster
  similar answers, write a 1-2 sentence theme summary, and flag standout perspectives.
  The host can still hand-adjust the board afterwards.

### Async vs Live

- **Async** — participants answer all questions anytime via the link.
- **Live** — host advances question-by-question; participants see the current one.

## Tech stack

- Vite + React 19 + TypeScript
- Tailwind CSS v4 + Framer Motion + lucide-react + sonner
- `@dnd-kit` for drag-and-drop triage
- Supabase: Postgres + Row Level Security, email/password auth, Realtime
  (Postgres changes), and Edge Functions (Deno) for the AI triage call

## Project structure

```
src/
  lib/
    supabase.ts        # Supabase client
    types.ts           # Domain types
    votes.ts           # Vote tally helper
    utils.ts           # cn()
  hooks/
    useAuth.tsx        # Owner auth context
    useSessionData.ts  # Loads a session + live subscriptions
    useParticipant.ts  # Anonymous join, post answer, vote
    useSessionHost.ts  # Status transitions, reset
    useTriage.ts       # Cluster CRUD + AI invoke
  components/
    AnswerCard.tsx     # Answer with vote rail
    TriageBoard.tsx    # Drag-and-drop grouping board
    SessionResults.tsx # Published read-only results
    ProtectedRoute.tsx
    ui/Button.tsx, ui/Input.tsx
  pages/
    Home.tsx           # Join by code
    Login.tsx, Register.tsx
    Dashboard.tsx      # List/create sessions
    SessionEditor.tsx  # Edit questions + settings
    Participate.tsx    # Team member view (/s/:code)
    HostConsole.tsx    # Owner intake + triage + results (/s/:code/host)
supabase/
  migrations/001_init.sql
  functions/triage/index.ts   # Gemini clustering Edge Function
```

## Setup

### 1. Install

```bash
npm install
```

### 2. Supabase

Create a Supabase project, then run the migration in `supabase/migrations/001_init.sql`
(via the SQL editor or the Supabase CLI).

Copy `.env.example` to `.env` and fill in:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

### 3. Deploy the AI triage function (only needed for AI sessions)

```bash
supabase functions deploy triage
supabase secrets set GEMINI_API_KEY=...
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically into the
function runtime by Supabase. The Gemini key lives only in the function — never in
the frontend.

### 4. Run

```bash
npm run dev
```

## Deployment

Frontend deploys to Vercel (SPA rewrites in `vercel.json`). Set `VITE_SUPABASE_URL`
and `VITE_SUPABASE_ANON_KEY` as Vercel environment variables.

## Notes

- RLS is permissive for participant tables (`participants`, `answers`, `votes`,
  `clusters`) since this is an internal team tool with anonymous join-by-code;
  `sessions` and `session_questions` are restricted to their owner.
- Voting is one vote per participant per answer; clicking the same arrow again clears it.
- The AI flow currently uses a single `gemini-2.5-flash` call per question, which is
  plenty for ~10 questions and a team's worth of answers. For much larger volumes,
  swap in an embeddings + clustering pipeline.
