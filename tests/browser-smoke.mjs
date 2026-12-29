// Smoke-test the signed-out production bundle. For authenticated flows see league-night.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.DEMO_URL || (process.env.GITHUB_ACTIONS === 'true'
  ? 'http://127.0.0.1:4173/Spotsy-Disc-Golf-Club/'
  : 'http://127.0.0.1:4173/');
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: ['--disable-gpu'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
const errors = [];
const page = await context.newPage();
page.setDefaultTimeout(12000);
page.on('pageerror', (error) => errors.push(error.message));
await page.route('**/*', (route) =>
  new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort(),
);
const nav = (name) => page.getByRole('button', { name, exact: true }).click();
async function checkScreen() {
  assert.doesNotMatch(
    await page.locator('body').innerText(),
    /Firestore|Firebase|sample-thursday|member ID|\bUID\b|prototype|synthetic|local data only|Run league night|Manage club/i,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
try {
  await page.goto(base);
  await page.getByRole('heading', { name: 'Spotsy Disc Golf Club', exact: true }).waitFor();
  await checkScreen();
  const payload = page.waitForResponse((r) => r.url().includes('activity.json'));
  await page.reload();
  const feed = await (await payload).json();
  assert.deepEqual(feed, JSON.parse(fs.readFileSync('public/activity.json', 'utf8')));
  await nav('Community');
  await page.getByRole('searchbox').waitFor();
  await checkScreen();
  await nav('Play');
  await page.getByText('Upcoming events').waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(), /Sign in to see/);
  await nav('League check-in');
  await page.getByText(/No Google account/).waitFor();
  await checkScreen();
  await nav('Casual rounds');
  await page.getByText('Find a casual round').waitFor();
  await checkScreen();
  for (const tab of ['Club', 'Membership', 'Contact', 'Courses']) {
    await nav(tab);
    if (tab === 'Club') {
      await page.getByText(/start from the short white tees and aim for the red baskets/).waitFor();
      await page.getByText('Rules, etiquette and beginner layouts').click();
      await page.getByText('Loriella Park (White Tees → Red Baskets)', { exact: true }).waitFor();
    }
    if (tab === 'Courses') {
      // Hash navigation can finish after the button click resolves.
      await page.getByRole('heading', { name: 'Local Disc Golf Courses' }).waitFor();
      const cards = page.getByRole('article');
      assert.equal(await cards.count(), 8);
      await cards.filter({ hasText: 'Loriella Park' }).getByText(/White tees are short and red tees are long/).waitFor();
      const galleries = new Set();
      for (const card of await cards.all()) {
        const source = await card
          .getByRole('link', { name: /on UDisc$/ })
          .filter({ hasText: 'UDisc' })
          .getAttribute('href');
        const photos = await card.getByRole('link', { name: /photos on UDisc$/ }).getAttribute('href');
        assert.match(source, /^https:\/\/udisc\.com\/courses\/[^/]+$/);
        assert.equal(photos, source + '/photos');
        galleries.add(photos);
      }
      assert.equal(galleries.size, 8);
      for (const src of await page
        .locator('article img')
        .evaluateAll((images) => images.map((img) => img.src))) {
        assert.ok(src.startsWith('data:image/') || new URL(src).origin === new URL(base).origin);
      }
      await page.setViewportSize({ width: 360, height: 800 });
      await cards.first().locator('summary').click();
      await cards.first().getByRole('list').waitFor();
      await checkScreen();
      await page.setViewportSize({ width: 1280, height: 900 });
    }
    await checkScreen();
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await nav('Play');
  await nav('League check-in');
  await page.getByText(/No Google account/).waitFor();
  await checkScreen();
  await page.goto(new URL('?leagueCheckIn=sample-thursday', base).href);
  await page.getByRole('heading', { name: 'Thursday Night League' }).waitFor();
  await page.getByRole('button', { name: 'Sign in with Google', exact: true }).waitFor();
  await checkScreen();
  assert.deepEqual(errors, []);
  console.log('PASS signed-out navigation, community feed, mobile league and player link');
} finally {
  await browser.close();
}
