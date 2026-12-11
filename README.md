# Listology

A shared shopping list for two people. It's an installable PWA (open it in the
browser, then "Add to Home Screen" on iPhone or Android), with live sync between
phones and offline support for shops with bad signal.

Built with Vite, React, TypeScript, `vite-plugin-pwa` and Supabase (auth, Postgres, realtime).

## Develop

```bash
npm install
cp .env.example .env.local   # then fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm run dev
```

Without the env vars the app builds and runs but shows a "Not configured" screen.

Other scripts:

- `npm run build`: type-check and build to `dist/`, including the service worker and the icons generated from `public/logo.svg`
- `npm run preview`: serve the production build locally (use this to test the PWA and offline behaviour)

## How it works

- `src/lib/outbox.ts`: changes are queued in localStorage and replayed in order when the connection comes back.
- `src/hooks/useList.ts`: caches the list per household, plus initial fetch, realtime subscription and resync on focus/online.
- `src/lib/view.ts`: store filter chips and grouping.

## Deploy

See [DEPLOY.md](./DEPLOY.md) for Supabase and Vercel setup.
