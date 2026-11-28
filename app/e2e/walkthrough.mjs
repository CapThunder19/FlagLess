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
  if (m.type() === 'error' && !/failed assert/.test(m.text())) errors.push('console: ' + m.text());
});

const shot = (n, full = true) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: full });
const tile = (title) => page.locator(`button.tile[data-title="${title}"]`);
const dialog = () => page.getByRole('dialog');
const tab = (name) => page.getByRole('tab', { name: new RegExp(name) });
const receipt = async () =>
  (await page.locator('.receipt').innerText()).replace(/\s+/g, ' ').slice(0, 260);

async function capture(title, { ghost = false } = {}) {
  await tile(title).click();
  await dialog().getByRole('button', { name: /Auto-solve/ }).click();
  if (ghost) await dialog().locator('label.toggle').click();
  await dialog().getByRole('button', { name: /Prove & capture/ }).click();
  await dialog().locator('.captured, .error').first().waitFor({ timeout: 30000 });
  if (await dialog().locator('.error').count()) throw new Error(`${title}: ${await dialog().locator('.error').innerText()}`);
  log(`captured "${title}"${ghost ? ' (ghost)' : ''}`);
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached' });
}

try {
  await page.goto(URL);
  await page.getByRole('heading', { name: /Prove you captured the flag/ }).waitFor();
  await shot('01-landing');
  log('landing rendered');

  await page.getByRole('button', { name: /Play the demo/ }).click();
  await page.getByRole('heading', { name: 'Challenges' }).waitFor({ timeout: 60000 });
  log('demo started:', await page.locator('button.tile').count(), 'challenge tiles');
  await shot('02-board', false);

  // Wrong flag is rejected inside the dialog
  await tile('Warm-up: Base64').click();
  await dialog().getByLabel('Your flag').fill('flag{' + 'ab'.repeat(32) + '}');
  await dialog().getByRole('button', { name: /Prove & capture/ }).click();
  await dialog().locator('.error').waitFor();
  log('wrong flag ->', await dialog().locator('.error').innerText());
  await page.keyboard.press('Escape');

  // Capture the first one and screenshot the success dialog
  await tile('Warm-up: Base64').click();
  await dialog().getByRole('button', { name: /Auto-solve/ }).click();
  await dialog().getByRole('button', { name: /Prove & capture/ }).click();
  await dialog().locator('.captured').waitFor();
  await shot('03-captured', false);
  await page.keyboard.press('Escape');
  log('receipt:', await receipt());

  await capture('Mirror, mirror');
  await capture('Single-byte XOR', { ghost: true });
  await capture('Big number');
  await shot('04-board-done', false);
  log('stats:', (await page.locator('.stat-row').first().innerText()).replace(/\s+/g, ' '));

  await tab('Scoreboard').click();
  log('scoreboard rows:', (await page.locator('table.board tbody tr').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')));
  await shot('05-scoreboard', false);

  await tab('Credential').click();
  await page.getByRole('button', { name: /Create request code/ }).click();
  const code = (await page.locator('.copybox code').first().innerText()).trim();
  await page.getByPlaceholder('64 hex characters from the verifier').fill(code);
  await page.getByRole('button', { name: /Prove privately/ }).click();
  await page.locator('.credential').waitFor({ timeout: 30000 });
  log('credential:', (await page.locator('.credential').innerText()).replace(/\s+/g, ' '));
  log('receipt:', await receipt());
  await shot('06-credential', false);

  await page.getByRole('radio', { name: /Bob/ }).click();
  log('Bob prove disabled:', await page.getByRole('button', { name: /Prove privately/ }).isDisabled());

  await tab('Organizer').click();
  await page.getByPlaceholder('e.g. Hidden in plain sight').fill('Browser test');
  await page.getByPlaceholder('Describe the challenge, link files, give hints…').fill('Find it');
  await page.getByRole('button', { name: /Generate flag & post/ }).click();
  await page.locator('.error').first().waitFor({ timeout: 15000 });
  log('Bob posting ->', await page.locator('.error').first().innerText());
  await page.getByRole('radio', { name: /Organizer/ }).click();
  await page.getByRole('button', { name: /Generate flag & post/ }).click();
  await page.locator('.secret').waitFor({ timeout: 15000 });
  log('organizer posted:', (await page.locator('.secret').innerText()).replace(/\s+/g, ' ').slice(0, 90));
  await shot('07-organizer', false);

  await page.locator('.logo-btn').click();
  await page.getByRole('button', { name: /Host a new event/ }).click();
  await page.locator('.start-error').waitFor({ timeout: 60000 });
  log('network mode without Lace ->', (await page.locator('.start-error').innerText()).slice(0, 60));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  await page.getByRole('heading', { name: /Prove you captured the flag/ }).waitFor();
  await shot('08-mobile-landing');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  log('mobile horizontal overflow px:', overflow);
} catch (e) {
  log('FAILED:', e.message);
  await shot('99-failure');
  process.exitCode = 1;
} finally {
  log('browser errors:', errors.length ? '\n  ' + errors.join('\n  ') : 'none');
  await browser.close();
}
