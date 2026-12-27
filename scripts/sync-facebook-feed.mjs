import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_GROUP_NAME = 'Spotsy Disc Golf Club';
export const DEFAULT_GROUP_URL = 'https://facebook.com/groups/217219268338670/';
export const DEFAULT_SCRAPE_URL = 'https://www.facebook.com/groups/spotsydgclub/';
export const DEFAULT_ACTOR_ID = 'apify~facebook-groups-scraper';
export const DEFAULT_RESULTS_LIMIT = 5;
export const DEFAULT_MAX_POSTS = 20;

const POST_ID_FROM_PATH_RE = /\/groups\/[^/]+\/(?:permalink|posts)\/(\d+)/;
const POST_ID_FROM_ANY_PATH_RE = /(?:permalink|posts)\/(\d+)/;
const POST_ID_FROM_QUERY_RE = /[?&](?:multi_permalinks|story_fbid)=(\d+)/;

export function normalizeActorId(value) {
  const trimmed = String(value ?? '').trim();
  return (trimmed || DEFAULT_ACTOR_ID).replace(/\//g, '~');
}

export function parsePositiveInt(value, fallback, min, max) {
  const str = String(value ?? '').trim();
  if (!/^\d+$/.test(str)) return fallback;
  const parsed = Number.parseInt(str, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function computeMaxChargeUsd(resultsLimit, explicitEnv) {
  if (explicitEnv !== undefined && explicitEnv !== null && String(explicitEnv).trim() !== '') {
    const parsed = Number(explicitEnv);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return Math.max(0.05, Number((resultsLimit * 0.006 + 0.01).toFixed(3)));
}

function numericIdFromUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  const pathMatch = url.match(POST_ID_FROM_ANY_PATH_RE);
  if (pathMatch) return pathMatch[1];
  const queryMatch = url.match(POST_ID_FROM_QUERY_RE);
  if (queryMatch) return queryMatch[1];
  return null;
}

export function extractPostId(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (raw.legacyId !== undefined && raw.legacyId !== null) {
    const legacy = String(raw.legacyId).trim();
    if (/^\d+$/.test(legacy)) return legacy;
  }

  for (const candidate of [raw.url, raw.postUrl]) {
    const parsedId = numericIdFromUrl(candidate);
    if (parsedId) return parsedId;
  }

  if (typeof raw.id === 'number' && Number.isFinite(raw.id)) {
    return String(raw.id);
  }
  if (typeof raw.id === 'string' && raw.id.trim() !== '') {
    return raw.id.trim();
  }

  return null;
}

export function cleanPostUrl(rawUrl, postId) {
  if (typeof rawUrl === 'string' && rawUrl.trim() !== '') {
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        parsed.protocol = 'https:';
        const host = parsed.hostname.toLowerCase();
        const isFacebookHost = host === 'facebook.com' || host.endsWith('.facebook.com');
        if (isFacebookHost && POST_ID_FROM_PATH_RE.test(parsed.pathname)) {
          parsed.search = '';
          parsed.hash = '';
          if (!parsed.pathname.endsWith('/')) {
            parsed.pathname += '/';
          }
        }
        return parsed.toString();
      }
    } catch {
      // Fall through to ID-based permalink fallback below.
    }
  }

  if (postId !== undefined && postId !== null && /^\d+$/.test(String(postId))) {
    return `${DEFAULT_SCRAPE_URL}permalink/${postId}/`;
  }

  return null;
}

export function normalizeTimestamp(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const candidates = [raw.time, raw.timestamp, raw.publishedAt, raw.date, raw.created_at];
  const value = candidates.find(
    (entry) => entry !== undefined && entry !== null && String(entry).trim() !== '',
  );
  if (value === undefined) return null;

  if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return null;
    const ms = numeric < 1e12 ? numeric * 1000 : numeric;
    const date = new Date(ms);
    return Number.isFinite(date.getTime()) ? date.toISOString() : null;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    const parsedMs = Date.parse(trimmed);
    if (!Number.isFinite(parsedMs)) return null;
    return new Date(parsedMs).toISOString();
  }

  return null;
}

function toNonNegativeInt(value) {
  if (typeof value !== 'number' && typeof value !== 'string') return 0;
  if (typeof value === 'string' && value.trim() === '') return 0;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric >= 0 ? Math.floor(numeric) : 0;
}

function firstNonEmptyString(values) {
  for (const value of values) {
    if (typeof value === 'string' && value.trim() !== '') {
      return value.trim();
    }
  }
  return '';
}

