# DevCollab

A collaboration app for small development teams: workspaces, projects, a live Kanban board, task comments and history, and an AI assistant that knows about the project you're looking at.

**Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · MongoDB/Mongoose · Clerk · Socket.IO (optional Redis) · dnd-kit · Zod · Vitest

## Features

- Workspaces with owner, admin and member roles; switch between them
- Invite links bound to a verified email address, with expiry and revocation
- Projects with members, status, priority, dates and requirements
- Kanban board with persistent ordering, assignees, due dates and comments
- Changes appear live for everyone in the workspace
- Dashboard with task counts, a seven-day velocity chart and recent activity
- DevBot assistant (Groq, OpenAI, Anthropic or Gemini), using a shared key or your own
- Optional Slack command: `/devcollab status`

## Run it locally

Requires Node 22.12+, a MongoDB database and a Clerk application.

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm test` | Tests, against a temporary in-memory MongoDB |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm run build` / `npm start` | Production build and server |

The first test run downloads a MongoDB binary. Tests never read `.env.local`.

## How it works

```
app/api/**            route handlers: authorize, validate, call a service
lib/server/auth       the only place that decides who may access what
lib/server/services   business logic and database writes
lib/server/realtime   Socket.IO server and the optional Redis broker
lib/validation.ts     Zod schemas shared by client and server
providers, components React UI
```

**Authorization.** Every protected route starts with `requireWorkspace`, `requireProject` or `requireTask`. The workspace is derived from the resource in the database, never taken from the request, and non-members get a 404.

**Real-time.** The browser connects with a Clerk session token. The server verifies it and chooses the socket's rooms from the database; clients can't ask to join one. Events carry the changed data, so clients patch their state and only refetch after a reconnect. With `REDIS_URL` set, events fan out across instances; if Redis is down, the app keeps working on one instance.

**AI.** Keys are encrypted with AES-256-GCM and never sent back to the browser. Project context is added only after a membership check. Requests are size-limited, time out, and are rate-limited per user.

## Deploying

Use a host that runs a **long-lived Node server**, such as Render or Railway. Socket.IO needs a persistent process, so standard serverless hosting will not deliver live updates.

1. **MongoDB Atlas:** create a database and user, and allow connections from your host.
2. **Host:** create a web service from the repository.
   - Build: `npm ci --include=dev && npm run build`
   - Start: `npm start`
   - Health check path: `/api/health`
   - Node: 22.12 or newer
3. **Environment variables:** everything under "Required" in `.env.example`, plus `GROQ_API_KEY` if you want a shared assistant. `NEXT_PUBLIC_*` values are baked in at build time, so set them before building and rebuild after changing one. Set `NEXT_PUBLIC_APP_URL` to the deployed URL.
4. **Clerk:** a production instance needs a domain you control. Add the domain in Clerk, create the DNS records it lists and use the `pk_live_` / `sk_live_` keys. On a host-provided subdomain, development keys work for a demo and Clerk shows a development banner.
5. **Slack (optional):** point the slash command to `https://<your-domain>/api/slack/events` and set the three `SLACK_*` variables.

After deploying, check: sign up, create a workspace, invite a second account in a private window, and confirm a card moved in one window moves in the other.

## Limitations

- AI rate limits are held in memory, so they are per instance and reset on restart.
- Invitations are shared as links; the app sends no email.
- Dashboard days are calculated in UTC.
- Slack shows one configured workspace to anyone in the connected Slack team.
