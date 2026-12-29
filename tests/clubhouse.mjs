// Run only via emulators:exec on the disposable demo project. No external accounts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serveLeague } from './league-server.mjs';

assert.equal(process.env.GCLOUD_PROJECT, 'demo-spotsy');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
const server = await serveLeague();
const base = 'http://localhost:4175/';
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  args: ['--disable-gpu'],
});
const staffEmail = fs.readFileSync('src/lib/firebase.ts', 'utf8').match(/MAINTAINER_EMAIL = '([^']+)'/)[1];
const button = (page, name) => page.getByRole('button', { name, exact: true }).first();
const wait = (page, text) =>
  page.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor();
const errors = [],
  pages = [];
async function visit(identity) {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 950 },
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) => {
    const origin = new URL(route.request().url()).origin;
    if ([new URL(base).origin, 'http://127.0.0.1:9099', 'http://127.0.0.1:8080'].includes(origin))
      return route.continue();
    errors.push('Non-local request: ' + origin);
    return route.abort();
  });
  await context.route('**/activity.json', (route) =>
    route.fulfill({
      json: {
        updated_at: '2026-12-25T17:00:00Z',
        posts: Array.from({ length: 20 }, (_, i) => ({
          id: String(90000 + i),
          url: 'https://www.facebook.com/groups/example',
          created_at: '2026-12-23T14:00:00Z',
          text:
            i === 0
              ? 'Winter League at Loriella Park Dec 26\nMeet by the pavilion.'
              : i === 1
                ? 'Sunday doubles organizer update'
                : i === 2
                  ? 'Next workday at Wilderness Ridge'
                  : 'Club news ' + i,
        })),
      },
    }),
  );
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
  if (identity)
    await page.addInitScript(
      (person) => sessionStorage.setItem('league-test', JSON.stringify(person)),
      identity,
    );
  await page.clock.setFixedTime(new Date('2026-12-28T17:00:00Z'));
  await page.goto(base);
  await button(page, 'Sign in with Google').waitFor();
  if (identity) await button(page, 'Sign in with Google').click();
  return page;
}
try {
  const maintainer = await visit({ sub: 'builder', email: staffEmail, name: 'Site Builder' }, base, 1400);
  const presidentEmail = 'president@example.test';
  const bob = await visit({ sub: 'organizer', email: presidentEmail, name: 'League Organizer' }, base, 1400);
  await wait(bob, 'League Organizer');
  assert.equal(await button(bob, 'Manage club').count(), 0);
  await button(maintainer, 'Manage club').click();
  await button(maintainer, 'Practice data').waitFor();
  await button(maintainer, 'President access').click();
  await maintainer.getByLabel('President’s Google email').fill(presidentEmail);
  maintainer.once('dialog', (d) => d.accept());
  await button(maintainer, 'Give president access').click();
  await wait(maintainer, presidentEmail);
  await button(bob, 'Manage club').click();
  await button(bob, 'Club information').click();
  await bob.getByLabel('Club email').fill('hello@example.test');
  await bob.getByLabel('Dues, payment and tag pickup').fill('Test dues at the table');
  await button(bob, 'Publish changes').click();
  await wait(bob, 'Club information published.');
  const guest = await visit();
  await guest.setViewportSize({ width: 390, height: 844 });
  const screen = async (name) => {
    assert.ok(
      await guest.evaluate(
        () => document.querySelector('main>div.overflow-y-auto').scrollWidth <= innerWidth,
      ),
      'mobile width ' + name,
    );
    if (process.env.LEAGUE_SHOTS)
      await guest.screenshot({ path: process.env.LEAGUE_SHOTS + '/' + name + '.png' });
  };
  await wait(guest, 'Winter League at Loriella');
  await screen('before');
  await button(guest, 'Club').click();
  await guest.getByRole('link', { name: 'Ask a question' }).click();
  assert.equal(await guest.getByText('hello@example.test').getAttribute('href'), 'mailto:hello@example.test');
  await button(guest, 'Membership').click();
  await wait(guest, 'Test dues at the table');
  await button(guest, 'Community').click();
  await wait(guest, '20 recent posts');
  await guest.getByRole('searchbox').fill('Winter League at Loriella');
  await guest.getByRole('link', { name: 'Post link' }).first().click();
  await guest.waitForURL(/#\/community\/\d+$/);
  await guest.reload();
  await wait(guest, 'pavilion');
  assert.equal(await guest.getByRole('article').count(), 1);
  await screen('post');
  const original = guest.url();
  await bob.goto(original);
  await button(bob, 'Feature on homepage').click();
  await bob.getByLabel('Homepage announcement').fill('Meet by the pavilion');
  await button(bob, 'Publish announcement').click();
  await wait(bob, 'Announcement published.');
  await button(bob, 'Add to calendar').click();
  const modal = bob.locator('form');
  assert.equal(await modal.locator('input[type=date]').inputValue(), '2026-12-26');
  assert.equal(await modal.locator('select').nth(1).inputValue(), 'loriella-park');
  await modal.locator('input[type=date]').fill('2027-01-09');
  await modal.locator('input[type=time]').fill('10:00');
  await modal.locator('input[type=text]').fill('Saturday Winter League');
  await modal.locator('textarea').fill('Meet at the pavilion by 9:45 AM.');
  await button(bob, 'Publish event').click();
  await wait(bob, 'Added to the public calendar.');
  await button(guest, 'Home').click();
  await wait(guest, 'Meet by the pavilion');
  await wait(guest, 'Saturday Winter League');
  await screen('home');
  await guest.setViewportSize({ width: 1280, height: 900 });
  await screen('desktop');
  await guest.setViewportSize({ width: 360, height: 800 });
  await guest.getByRole('link', { name: 'Saturday Winter League' }).click();
  await guest.waitForURL(/#\/play\/event-/);
  await guest.reload();
  await wait(guest, 'Meet at the pavilion by 9:45 AM.');
  await screen('event');
  console.log(
    'PASS signed-out phone, contact, membership, post search, permalinks, pinning, event suggestions and public calendar',
  );
  await button(bob, 'Community').click();
  bob.once('dialog', (d) => d.accept());
  await button(bob, 'Hide post').click();
  await wait(bob, '19 recent posts');
  await button(guest, 'Community').click();
  await wait(guest, '19 recent posts');
  await button(bob, 'Review hidden posts').click();
  await button(bob, 'Restore post').click();
  await wait(guest, '20 recent posts');
  await button(bob, 'Play').click();
  await button(bob, 'Casual rounds').click();
  await button(bob, 'Organize a Round').click();
  await bob.locator('input[type=date]').fill('2027-01-10');
  await bob.locator('input[type=time]').fill('11:00');
  await bob.getByLabel(/List the course/).check();
  await bob.locator('textarea').fill('Private meetup instructions');
  await button(bob, 'Post Casual Round').click();
  await button(guest, 'Club').click();
  await guest.getByRole('link', { name: 'Find a beginner-friendly round' }).click();
  await wait(guest, 'Beginners welcome');
  assert.doesNotMatch(
    await guest.locator('body').innerText(),
    /Private meetup|League Organizer|example.test/,
  );
  await screen('round');
  const player = await visit({ sub: 'player1', email: 'first@example.test', name: 'Second player' });
  await wait(player, 'Second player');
  await button(player, 'Play').click();
  await button(player, 'Casual rounds').click();
  await button(player, 'Join Card').click();
  await wait(guest, '2 open');
  await button(player, 'Leave Card').click();
  await wait(guest, '3 open');
  await button(bob, 'Cancel Round').click();
  await wait(guest, 'No matching public rounds');

  assert.deepEqual(errors, []);
  console.log('PASS post hide and restore, opt-in casual listing, withheld player names and notes');
} catch (e) {
  console.error(e.stack.slice(0, 800), errors.slice(0, 3));
  for (const p of pages) console.error((await p.locator('body').innerText()).slice(-480));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
