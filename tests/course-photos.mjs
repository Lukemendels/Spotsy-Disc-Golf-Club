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
  const page = await context.newPage();
  pages.push(page);
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)));
  if (identity)
    await page.addInitScript(
      (person) => sessionStorage.setItem('league-test', JSON.stringify(person)),
      identity,
    );
  await page.goto(base);
  await button(page, 'Sign in with Google').waitFor();
  if (identity) await button(page, 'Sign in with Google').click();
  return page;
}
async function fixture(page, color, type = 'png') {
  const data = await page.evaluate(
    ({ color, type }) => {
      const c = document.createElement('canvas');
      c.width = 1200;
      c.height = 1800;
      const ctx = c.getContext('2d');
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, 1200, 1800);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, 1200, 250);
      if (type === 'jpeg') {
        const pixels = ctx.getImageData(0, 0, c.width, c.height);
        for (let i = 0; i < pixels.data.length; i += 4) {
          pixels.data[i] = (i * 743) % 197;
          pixels.data[i + 1] = (i * 307) % 251;
          pixels.data[i + 2] = i % 173;
        }
        ctx.putImageData(pixels, 0, 0);
      }
      return c.toDataURL('image/' + type, 0.96).split(',')[1];
    },
    { color, type },
  );
  return { name: 'private-name.' + type, mimeType: 'image/' + type, buffer: Buffer.from(data, 'base64') };
}
const file = (p) => p.locator('input[type=file]');
const course = (p) => p.getByRole('combobox', { name: 'Course', exact: true });
const publish = (p) => button(p, 'Publish photo').click();
const preview = async (p, image, description) => {
  await file(p).setInputFiles(image);
  await p.getByLabel('Photo description (optional)').fill(description);
  await p.getByText(/Preview for/).waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
};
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
  await button(bob, 'Course photos').click();
  await bob.setViewportSize({ width: 390, height: 844 });
  await wait(bob, 'No featured photo yet.');
  assert.equal(await course(bob).locator('option').count(), 8);
  const guest = await visit();
  await button(guest, 'Courses').click();
  const cards = guest.getByRole('article');
  await cards.nth(7).waitFor();
  const loriella = cards.filter({ hasText: 'Loriella Park' });
  const ridge = cards.filter({ hasText: 'Wilderness Ridge' });
  assert.equal(await button(guest, 'Manage club').count(), 0);
  await file(bob).setInputFiles({ name: 'fake.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('<svg/>') });
  await wait(bob, 'Choose a JPG');
  assert.equal(await button(bob, 'Publish photo').count(), 0);
  await file(bob).setInputFiles({
    name: 'huge.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.alloc(16 * 1024 * 1024),
  });
  await wait(bob, 'smaller than 15 MB');
  const first = await fixture(bob, 'green'),
    second = await fixture(bob, 'blue', 'webp'),
    third = await fixture(bob, 'red', 'jpeg');
  await preview(bob, first, 'The first tee');
  await bob.getByLabel('Photographer (optional)').fill('Club volunteer');
  assert.equal(await cards.locator('img').count(), 0);
  await publish(bob);
  await wait(bob, 'Loriella Park photo published.');
  await loriella.getByText('Photo by Club volunteer').waitFor();
  const published = loriella.getByAltText('The first tee');
  await published.scrollIntoViewIfNeeded();
  assert.deepEqual(
    await published.evaluate(async (img) => {
      await img.decode();
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.drawImage(img, 0, 0);
      return [
        img.naturalWidth,
        img.naturalHeight,
        img.src.startsWith('data:image/jpeg;base64,'),
        ctx.getImageData(1, 1, 1, 1).data[1] > 100,
      ];
    }),
    [960, 540, true, true],
  );
  assert.equal(await cards.locator('img').count(), 1);
  console.log(
    'PASS mobile president, eight courses, invalid and oversize rejection, private preview, public crop, description and credit',
  );
  await guest.reload();
  await button(guest, 'Courses').click();
  await published.waitFor();
  await course(bob).selectOption('wilderness-ridge');
  await preview(bob, third, 'Wooded fairway');
  await publish(bob);
  await ridge.getByAltText('Wooded fairway').waitFor();
  assert.ok(await ridge.locator('img').evaluate((img) => img.src.split(',')[1].length <= 131072));
  await published.waitFor();
  await course(bob).selectOption('loriella-park');
  await preview(bob, second, 'Cancelled');
  await button(bob, 'Cancel').click();
  await published.waitFor();
  await button(maintainer, 'Course photos').click();
  await preview(maintainer, first, 'Stale photo');
  await preview(bob, second, 'New tee');
  await publish(bob);
  await loriella.getByAltText('New tee').waitFor();
  await publish(maintainer);
  await wait(maintainer, 'Someone else changed');
  await loriella.getByAltText('New tee').waitFor();
  assert.equal(await loriella.getByText('Photo by Club volunteer').count(), 0);
  console.log(
    'PASS reload, second course, JPEG size cap, cancel, WebP replacement and concurrent edit protection',
  );
  bob.once('dialog', (d) => d.dismiss());
  await button(bob, 'Remove photo').click();
  await loriella.getByAltText('New tee').waitFor();
  bob.once('dialog', (d) => d.accept());
  await button(bob, 'Remove photo').click();
  await wait(bob, 'Loriella Park photo removed.');
  await loriella.locator('img').waitFor({ state: 'detached' });
  await ridge.getByAltText('Wooded fairway').waitFor();
  await button(maintainer, 'President access').click();
  maintainer.once('dialog', (d) => d.accept());
  await button(maintainer, 'Remove access').click();
  await wait(maintainer, 'No president assigned');
  await file(bob).waitFor({ state: 'detached' });
  assert.equal(await button(bob, 'Manage club').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS confirmed removal, other course intact, live revocation, no external requests');
} catch (e) {
  console.error(e.stack.slice(0, 800), errors.slice(0, 3));
  for (const p of pages) console.error((await p.locator('body').innerText()).slice(-480));
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
