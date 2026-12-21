# Gym Bingo

**Live:** https://gym-bingo.vercel.app · [try the demo](https://gym-bingo.vercel.app/demo)

<p align="center">
  <img src="docs/screenshots/1-rep-bingo.png" width="260" alt="Rep Bingo at 17/20 with four completed lines and a BINGO ×4 button">
  <img src="docs/screenshots/2-bingo-celebration.png" width="260" alt="Confetti after calling BINGO ×4, with an invite to share the board">
  <img src="docs/screenshots/3-gym-alphabet.png" width="260" alt="Gym Alphabet at 23/26 with the A square opened">
</p>

Your Hevy training as a bingo card. Connect Hevy and every set you've ever logged stamps a square:

- **Rep Bingo**: a working set of every rep count from 1 to 20 (warm-ups don't count). Rows and columns make BINGO lines.
- **Gym Alphabet**: an exercise for every letter, A to Z.
- **Muscle Map**: every muscle group, with your best period ever.
- **Gym Clock**: a workout started in every hour of the day.

Every board can be played by **year** (default), **2 months** (Jan–Feb, Mar–Apr, …), **month** or **week** (Mon–Sun), and you can step back through past periods. Only sets inside the chosen period stamp squares; hints use your whole history.

Tap any square to see the set that earned it, or a concrete hint for filling it (e.g. "Try Lateral Raise 11 kg × 13"). Each board can be shared as an image showing which squares are filled (with each square's exercise name or count, and your Hevy profile picture) and a playful one-line verdict like "Q is ghosting you.", never dates or weights.

Built for [Hevy Labs](https://www.hevyapp.com/labs/). Independent companion app, not operated or endorsed by Hevy.

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill it in
npm run dev
```

Open http://localhost:3000/demo to play with made-up data, no Hevy account needed.

To connect a real account, create an OAuth app at https://developers.hevy.com/apps:

- Scopes: `read-workout`, `read-exercise` (optional `read-profile` for kg/lb)
- Redirect URI: `<APP_URL>/api/auth/callback`

Put the client ID and secret in `.env.local`, plus a `SESSION_SECRET` of 32+ random characters (`openssl rand -base64 32`).

## How it works

- **Sign-in**: Hevy OAuth. Tokens live only in an encrypted, httpOnly cookie (`src/lib/session.ts`); refresh tokens are rotated on use.
- **Data**: `src/lib/hevy.ts` fetches workouts once, keeps a compact summary, and afterwards only pulls changes via `/v1/workouts/events`. Built-in exercise templates are cached once for all users. This matters because Hevy's limit of 1,000 requests per 5 minutes is per server IP, shared by all users.
- **Cache**: in-memory by default; set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` on serverless hosts. Summaries expire after 30 days, and **Disconnect** deletes them immediately.
- **Boards**: pure functions in `src/lib/bingo.ts`, computed in the browser so hours and weeks use the user's own time zone. Tests: `npm test`.
- **Share card**: `src/app/api/card/route.tsx` (Next.js `ImageResponse`).

## Deploy

The live site is on Vercel and deploys automatically on every push to `main`. Any Node host works. Set the same environment variables, set `APP_URL` to the public URL, and add `<APP_URL>/api/auth/callback` as a redirect URI in the Hevy developer portal.

### Event log

Vercel's free plan keeps runtime logs for an hour, so the app also records sign-ins and failures in Upstash for two weeks (what happened and when; never workouts, names, user ids or tokens). To read it:

```bash
npx vercel env pull .env.production.local --environment=production
npm run events
```