export function normalizeApifyPost(raw) {
  if (!raw || typeof raw !== 'object') return null;

  const id = extractPostId(raw);
  const url = cleanPostUrl(raw.url || raw.postUrl, id);
  const created_at = normalizeTimestamp(raw);

  if (!id || !url || !created_at) return null;

  const rawMain = raw.text ?? raw.postText ?? '';
  const mainText = typeof rawMain === 'string' ? rawMain.trim() : '';
  const sharedText = firstNonEmptyString([
    raw.attachedStoryText,
    raw.sharedPostText,
    raw.sharedPost?.text,
  ]);

  let text = mainText;
  if (mainText && sharedText) {
    text = mainText.includes(sharedText) ? mainText : `${mainText}\n\n${sharedText}`;
  } else if (!mainText && sharedText) {
    text = sharedText;
  }

  const reactions = toNonNegativeInt(
    raw.likesCount ?? raw.reactionsCount ?? raw.topReactionsCount ?? raw.reactions ?? 0,
  );
  const comments = toNonNegativeInt(raw.commentsCount ?? raw.comments ?? 0);

  return { id, url, created_at, text, reactions, comments };
}

export function postsEqual(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const left = a[i];
    const right = b[i];
    if (
      !left ||
      !right ||
      left.id !== right.id ||
      left.url !== right.url ||
      left.created_at !== right.created_at ||
      left.text !== right.text ||
      left.reactions !== right.reactions ||
      left.comments !== right.comments
    ) {
      return false;
    }
  }
  return true;
}

export function mergeFeed(
  existingFeed,
  rawItems,
  { maxPosts = DEFAULT_MAX_POSTS, nowIso = new Date().toISOString() } = {},
) {
  const existingPosts = Array.isArray(existingFeed?.posts) ? existingFeed.posts : [];
  const errors = [];
  const incoming = [];

  for (const item of Array.isArray(rawItems) ? rawItems : []) {
    if (
      item &&
      typeof item === 'object' &&
      (typeof item.error === 'string' || typeof item.errorDescription === 'string')
    ) {
      errors.push(item.errorDescription || item.error);
      continue;
    }
    const normalized = normalizeApifyPost(item);
    if (normalized) {
      incoming.push(normalized);
    }
  }

  if (incoming.length === 0) {
    return {
      feed: existingFeed,
      changed: false,
      addedCount: 0,
      updatedCount: 0,
      fetchedCount: 0,
      errors,
    };
  }

  const byId = new Map();
  for (const post of existingPosts) {
    if (post && typeof post.id === 'string') {
      byId.set(post.id, { ...post });
    }
  }

  let addedCount = 0;
  let updatedCount = 0;

  for (const post of incoming) {
    if (byId.has(post.id)) {
      const prev = byId.get(post.id);
      const created_at =
        Date.parse(prev.created_at) === Date.parse(post.created_at)
          ? prev.created_at
          : post.created_at;
      const prevUrlId = numericIdFromUrl(prev.url);
      const nextUrlId = numericIdFromUrl(post.url);
      const url = prevUrlId && nextUrlId && prevUrlId === nextUrlId ? prev.url : post.url;
      const text = post.text === '' && prev.text !== '' ? prev.text : post.text;
      const merged = {
        id: post.id,
        url,
        created_at,
        text,
        reactions: post.reactions,
        comments: post.comments,
      };
      if (
        prev.url !== merged.url ||
        prev.created_at !== merged.created_at ||
        prev.text !== merged.text ||
        prev.reactions !== merged.reactions ||
        prev.comments !== merged.comments
      ) {
        updatedCount += 1;
      }
      byId.set(post.id, merged);
    } else {
      byId.set(post.id, post);
      addedCount += 1;
    }
  }

  const mergedPosts = [...byId.values()]
    .sort((a, b) => {
      const delta = Date.parse(b.created_at) - Date.parse(a.created_at);
      if (delta !== 0) return delta;
      return b.id.localeCompare(a.id);
    })
    .slice(0, maxPosts);

  const changed = !postsEqual(existingPosts, mergedPosts);
  const feed = {
    group: existingFeed?.group || DEFAULT_GROUP_NAME,
    group_url: existingFeed?.group_url || DEFAULT_GROUP_URL,
    updated_at: changed ? nowIso : existingFeed?.updated_at || nowIso,
    posts: mergedPosts,
  };

  return {
    feed,
    changed,
    addedCount,
    updatedCount,
    fetchedCount: incoming.length,
    errors,
  };
}

