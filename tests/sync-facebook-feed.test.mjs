import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  extractPostId,
  normalizeApifyPost,
  mergeFeed,
  fetchApifyPosts,
  syncFacebookFeed,
  normalizeActorId,
  parsePositiveInt,
  computeMaxChargeUsd,
} from '../scripts/sync-facebook-feed.mjs';

test('extractPostId prefers numeric legacyId, then URL patterns, then id fallback', () => {
  assert.equal(
    extractPostId({
      legacyId: '29628003666833507',
      url: 'https://www.facebook.com/groups/spotsydgclub/posts/1111111/',
      id: 'UzpfSTExMTE6MjIyMg==',
    }),
    '29628003666833507',
  );
  assert.equal(
    extractPostId({
      url: 'https://www.facebook.com/groups/spotsydgclub/posts/29628003666833508/?__cft__=abc',
      id: 'opaque-id',
    }),
    '29628003666833508',
  );
  assert.equal(
    extractPostId({
      url: 'https://www.facebook.com/groups/spotsydgclub/permalink/29628003666833509/',
    }),
    '29628003666833509',
  );
  assert.equal(
    extractPostId({
      postUrl: 'https://www.facebook.com/groups/spotsydgclub/?multi_permalinks=29628003666833510&ref=share',
    }),
    '29628003666833510',
  );
  assert.equal(extractPostId({ id: 'fallback-post-id' }), 'fallback-post-id');
  assert.equal(extractPostId({}), null);
});

test('normalizeApifyPost maps fields, strips tracking params, handles shared posts and epoch timestamps', () => {
  const normalized = normalizeApifyPost({
    legacyId: '30000000000000001',
    url: 'http://www.facebook.com/groups/spotsydgclub/posts/30000000000000001?__cft__=xyz#top',
    time: 1798300800,
    text: 'Check this out!',
    attachedStoryText: 'Winter league starts at 10am.',
    likesCount: 14,
    commentsCount: 3,
  });

  assert.deepEqual(normalized, {
    id: '30000000000000001',
    url: 'https://www.facebook.com/groups/spotsydgclub/posts/30000000000000001/',
    created_at: new Date(1798300800 * 1000).toISOString(),
    text: 'Check this out!\n\nWinter league starts at 10am.',
    reactions: 14,
    comments: 3,
  });

  const mediaOnly = normalizeApifyPost({
    url: 'https://www.facebook.com/groups/spotsydgclub/permalink/30000000000000002/',
    time: '2026-12-26T15:00:00.000Z',
    text: '',
    sharedPostText: 'Shared flyer details',
    likesCount: 0,
    comments: [{ text: 'Nice' }],
  });
  assert.equal(mediaOnly.text, 'Shared flyer details');
  assert.equal(mediaOnly.reactions, 0);
  assert.equal(mediaOnly.comments, 0);

  const emptyMedia = normalizeApifyPost({
    legacyId: '30000000000000003',
    time: '2026-12-26T16:00:00.000Z',
    text: '',
  });
  assert.equal(emptyMedia.text, '');
  assert.equal(
    emptyMedia.url,
    'https://www.facebook.com/groups/spotsydgclub/permalink/30000000000000003/',
  );

  assert.equal(normalizeApifyPost({ legacyId: '1', time: 'not-a-date' }), null);
  assert.equal(normalizeApifyPost({ legacyId: '2' }), null);
});

