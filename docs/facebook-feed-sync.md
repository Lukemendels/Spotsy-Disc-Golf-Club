# Facebook Group Feed Sync Setup

Replaces Muse with a scheduled GitHub Actions workflow ([`.github/workflows/sync-facebook-feed.yml`](../.github/workflows/sync-facebook-feed.yml)) backed by [Apify's permanent Free tier](https://apify.com/pricing) ($5/month renewing usage credit, **no credit card required**).

## How it works

- Runs every **6 hours** (`17 */6 * * *`) and calls `apify/facebook-groups-scraper` against the public Spotsy Disc Golf Club group (`https://www.facebook.com/groups/spotsydgclub/`).
- Fetches only the **5 most recent posts** per run without `onlyPostsNewerThan` (avoiding Apify's per-post filter surcharge).
  - 4 runs/day × 30 days × 5 posts = **600 posts/month** (~$3.00/mo on the Free plan's $5.00/mo renewing credit).
  - If credits ever run out, Apify pauses runs until the next cycle instead of charging.
- Merges fetched posts by numeric post ID into [`public/activity.json`](../public/activity.json), keeps the newest **20 posts**, updates reaction/comment counts, and preserves existing timezone/permalink formatting to avoid noisy diffs.
- **No-op commits are skipped:** if nothing changed, nothing is committed and GitHub Pages does not rebuild.
- When `public/activity.json` changes, the workflow commits, pushes to `main`, and runs `gh workflow run deploy-pages.yml --ref main` (pushes made with `GITHUB_TOKEN` do not trigger `on: push` workflows automatically).

## One-time setup

1. Create a free account at [apify.com](https://apify.com/) (no credit card required).
2. In **Apify Console → Settings → API & Integrations**, copy your personal API token.
3. In this GitHub repository, open [New Actions Secret](https://github.com/Lukemendels/Spotsy-Disc-Golf-Club/settings/secrets/actions/new) (or view all secrets under [Actions secrets](https://github.com/Lukemendels/Spotsy-Disc-Golf-Club/settings/secrets/actions)) and add:
   - Name: `APIFY_TOKEN`
   - Value: your Apify API token
4. Trigger one manual run to backfill posts since December 22, 2026:
   - Open [Sync Facebook Group Feed workflow](https://github.com/Lukemendels/Spotsy-Disc-Golf-Club/actions/workflows/sync-facebook-feed.yml) and click **Run workflow**.
   - Set `results_limit` to `5` (or `10` for the first backfill) and click **Run workflow**.

*(Until `APIFY_TOKEN` is added, scheduled runs exit cleanly with a notice instead of failing.)*

## Optional repository variables

Under **Settings → Secrets and variables → Actions → Variables**:

- `APIFY_ACTOR_ID` — override the Apify Actor (default: `apify~facebook-groups-scraper`; slashes are normalized automatically).
- `FACEBOOK_GROUP_URL` — override the public group URL (default: `https://www.facebook.com/groups/spotsydgclub/`).

## Local testing

Copy [`.env.example`](../.env.example) to `.env` (gitignored), set `APIFY_TOKEN`, and run:

```sh
node --test tests/sync-facebook-feed.test.mjs
DRY_RUN=true node --env-file=.env scripts/sync-facebook-feed.mjs
```
