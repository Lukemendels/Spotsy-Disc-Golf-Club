# Spotsy Disc Golf Club

[Clubhouse guide for players and organizers](docs/clubhouse.md)

A React + Vite + TypeScript community platform for the Spotsylvania Disc Golf Club, deployed to GitHub Pages at **https://lukemendels.github.io/Spotsy-Disc-Golf-Club/**.

## Architecture

- **Frontend:** React 19, Vite 6, Tailwind CSS 4, TypeScript (`tsc --noEmit`)
- **Authentication & Database:** Firebase Auth (Google Sign-In) and Firestore Enterprise (`spotsy-disc-golf-db` in Google Cloud Starter Tier project `omega-synapse-v4flp`, region `us-west2`)
- **Security Rules & Schema:** [`firestore.rules`](firestore.rules) and [`firebase-blueprint.json`](firebase-blueprint.json) (single verified admin, owner-scoped PII isolation, verified email enforcement, UID uniqueness and pending-claim locks)
- **Features:** Club calendar (`events`), casual rounds + participant chat (`rounds` / `messages`), beginner clinic signups (`beginnerSignups`), announcement subscriptions (`announcementSubscriptions`), multi-device QR league check-in (`leagueAttendance`), organizer walk-ups, guest claim review (`accountClaims`), ace-pot payment confirmation (`leaguePayments`), shotgun card builder (`leagueCards`), and UDisc XLSX import reconciliation (`leagueResults` / `leagueImports`)
- **Facebook Group Feed Mirror:** Scheduled GitHub Actions + Apify Free tier workflow writes `public/activity.json` every 6 hours with zero recurring cost (`.github/workflows/sync-facebook-feed.yml`, [`scripts/sync-facebook-feed.mjs`](scripts/sync-facebook-feed.mjs))
- **Deployment:** GitHub Actions (`.github/workflows/deploy-pages.yml`) runs `npm ci`, `npm run lint`, `npm test`, and `npm run build` on Node 24 before publishing to GitHub Pages

## Local Development

Use Node 24 or newer (matches `engines` in `package.json` and CI):

```sh
npm ci
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1
```

On Node 22, run `node --test tests/*.test.mjs` instead of `npm test` (which passes Node 24's `--test-isolation=none`).

For a headless Playwright browser check:

```sh
npx playwright install chromium
npm run test:browser
```

## Docs & Configuration

- [Facebook group feed sync setup](docs/facebook-feed-sync.md) (and [`.env.example`](.env.example) for local `APIFY_TOKEN` testing)
- [Adoption demo walkthrough](docs/adoption-demo.md) (historical discussion context)
- [Demo boundaries and production decisions](docs/demo-boundaries.md) (historical checklist)
- [`firebase-applet-config.json`](firebase-applet-config.json) — public Firebase Web SDK config for `omega-synapse-v4flp` / `spotsy-disc-golf-db`
- [`.firebaserc`](.firebaserc) — Firebase project alias (`omega-synapse-v4flp`)
