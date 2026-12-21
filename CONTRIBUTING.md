# Contributing to SmartBoard

Thanks for helping. SmartBoard is an Arabic-first classroom whiteboard: a React 19
front end, a Hono API on Cloudflare Workers and a Neon Postgres database, with an AI
agent that writes and draws while the teacher stays in control.

## Before you start

- For anything larger than a typo, open an issue first so we can agree on the approach.
- Issues labelled `good first issue` are scoped for a first contribution.
- Be kind: see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Development setup

Requires Node 22+ and pnpm.

```bash
pnpm install
cp .env.example .env.local   # fill in the public values you need
pnpm dev                     # http://localhost:3000
pnpm api:dev                 # the Worker API on http://localhost:8787
```

## Checks before you push

```bash
pnpm verify
```

`verify` runs the secret scan, lint, typecheck, unit tests, the isolation suite, a
production build and the Playwright end-to-end suite. It is the same command CI runs.

## Conventions

- Arabic-first: user-facing copy is Arabic, RTL, and English where the UI needs it.
- No secrets in the repository. `.env.example` holds placeholders only; real values
  live in the hosting environment.
- Keep the AI agent inside the teacher's control: no action runs without an approval
  step, and every board change stays undoable.
