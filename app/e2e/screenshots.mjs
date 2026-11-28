// Regenerates the README screenshots in docs/images/ from the running dev server.
// Usage: `npm run dev` in one terminal, then `npm run screenshots` in app/.
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.FLAGLESS_URL ?? 'http://localhost:3000/';
const OUT = process.argv[2] ?? '../docs/images';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
const shot = async (name) => {
  await page.mouse.move(0, 0);
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log('•', name);
};
const row = (title) => page.locator(`button.crow[data-title="${title}"]`);
const detail = () => page.locator('.detail-pane');
const capture = async (title, ghost = false) => {
  await row(title).click();
  await detail().getByRole('button', { name: /auto-solve/ }).click();
  if (ghost) await detail().locator('label.tcheck').click();
  await detail().getByRole('button', { name: /prove & capture/ }).click();
  await detail().locator('.captured').waitFor({ timeout: 30000 });
};

// 1 · landing hero (wait for the terminal to finish typing)
await page.goto(URL);
await page.getByRole('heading', { name: /capture the flag/ }).waitFor();
await page.waitForTimeout(4600);
await shot('landing');

// 2 · challenge ready to capture
await page.getByRole('button', { name: /play the demo/ }).click();
await page.locator('.list-pane').waitFor({ timeout: 60000 });
await capture('Warm-up: Base64');
await row('Mirror, mirror').click();
await detail().getByRole('button', { name: /auto-solve/ }).click();
await shot('challenge');

// 3 · captured + privacy console receipt
await detail().getByRole('button', { name: /prove & capture/ }).click();
await detail().locator('.captured').waitFor();
await shot('captured');

// 4 · credential
await capture('Single-byte XOR', true);
await capture('Big number');
await page.getByRole('tab', { name: /credential/ }).click();
await page.getByRole('button', { name: /create request code/ }).click();
const code = (await page.locator('.codebox code').first().innerText()).trim();
await page.getByPlaceholder('64 hex characters from the verifier').fill(code);
await page.getByRole('button', { name: /prove privately/ }).click();
await page.locator('.cert').waitFor({ timeout: 30000 });
await shot('credential');

// 5 · scoreboard (Bob joins so there are two rows)
await page.getByRole('radio', { name: 'bob' }).click();
await page.getByRole('tab', { name: /challenges/ }).click();
await capture('Warm-up: Base64');
await capture('Mirror, mirror');
await page.getByRole('tab', { name: /scoreboard/ }).click();
await shot('scoreboard');

// 6 · organizer view
await page.getByRole('radio', { name: 'organizer' }).click();
await page.getByRole('tab', { name: /organizer/ }).click();
await page.getByPlaceholder('e.g. Hidden in plain sight').fill('Hidden in plain sight');
await page.getByPlaceholder('Describe the challenge, link files, give hints…').fill('The flag is hidden in the event poster. Look closer.');
await page.getByRole('button', { name: /generate flag & post/ }).click();
await page.locator('.secret').waitFor({ timeout: 15000 });
await shot('organizer');

await browser.close();