export async function fetchApifyPosts({
  token,
  actorId = DEFAULT_ACTOR_ID,
  groupUrl = DEFAULT_SCRAPE_URL,
  resultsLimit = DEFAULT_RESULTS_LIMIT,
  maxTotalChargeUsd,
  fetchImpl = fetch,
}) {
  const cleanToken = String(token ?? '').trim();
  if (!cleanToken) {
    throw new Error('APIFY_TOKEN is required to fetch Facebook group posts.');
  }

  const normalizedActor = normalizeActorId(actorId);
  const chargeCap =
    maxTotalChargeUsd !== undefined ? maxTotalChargeUsd : computeMaxChargeUsd(resultsLimit);
  const endpoint =
    `https://api.apify.com/v2/actors/${encodeURIComponent(normalizedActor)}` +
    `/run-sync-get-dataset-items?clean=true&maxItems=${resultsLimit}&maxTotalChargeUsd=${chargeCap}`;

  const response = await fetchImpl(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cleanToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      startUrls: [{ url: groupUrl }],
      resultsLimit,
      viewOption: 'CHRONOLOGICAL',
    }),
    signal: AbortSignal.timeout(290_000),
  });

  if (!response.ok) {
    const rawBody = await response.text().catch(() => '');
    const snippet = rawBody.replaceAll(cleanToken, '[REDACTED]').slice(0, 500).trim();
    throw new Error(
      `Apify request failed with HTTP ${response.status}${snippet ? `: ${snippet}` : ''}`,
    );
  }

  const items = await response.json();
  if (!Array.isArray(items)) {
    throw new Error('Apify response was not a JSON array of dataset items.');
  }

  return items;
}

export async function syncFacebookFeed({
  activityPath = path.resolve('public/activity.json'),
  token,
  actorId = DEFAULT_ACTOR_ID,
  groupUrl = DEFAULT_SCRAPE_URL,
  resultsLimit = DEFAULT_RESULTS_LIMIT,
  maxPosts = DEFAULT_MAX_POSTS,
  maxTotalChargeUsd,
  dryRun = false,
  nowIso = new Date().toISOString(),
  fetchImpl = fetch,
  logger = console,
} = {}) {
  let existingFeed;
  if (fs.existsSync(activityPath)) {
    existingFeed = JSON.parse(fs.readFileSync(activityPath, 'utf8'));
  } else {
    existingFeed = {
      group: DEFAULT_GROUP_NAME,
      group_url: DEFAULT_GROUP_URL,
      updated_at: nowIso,
      posts: [],
    };
  }

  const rawItems = await fetchApifyPosts({
    token,
    actorId,
    groupUrl,
    resultsLimit,
    maxTotalChargeUsd,
    fetchImpl,
  });

  const result = mergeFeed(existingFeed, rawItems, { maxPosts, nowIso });

  if (result.fetchedCount === 0 && result.errors.length > 0) {
    throw new Error(`Apify returned error item(s): ${result.errors.join('; ').slice(0, 500)}`);
  }

  if (result.fetchedCount === 0) {
    logger.warn('No posts returned from Apify; leaving existing feed unchanged.');
  } else if (result.changed && !dryRun) {
    fs.mkdirSync(path.dirname(activityPath), { recursive: true });
    fs.writeFileSync(activityPath, `${JSON.stringify(result.feed, null, 2)}\n`, 'utf8');
  }

  logger.log(
    `Facebook feed sync: fetched=${result.fetchedCount} added=${result.addedCount} updated=${result.updatedCount} changed=${result.changed}`,
  );

  return result;
}

async function main() {
  const token = process.env.APIFY_TOKEN;
  const actorId = process.env.APIFY_ACTOR_ID || DEFAULT_ACTOR_ID;
  const groupUrl = process.env.FACEBOOK_GROUP_URL || DEFAULT_SCRAPE_URL;
  const resultsLimit = parsePositiveInt(
    process.env.RESULTS_LIMIT,
    DEFAULT_RESULTS_LIMIT,
    1,
    20,
  );
  const maxPosts = parsePositiveInt(process.env.MAX_POSTS, DEFAULT_MAX_POSTS, 1, 100);
  const maxTotalChargeUsd = computeMaxChargeUsd(resultsLimit, process.env.APIFY_MAX_CHARGE_USD);
  const activityPath = process.env.ACTIVITY_PATH
    ? path.resolve(process.env.ACTIVITY_PATH)
    : path.resolve('public/activity.json');
  const dryRun = process.env.DRY_RUN === 'true';

  const result = await syncFacebookFeed({
    activityPath,
    token,
    actorId,
    groupUrl,
    resultsLimit,
    maxPosts,
    maxTotalChargeUsd,
    dryRun,
  });

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      `changed=${result.changed ? 'true' : 'false'}\n`,
      'utf8',
    );
  }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error) => {
    const token = process.env.APIFY_TOKEN || '';
    const message = (error instanceof Error ? error.message : String(error)).replaceAll(
      token ? token : '\0',
      '[REDACTED]',
    );
    console.error(`Facebook feed sync failed: ${message}`);
    process.exit(1);
  });
}