test('mergeFeed deduplicates Muse posts without timezone/url churn, updates counts, sorts newest-first, and caps at 20', () => {
  const existingPosts = Array.from({ length: 20 }, (_, i) => ({
    id: String(2000 + i),
    url: `https://facebook.com/groups/spotsydgclub/permalink/${2000 + i}/`,
    created_at: new Date(Date.UTC(2026, 11, 20 - i, 12, 0, 0)).toISOString().replace('Z', '+00:00'),
    text: `Post ${i}`,
    reactions: 2,
    comments: 1,
  }));
  existingPosts[0].created_at = '2026-12-20T07:00:00.000-05:00'; // equals 2026-12-20T12:00:00.000Z

  const existingFeed = {
    group: 'Spotsy Disc Golf Club',
    group_url: 'https://facebook.com/groups/217219268338670/',
    updated_at: '2026-12-22T09:51:56.062005+00:00',
    posts: existingPosts,
  };

  // Identical content in Apify format produces changed: false
  const noOp = mergeFeed(
    existingFeed,
    [
      {
        legacyId: '2000',
        url: 'https://www.facebook.com/groups/spotsydgclub/posts/2000/',
        time: '2026-12-20T12:00:00.000Z',
        text: 'Post 0',
        likesCount: 2,
        commentsCount: 1,
      },
    ],
    { maxPosts: 20, nowIso: '2026-12-27T12:00:00.000Z' },
  );
  assert.equal(noOp.changed, false);
  assert.equal(noOp.addedCount, 0);
  assert.equal(noOp.updatedCount, 0);
  assert.equal(noOp.feed.updated_at, existingFeed.updated_at);
  assert.equal(noOp.feed.posts[0].created_at, '2026-12-20T07:00:00.000-05:00');
  assert.equal(noOp.feed.posts[0].url, existingPosts[0].url);

  // Updated counts + brand new post triggers change, keeps max 20, preserves older text if blank
  const merged = mergeFeed(
    existingFeed,
    [
      {
        legacyId: '2000',
        url: 'https://www.facebook.com/groups/spotsydgclub/posts/2000/',
        time: '2026-12-20T12:00:00.000Z',
        text: '',
        likesCount: 9,
        commentsCount: 4,
      },
      {
        legacyId: '3000',
        url: 'https://www.facebook.com/groups/spotsydgclub/posts/3000/',
        time: '2026-12-27T01:00:00.000Z',
        text: 'Brand new workday announcement',
        likesCount: 5,
        commentsCount: 2,
      },
    ],
    { maxPosts: 20, nowIso: '2026-12-27T12:00:00.000Z' },
  );
  assert.equal(merged.changed, true);
  assert.equal(merged.addedCount, 1);
  assert.equal(merged.updatedCount, 1);
  assert.equal(merged.feed.updated_at, '2026-12-27T12:00:00.000Z');
  assert.equal(merged.feed.posts.length, 20);
  assert.equal(merged.feed.posts[0].id, '3000');
  assert.equal(merged.feed.posts[1].id, '2000');
  assert.equal(merged.feed.posts[1].text, 'Post 0');
  assert.equal(merged.feed.posts[1].reactions, 9);
  assert.equal(merged.feed.posts[1].comments, 4);

  // Empty response leaves existing feed untouched
  const empty = mergeFeed(existingFeed, [], { maxPosts: 20, nowIso: '2026-12-27T12:00:00.000Z' });
  assert.equal(empty.changed, false);
  assert.equal(empty.feed, existingFeed);
});

test('fetchApifyPosts uses Bearer header, omits onlyPostsNewerThan, normalizes actor ID, and redacts token on errors', async () => {
  const secretToken = 'apify_api_super_secret_token_123';
  let capturedUrl = '';
  let capturedInit;

  const items = await fetchApifyPosts({
    token: secretToken,
    actorId: 'apify/facebook-groups-scraper',
    groupUrl: 'https://www.facebook.com/groups/spotsydgclub/',
    resultsLimit: 5,
    maxTotalChargeUsd: 0.05,
    fetchImpl: async (url, init) => {
      capturedUrl = url;
      capturedInit = init;
      return {
        ok: true,
        json: async () => [{ legacyId: '123', time: '2026-12-27T00:00:00Z', text: 'Hello' }],
      };
    },
  });

  assert.equal(items.length, 1);
  assert.equal(capturedUrl.includes('apify~facebook-groups-scraper'), true);
  assert.equal(capturedUrl.includes('maxItems=5'), true);
  assert.equal(capturedUrl.includes('maxTotalChargeUsd=0.05'), true);
  assert.equal(capturedUrl.includes('token='), false);
  assert.equal(capturedUrl.includes(secretToken), false);
  assert.equal(capturedInit.headers.Authorization, `Bearer ${secretToken}`);

  const body = JSON.parse(capturedInit.body);
  assert.deepEqual(body, {
    startUrls: [{ url: 'https://www.facebook.com/groups/spotsydgclub/' }],
    resultsLimit: 5,
    viewOption: 'CHRONOLOGICAL',
  });
  assert.equal('onlyPostsNewerThan' in body, false);

  await assert.rejects(
    fetchApifyPosts({
      token: secretToken,
      fetchImpl: async () => ({
        ok: false,
        status: 401,
        text: async () => `Invalid token ${secretToken}`,
      }),
    }),
    (err) => {
      assert.match(err.message, /HTTP 401/);
      assert.equal(err.message.includes(secretToken), false);
      assert.equal(err.message.includes('[REDACTED]'), true);
      return true;
    },
  );

  assert.equal(normalizeActorId(' apify/facebook-groups-scraper '), 'apify~facebook-groups-scraper');
  assert.equal(parsePositiveInt('50', 5, 1, 20), 20);
  assert.equal(parsePositiveInt('0', 5, 1, 20), 5);
  assert.equal(parsePositiveInt('abc', 5, 1, 20), 5);
  assert.equal(computeMaxChargeUsd(5), 0.05);
  assert.equal(computeMaxChargeUsd(10), 0.07);
  assert.equal(computeMaxChargeUsd(5, '0.12'), 0.12);
});

