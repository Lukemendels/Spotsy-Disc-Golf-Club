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
const wait = (page, text) => page.getByText(text, { exact: false }).filter({ visible: true }).first().waitFor();
async function phoneView(page, name, selector) {
  await page.setViewportSize({ width: 390, height: 844 });
  await checkCopy(page);
  if (selector) {
    await page
      .locator(selector)
      .first()
      .evaluate((el) => el.scrollIntoView({ block: 'start' }));
  } else {
    await page.locator('main > div.overflow-y-auto').evaluate((el) => el.scrollTo(0, 0));
  }
  if (process.env.LEAGUE_SHOTS) await page.screenshot({ path: process.env.LEAGUE_SHOTS + '/' + name + '.png' });
  await page.setViewportSize({ width: 1400, height: 950 });
}
async function capture(page, name) {
  if (!process.env.LEAGUE_SHOTS) return;
  await page.evaluate(() => {
    document.querySelector('main > div.overflow-y-auto')?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  });
  await page.screenshot({ path: process.env.LEAGUE_SHOTS + '/' + name + '.png' });
}
const pages = [];
const errors = [];
const checkCopy = async (page) => {
  const body = await page.locator('body').innerText();
  assert.doesNotMatch(
    body.replace('synthetic-udisc.xlsx / Synthetic Results', ''),
    /Firestore|Firebase|sample-thursday|member ID|\bUID\b|guest-[0-9a-f]{8}|\b[a-zA-Z0-9_-]{27,}\b|prototype|synthetic|local data only/i,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page overflows screen');
};
async function visit(identity, path, width) {
  const context = await browser.newContext({
    timezoneId: 'America/New_York',
    viewport: { width, height: width < 600 ? 844 : 950 },
    serviceWorkers: 'block',
  });
  await context.route('**/*', (route) => {
    const origin = new URL(route.request().url()).origin;
    if ([new URL(base).origin, 'http://127.0.0.1:9099', 'http://127.0.0.1:8080'].includes(origin))
      return route.continue();
    errors.push('Non-local request: ' + origin);
    return route.abort();
  });
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(20000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160));
  });
  await page.addInitScript((person) => sessionStorage.setItem('league-test', JSON.stringify(person)), identity);
  const time = { builder: '17:10', organizer: '17:15', playerone: '17:22', playertwo: '17:25', guest: '17:41' }[
    identity.sub
  ];
  await page.clock.setFixedTime(new Date('2026-12-17T' + time + ':00-05:00'));
  await page.goto(path);
  await checkCopy(page);
  await button(page, 'Sign in with Google').waitFor();
  if (identity.sub === 'playerone') await capture(page, 'start');
  await button(page, 'Sign in with Google').click();
  return page;
}
async function profile(page, username) {
  await page.getByLabel('Display name').waitFor();
  await page.getByLabel('Display name').fill('Alex River');
  await page.getByLabel('UDisc username (optional)').fill(username);
  assert.equal(await page.getByLabel('UDisc username (optional)').inputValue(), username);
  await button(page, 'Save profile').click();
  await wait(page, 'Profile saved.');
  assert.equal(await page.getByLabel('UDisc username (optional)').inputValue(), username);
}
async function checkIn(page, division, tag, other, ace = false) {
  await page.getByLabel('Division', { exact: true }).selectOption(division);
  await page.getByLabel('Spotsy tag (optional)').fill(String(tag));
  await page.getByLabel('Stafford tag (optional)').fill(String(other));
  if (ace) await page.getByLabel('Request ace-pot entry').check();
  if (ace) await capture(page, 'entry');
  await button(page, 'Check in for league').click();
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
  await button(bob, 'Beginner Signups').click();
  await wait(bob, 'No beginner signups');
  await button(bob, 'Newsletter Emails').click();
  await wait(bob, 'No newsletter');
  for (const name of ['Practice data', 'President access']) assert.equal(await button(bob, name).count(), 0);
  await button(bob, 'New Club Event').click();
  await bob.getByPlaceholder('e.g., Thursday Night League').fill('Club workday');
  await bob.locator('input[type=date]').fill('2026-12-19');
  await bob.locator('textarea').fill('Meet at the practice basket.');
  await button(bob, 'Save Event').click();
  await button(bob, 'Manage Events (1)').click();
  await bob.getByRole('heading', { name: 'Club workday' }).waitFor();
  await button(maintainer, 'Manage Events (1)').waitFor();
  bob.once('dialog', (d) => d.accept());
  await button(bob, 'Delete').click();
  await button(maintainer, 'Manage Events (0)').waitFor();
  console.log('PASS president assignment, club controls and shared calendar create/delete');
  const ops = async () => button(bob, 'Run league night').click();
  await ops();
  await button(bob, 'Open check-in').waitFor();
  await checkCopy(bob);
  const first = await visit(
    { sub: 'playerone', email: 'first@example.test', name: 'Alex River' },
    base + '?leagueCheckIn=thursday',
    390,
  );
  await profile(first, 'sample.alex.a');
  await wait(first, 'hasn’t opened');
  await button(bob, 'Open check-in').click();
  const link = await bob.getByRole('link', { name: 'Player check-in' }).getAttribute('href');
  assert.equal(link, first.url());
  await capture(bob, 'open');
  await phoneView(bob, 'organizer');
  await checkIn(first, 'MA3', 29, 18, true);
  await wait(first, 'You’re checked in');
  await wait(first, 'Pay at the table');
  await wait(bob, 'Ace pot requested');
  await capture(first, 'unpaid');
  await bob.setViewportSize({ width: 360, height: 800 });
  const paidBox = bob.getByLabel('Confirm ace pot for Alex River');
  await paidBox.check();
  assert.ok(await paidBox.evaluate((el) => el.getBoundingClientRect().right <= innerWidth));
  assert.ok(await bob.locator('table').evaluate((el) => el.scrollWidth <= el.parentElement.clientWidth));
  await bob.setViewportSize({ width: 1400, height: 950 });
  await wait(first, 'Ace pot paid');
  await checkCopy(first);
  assert.equal(await first.getByText('Run league night').count(), 0);

  console.log('PASS early arrival, phone check-in, live roster and payment confirmation');
  const second = await visit({ sub: 'playertwo', email: 'second@example.test', name: 'Alex River' }, link, 360);
  await profile(second, 'sample.alex.b');
  await checkIn(second, 'MA4', 2, 4);
  await wait(second, 'You’re checked in');
  await wait(bob, '@sample.alex.b');
  const tag = bob.getByLabel('Spotsy tag for Alex River · @sample.alex.a');
  await tag.fill('10000');
  await tag.press('Enter');
  await wait(bob, 'Tags must be whole numbers');
  assert.equal(await tag.inputValue(), '29');
  await tag.fill('2');
  await tag.press('Enter');
  await wait(bob, 'More than one player entered Spotsy #2');
  await tag.fill('24');
  await tag.press('Enter');
  await wait(first, 'Spotsy #24');
  await wait(second, 'Spotsy #2');
  await capture(first, 'paid');
  await capture(bob, 'roster');
  await phoneView(bob, 'names', 'table');
  await first.reload();
  await wait(first, 'Ace pot paid');
  await wait(first, 'Spotsy #24');
  await checkCopy(bob);
  console.log('PASS same-name players, tag validation, correction, reload');
  await button(bob, 'Results').click();
  await wait(bob, 'Finalize cards before importing scores');
  assert.equal(await bob.locator('input[type=file]').count(), 0);
  await button(bob, 'Check-in').click();
  await bob.getByText('Add a walk-up', { exact: false }).click();
  for (let n = 3; n <= 11; n++) {
    await bob.clock.setFixedTime(new Date('2026-12-17T17:' + (26 + n) + ':00-05:00'));
    const name = n === 3 ? 'Morgan Meadow' : 'Sample Player ' + n;
    await bob.getByLabel('Guest name').fill(name);
    await bob.getByLabel('UDisc username (optional)').fill(n === 3 ? 'sample.morgan' : 'sample.player.' + n);
    await button(bob, 'Add guest').click();
    await wait(bob, 'Choose a division to finish');
    await checkIn(bob, n < 7 ? 'MA3' : 'MA2', n, '');
    await wait(bob, name + ' is checked in.');
    await wait(bob, n + ' checked in ·');
  }
  assert.equal(await bob.locator('tbody tr').count(), 11);
  await checkCopy(bob);
  const guest = await visit({ sub: 'guest', email: 'guest@example.test', name: 'Morgan Meadow' }, link, 390);
  await guest.getByText('Already checked in at the table?').click();
  await guest.getByLabel('Guest name').selectOption({ label: 'Morgan Meadow' });
  await button(guest, 'Ask to link my check-in').click();
  await wait(guest, 'reviewing your request');
  await button(bob, 'Link player').click();
  await wait(bob, 'Player linked.');
  await wait(guest, 'You’re checked in');
  await wait(guest, 'Spotsy #3');
  await checkCopy(guest);
  assert.equal(await bob.locator('tbody tr').count(), 11);
  await bob.getByText('Add a walk-up', { exact: false }).click();
  await capture(bob, 'table');
  await phoneView(bob, 'numbers');
  console.log('PASS 11 checked in including 9 assisted walk-ups');
  await bob.clock.setFixedTime(new Date('2026-12-17T17:45:00-05:00'));
  await button(bob, 'Cards').click();
  await button(bob, 'Build cards').click();
  await wait(first, 'Check-in is closed');
  assert.equal(await first.getByLabel('Division', { exact: true }).count(), 0);
  await button(bob, 'Finalize cards').click();
  await wait(bob, 'Copy call-out');
  await wait(first, 'Cards are ready');
  await checkCopy(bob);
  await capture(bob, 'cards');
  await phoneView(bob, 'holes', 'main section:nth-of-type(2)');
  await capture(first, 'listen');
  const callout = await bob.locator('ol li').allInnerTexts();
  assert.equal(callout.length, 3);
  assert.deepEqual(
    callout.map((s) => s.match(/Hole (\d+)/)[1]),
    ['1', '3', '5'],
  );
  console.log('PASS closed, built, finalized', callout);
  await button(bob, 'Results').click();
  await bob.clock.setFixedTime(new Date('2026-12-17T20:00:00-05:00'));
  const upload = async () => bob.getByLabel('Upload UDisc XLSX').setInputFiles('tests/fixtures/synthetic-udisc.xlsx');
  await upload();
  const match = bob.getByLabel('Match row 1', { exact: true });
  await match.waitFor();
  await capture(bob, 'review');
  await phoneView(bob, 'matches', 'main section:nth-of-type(2)');
  const firstMatch = await match.inputValue();
  await match.selectOption('exclude');
  assert.equal(await button(bob, 'Save results').isDisabled(), true);
  await match.selectOption(firstMatch);
  await checkCopy(bob);
  await button(bob, 'Save results').click();
  await wait(bob, '11 scores saved');
  await wait(first, 'Scores are in');
  await wait(bob, '#2 → Alex River · @sample.alex.a');
  await wait(bob, '#4 → Alex River · @sample.alex.a');
  await wait(bob, 'Alex River · @sample.alex.a · Hole 2 · Entry paid');
  await checkCopy(bob);
  await capture(bob, 'results');
  await phoneView(bob, 'stafford', 'main section h4:text-is("Stafford")');
  await phoneView(bob, 'handoff', 'main section h3');
  await capture(first, 'finish');
  await bob.reload();
  await ops();
  await wait(bob, '11 scores saved');
  await wait(bob, '#4 → Alex River · @sample.alex.a');
  await upload();
  await button(bob, 'Save results').click();
  await wait(bob, 'These scores are already saved');
  await checkCopy(bob);
  console.log('PASS real XLSX upload, 11 results, tag handoff, ace, persistence and repeat upload');
  await button(bob, 'Dashboard').click();
  maintainer.once('dialog', (d) => d.accept());
  await button(maintainer, 'Remove access').click();
  await wait(maintainer, 'No president assigned');
  await button(bob, 'Run league night').waitFor({ state: 'detached' });
  assert.equal(await button(bob, 'Manage club').count(), 0);
  await button(maintainer, 'Run league night').click();
  await wait(maintainer, '11 scores saved');
  console.log('PASS live removal of the president role without changing scores or maintainer access');
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(e.message, errors);
  for (const p of pages) console.error((await p.locator('body').innerText()).slice(-950));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
