// Browser walkthrough of the whole app (demo mode + network-mode loading).
// Run with the dev server up: `npm run dev` in one terminal, `npm run e2e` in another.
// Screenshots land in e2e/shots/ (or the directory given as the first argument).
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.FLAGLESS_URL ?? 'http://localhost:3000/';
const OUT = process.argv[2] ?? 'e2e/shots';
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('•', ...a);
const errors = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => {
  if (m.type() === 'error' && !/failed assert|Lace wallet/.test(m.text())) errors.push('console: ' + m.text());
});

const shot = (n, full = false) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
const row = (title) => page.locator(`button.crow[data-title="${title}"]`);
const detail = () => page.locator('.detail-pane');
const tab = (name) => page.getByRole('tab', { name: new RegExp(name) });
const flat = (s) => s.replace(/\s+/g, ' ').trim();

async function capture(title, { ghost = false } = {}) {
  await row(title).click();
  await detail().getByRole('button', { name: /auto-solve/ }).click();
  if (ghost) await detail().locator('label.tcheck').click();
  await detail().getByRole('button', { name: /prove & capture/ }).click();
  await detail().locator('.captured, .terr').first().waitFor({ timeout: 30000 });
  if (await detail().locator('.terr').count()) throw new Error(`${title}: ${await detail().locator('.terr').innerText()}`);
  log(`captured "${title}"${ghost ? ' (ghost)' : ''}`);
}

try {
  await page.goto(URL);
  await page.getByRole('heading', { name: /capture the flag/ }).waitFor();
  await page.waitForTimeout(4500); // let the hero terminal finish typing
  await shot('01-landing', true);
  log('landing rendered');

  await page.getByRole('button', { name: /play the demo/ }).click();
  await page.locator('.list-pane').waitFor({ timeout: 60000 });
  log('demo started:', await page.locator('button.crow').count(), 'challenges');

  // Wrong flag first
  await row('Warm-up: Base64').click();
  await detail().getByLabel(/capture --flag/).fill('flag{' + 'ab'.repeat(32) + '}');
  await detail().getByRole('button', { name: /prove & capture/ }).click();
  await detail().locator('.terr').waitFor();
  log('wrong flag ->', await detail().locator('.terr').innerText());
  await shot('02-challenge-wrong');

  await capture('Warm-up: Base64');
  await shot('03-captured');
  log('console:', flat(await page.locator('.console-body').innerText()).slice(0, 300));
  await capture('Mirror, mirror');
  await capture('Single-byte XOR', { ghost: true });
  await capture('Big number');
  log('list header:', flat(await page.locator('.list-pane .term-right').innerText()));

  await page.keyboard.press('2');
  log('key 2 -> scoreboard rows:', (await page.locator('.ttable tbody tr').allInnerTexts()).map(flat));
  await shot('04-scoreboard');

  await tab('credential').click();
  await page.getByRole('button', { name: /create request code/ }).click();
  const code = (await page.locator('.codebox code').first().innerText()).trim();
  await page.getByPlaceholder('64 hex characters from the verifier').fill(code);
  await page.getByRole('button', { name: /prove privately/ }).click();
  await page.locator('.cert').waitFor({ timeout: 30000 });
  log('certificate:\n' + (await page.locator('.cert').innerText()));
  log('console:', flat(await page.locator('.receipt').innerText()).slice(0, 220));
  await shot('05-credential');

  await page.getByRole('radio', { name: 'bob' }).click();
  log('bob prove disabled:', await page.getByRole('button', { name: /prove privately/ }).isDisabled());

  await tab('organizer').click();
  await page.getByPlaceholder('e.g. Hidden in plain sight').fill('Browser test');
  await page.getByPlaceholder('Describe the challenge, link files, give hints…').fill('Find it');
  await page.getByRole('button', { name: /generate flag & post/ }).click();
  await page.locator('.terr').first().waitFor({ timeout: 15000 });
  log('bob posting ->', await page.locator('.terr').first().innerText());
  await page.getByRole('radio', { name: 'organizer' }).click();
  await page.getByRole('button', { name: /generate flag & post/ }).click();
  await page.locator('.secret').waitFor({ timeout: 15000 });
  log('organizer posted:', flat(await page.locator('.secret').innerText()).slice(0, 80));
  await shot('06-organizer');

  await page.locator('.logo-btn').click();
  await page.getByRole('button', { name: /host a new event/ }).click();
  await page.locator('.start-error').waitFor({ timeout: 60000 });
  log('network mode without Lace ->', (await page.locator('.start-error').innerText()).slice(0, 70));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  await page.getByRole('heading', { name: /capture the flag/ }).waitFor();
  await page.waitForTimeout(4500);
  await shot('07-mobile-landing', true);
  log('mobile horizontal overflow px:', await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth));
} catch (e) {
  log('FAILED:', e.message);
  await shot('99-failure', true);
  process.exitCode = 1;
} finally {
  log('browser errors:', errors.length ? '\n  ' + errors.join('\n  ') : 'none');
  await browser.close();
}