test('syncFacebookFeed writes changes to disk, skips unchanged writes, and fails safely on Apify error items', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spotsy-feed-sync-'));
  const activityPath = path.join(dir, 'activity.json');
  const initialFeed = {
    group: 'Spotsy Disc Golf Club',
    group_url: 'https://facebook.com/groups/217219268338670/',
    updated_at: '2026-12-22T09:51:56.062005+00:00',
    posts: [
      {
        id: '100',
        url: 'https://facebook.com/groups/spotsydgclub/permalink/100/',
        created_at: '2026-12-21T12:00:00.000-05:00',
        text: 'Existing post',
        reactions: 3,
        comments: 1,
      },
    ],
  };
  const originalContent = `${JSON.stringify(initialFeed, null, 2)}\n`;
  fs.writeFileSync(activityPath, originalContent, 'utf8');

  const quietLogger = { log() {}, warn() {} };

  try {
    // 1. Unchanged feed does not rewrite file
    const unchanged = await syncFacebookFeed({
      activityPath,
      token: 'test-token',
      nowIso: '2026-12-27T12:00:00.000Z',
      logger: quietLogger,
      fetchImpl: async () => ({
        ok: true,
        json: async () => [
          {
            legacyId: '100',
            url: 'https://www.facebook.com/groups/spotsydgclub/posts/100/',
            time: '2026-12-21T17:00:00.000Z',
            text: 'Existing post',
            likesCount: 3,
            commentsCount: 1,
          },
        ],
      }),
    });
    assert.equal(unchanged.changed, false);
    assert.equal(fs.readFileSync(activityPath, 'utf8'), originalContent);

    // 2. Changed feed writes updated JSON
    const changed = await syncFacebookFeed({
      activityPath,
      token: 'test-token',
      nowIso: '2026-12-27T12:05:00.000Z',
      logger: quietLogger,
      fetchImpl: async () => ({
        ok: true,
        json: async () => [
          {
            legacyId: '101',
            url: 'https://www.facebook.com/groups/spotsydgclub/posts/101/',
            time: '2026-12-27T10:00:00.000Z',
            text: 'New post',
            likesCount: 7,
            commentsCount: 0,
          },
        ],
      }),
    });
    assert.equal(changed.changed, true);
    const saved = JSON.parse(fs.readFileSync(activityPath, 'utf8'));
    assert.equal(saved.updated_at, '2026-12-27T12:05:00.000Z');
    assert.equal(saved.posts.length, 2);
    assert.equal(saved.posts[0].id, '101');
    const savedSnapshot = fs.readFileSync(activityPath, 'utf8');

    // 3. Error-only dataset throws and leaves file untouched
    await assert.rejects(
      syncFacebookFeed({
        activityPath,
        token: 'test-token',
        logger: quietLogger,
        fetchImpl: async () => ({
          ok: true,
          json: async () => [{ error: 'no_items', errorDescription: 'Group temporarily blocked' }],
        }),
      }),
      /Group temporarily blocked/,
    );
    assert.equal(fs.readFileSync(activityPath, 'utf8'), savedSnapshot);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
