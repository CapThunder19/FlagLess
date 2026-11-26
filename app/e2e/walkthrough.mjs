// Browser walkthrough of the whole app (demo mode + network-mode loading).
// Run with the dev server up: `npm run dev` in one terminal, `npm run e2e` in another.
import { chromium } from 'playwright';

const URL = process.env.FLAGLESS_URL ?? 'http://localhost:3000/';
const OUT = process.argv[2] ?? 'e2e/shots';
import { mkdirSync } from 'node:fs';
mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log('•', ...a);
const errors = [];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, fullPage: true });
const card = (title) => page.locator('article.challenge', { has: page.locator('h3', { hasText: title }) });
const promptOf = async (title) => (await card(title).locator('pre.prompt').innerText()).split('\n\n')[1].trim();
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

async function claim(title, flag, ghost = false) {
  const c = card(title);
  await c.locator('input.mono').fill(flag);
  if (ghost) await c.locator('input[type=checkbox]').check();
  await c.getByRole('button', { name: 'Prove & claim' }).click();
  await c.locator('.success, .error').first().waitFor({ timeout: 30000 });
  const err = await c.locator('.error').count();
  if (err) throw new Error(`${title}: ${await c.locator('.error').innerText()}`);
  log(`claimed "${title}"${ghost ? ' (ghost)' : ''}`);
}

try {
  await page.goto(URL);
  await page.getByRole('heading', { name: /Prove you captured the flag/ }).waitFor();
  await shot('01-landing');
  log('landing page rendered');

  await page.getByRole('button', { name: 'Start demo' }).click();
  await page.getByRole('heading', { name: 'Challenges' }).waitFor({ timeout: 60000 });
  log('demo started:', await page.locator('article.challenge').count(), 'challenges');

  // Wrong flag first
  await card('Warm-up: Base64').locator('input.mono').fill('flag{' + 'ab'.repeat(32) + '}');
  await card('Warm-up: Base64').getByRole('button', { name: 'Prove & claim' }).click();
  await card('Warm-up: Base64').locator('.error').waitFor();
  log('wrong flag rejected with:', await card('Warm-up: Base64').locator('.error').innerText());

  // Solve all four puzzles from their prompts
  await claim('Warm-up: Base64', Buffer.from(await promptOf('Warm-up: Base64'), 'base64').toString());
  await shot('02-after-claim');
  const checks = await page.locator('.checks li').allInnerTexts();
  log('inspector after claim:', checks.map((s) => s.replace(/\s+/g, ' ')).join(' | '));
  await claim('Mirror, mirror', `flag{${(await promptOf('Mirror, mirror')).split('').reverse().join('')}}`);
  const x = await promptOf('Single-byte XOR');
  await claim('Single-byte XOR', `flag{${hex(Buffer.from(x, 'hex').map((b) => b ^ 0x5a))}}`, true);
  await claim('Big number', `flag{${BigInt(await promptOf('Big number')).toString(16).padStart(64, '0')}}`);
  log('page header:', (await page.locator('.section-head p').first().innerText()).replace(/\s+/g, ' '));

  // Scoreboard
  await page.locator('nav.tabs').getByRole('button', { name: 'Scoreboard' }).click();
  log('scoreboard rows:', (await page.locator('table.board tbody tr').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')));
  await shot('03-scoreboard');

  // Skill proof: verifier creates request, Alice proves
  await page.locator('nav.tabs').getByRole('button', { name: 'Skill proof' }).click();
  await page.getByRole('button', { name: 'Create request code' }).click();
  const code = (await page.locator('.copybox code').first().innerText()).trim();
  await page.getByPlaceholder('64 hex characters from the verifier').fill(code);
  await page.getByRole('button', { name: 'Prove privately' }).click();
  await page.locator('.verdict.yes').waitFor({ timeout: 30000 });
  log('verifier verdict:', (await page.locator('.verdict').innerText()).replace(/\s+/g, ' '));
  log('inspector after skill proof:', (await page.locator('.checks li').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ')).join(' | '));
  await shot('04-skill-proof');

  // Bob cannot prove
  await page.locator('.segmented').getByRole('button', { name: 'Bob' }).click();
  const disabled = await page.getByRole('button', { name: 'Prove privately' }).isDisabled();
  log('Bob (0 hard solves) prove button disabled:', disabled);

  // Organizer posts a challenge; Alice cannot
  await page.locator('nav.tabs').getByRole('button', { name: 'Organizer' }).click();
  await page.getByPlaceholder('e.g. Hidden in plain sight').fill('Browser test');
  await page.getByPlaceholder('Describe the challenge, link files, give hints…').fill('Find it');
  await page.getByRole('button', { name: 'Generate flag & post' }).click();
  await page.locator('.error').waitFor({ timeout: 15000 });
  log('Bob posting a challenge ->', await page.locator('.error').first().innerText());
  await page.locator('.segmented').getByRole('button', { name: 'Organizer' }).click();
  await page.getByRole('button', { name: 'Generate flag & post' }).click();
  await page.locator('.secret').waitFor({ timeout: 15000 });
  log('organizer posted:', (await page.locator('.secret').innerText()).replace(/\s+/g, ' ').slice(0, 120));
  await shot('05-organizer');

  // Network mode without a wallet: the network bundle (ledger WASM) must load and fail gracefully
  await page.locator('.logo-btn').click();
  await page.getByRole('button', { name: 'Host a new event' }).click();
  await page.locator('.start .error').waitFor({ timeout: 60000 });
  log('network mode without Lace ->', await page.locator('.start .error').innerText());
  await shot('06-network-no-wallet');
} catch (e) {
  log('FAILED:', e.message);
  await shot('99-failure');
  process.exitCode = 1;
} finally {
  log('browser errors:', errors.length ? '\n  ' + errors.join('\n  ') : 'none');
  await browser.close();
}
