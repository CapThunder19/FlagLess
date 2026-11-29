// Records the Flagless demo video: drives the live app with captions, a visible
// cursor and title cards, captures 1080p frames via Chrome's screencast, and
// encodes an H.264 MP4 with ffmpeg.
//
// Usage: node e2e/video.mjs <out.mp4> [workdir]
// Env:   FLAGLESS_URL (default: the live Vercel deployment)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const URL = process.env.FLAGLESS_URL ?? 'https://flag-less-zeta.vercel.app/';
const OUT = process.argv[2] ?? 'flagless-demo.mp4';
const WORK = process.argv[3] ?? 'e2e/video-frames';
rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
const sleep = (ms) => page.waitForTimeout(ms);

// ------------------------------------------------------------ frame capture
const frames = [];
const cdp = await page.context().newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(WORK, `f${String(frames.length).padStart(5, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const startCapture = () =>
  cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });

// ------------------------------------------------------------ overlay: caption + cursor
const OVERLAY_CSS = `
#__cap{position:fixed;left:50%;transform:translateX(-50%);bottom:28px;z-index:2147483646;max-width:1040px;width:max-content;
  padding:12px 22px;background:rgba(2,10,6,.94);border:1px solid #3dff8a;box-shadow:0 0 28px rgba(61,255,138,.28);
  color:#e8fff0;font:500 19px/1.5 'JetBrains Mono',ui-monospace,monospace;text-align:center;opacity:0;transition:opacity .3s}
#__cap.on{opacity:1}#__cap b{color:#3dff8a;font-weight:700}#__cap i{color:#ffb547;font-style:normal}
#__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transition:transform .55s cubic-bezier(.25,.8,.25,1)}
#__cur.click::after{content:'';position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;
  border:2px solid #3dff8a;animation:__rip .45s ease-out forwards}
@keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.6);opacity:0}}`;

async function overlay() {
  await page.evaluate((css) => {
    if (document.getElementById('__cap')) return;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    const cap = document.createElement('div');
    cap.id = '__cap';
    document.body.appendChild(cap);
    const cur = document.createElement('div');
    cur.id = '__cur';
    cur.innerHTML =
      '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2l17 11-8 1.5L7 23z" fill="#e8fff0" stroke="#040605" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    cur.style.transform = `translate(${window.__curX ?? 640}px, ${window.__curY ?? 420}px)`;
    document.body.appendChild(cur);
  }, OVERLAY_CSS);
}

async function caption(html, holdMs = 0) {
  await overlay();
  await page.evaluate((h) => {
    const cap = document.getElementById('__cap');
    const con = document.querySelector('.console');
    cap.style.bottom = (con ? con.getBoundingClientRect().height + 18 : 28) + 'px';
    cap.innerHTML = h;
    cap.classList.add('on');
  }, html);
  if (holdMs) await sleep(holdMs);
}
const hideCaption = () => page.evaluate(() => document.getElementById('__cap')?.classList.remove('on'));

async function point(locator) {
  await overlay();
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) return;
  const x = b.x + Math.min(b.width / 2, 60);
  const y = b.y + b.height / 2;
  await page.evaluate(([x, y]) => {
    window.__curX = x;
    window.__curY = y;
    document.getElementById('__cur').style.transform = `translate(${x}px, ${y}px)`;
  }, [x, y]);
  await sleep(650);
}
async function click(locator) {
  await point(locator);
  await page.evaluate(() => {
    const c = document.getElementById('__cur');
    c.classList.remove('click');
    void c.offsetWidth;
    c.classList.add('click');
  });
  await locator.click();
  await sleep(250);
}
async function type(locator, text, delay = 14) {
  await click(locator);
  await locator.pressSequentially(text, { delay });
}

// ------------------------------------------------------------ title cards
const CARD_CSS = `
*{box-sizing:border-box}body{margin:0;height:100vh;display:grid;place-items:center;background:#040605;color:#c9f7d8;
font-family:'JetBrains Mono',monospace;overflow:hidden}
body::before{content:'';position:fixed;inset:0;pointer-events:none;background:repeating-linear-gradient(to bottom,rgba(255,255,255,.03) 0 1px,transparent 1px 3px),radial-gradient(ellipse at center,transparent 55%,rgba(0,0,0,.6) 100%)}
.w{width:1080px}.g{color:#3dff8a;text-shadow:0 0 10px rgba(61,255,138,.5)}.a{color:#ffb547}.r{color:#ff5c5c}.d{color:#4f7a60}
h1{font-size:64px;margin:0 0 18px;letter-spacing:-.02em;line-height:1.05}h2{font-size:34px;margin:0 0 22px}
p{font-size:21px;line-height:1.6;margin:0 0 10px}.ln{opacity:0;animation:in .4s forwards}@keyframes in{to{opacity:1}}
.box{border:1px solid #1f4a31;background:#070b09;padding:22px 26px;margin-top:14px}
.kv{display:flex;gap:12px;font-size:18px;margin:6px 0}.kv span:first-child{color:#93c9a6;min-width:250px}
.cur{display:inline-block;width:.55em;height:1em;background:#3dff8a;vertical-align:-.12em;animation:b 1s steps(1) infinite}@keyframes b{50%{opacity:0}}`;

async function card(body, holdMs) {
  await page.setContent(
    `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700;800&display=swap" rel="stylesheet"><style>${CARD_CSS}</style></head><body><div class="w">${body}</div></body></html>`,
    { waitUntil: 'networkidle' },
  );
  await sleep(holdMs);
}
const lines = (arr, step = 0.55, start = 0.2) =>
  arr.map((l, i) => `<p class="ln" style="animation-delay:${start + i * step}s">${l}</p>`).join('');

// ------------------------------------------------------------ the film
const row = (title) => page.locator(`button.crow[data-title="${title}"]`);
const detail = () => page.locator('.detail-pane');
const tab = (name) => page.getByRole('tab', { name: new RegExp(name) });

await startCapture();

// 1 · title
await card(
  `<p class="d">midnight buildathon · wave 3</p><h1>⚑ flagless<span class="cur"></span></h1>
   <h2>prove you captured the flag. <span class="g">reveal nothing.</span></h2>
   <p class="d">a zero-knowledge capture-the-flag platform on midnight</p>`,
  4200,
);

// 2 · the problem
await card(
  `<h2 class="r">the problem</h2>` +
    lines([
      '<span class="d">$</span> alice submits <span class="a">flag{9f3a…}</span> to an on-chain CTF',
      '<span class="d">$</span> her transaction waits in the public mempool',
      '<span class="r">$ bot --front-run</span> copies the flag, pays more gas, takes the prize',
      '<span class="d">on a transparent chain, submitting an answer means giving it away.</span>',
    ], 1.1) +
    `<p class="ln" style="animation-delay:5s;margin-top:22px"><span class="g">flagless fixes this with zero knowledge.</span></p>`,
  7600,
);

// 3 · live site
await page.goto(URL);
await page.getByRole('heading', { name: /capture the flag/ }).waitFor();
await caption('live on vercel · <b>flag-less-zeta.vercel.app</b>');
await sleep(4800);
await caption('the demo runs the <b>real compiled Compact contract</b> in your browser. no wallet needed.');
await sleep(2400);
await click(page.getByRole('button', { name: /play the demo/ }));
await page.locator('.list-pane').waitFor({ timeout: 60000 });
await sleep(600);

// 4 · a challenge
await click(row('Warm-up: Base64'));
await caption('the organizer posted 4 puzzles. on-chain there is only a fingerprint: <b>H(id, flag)</b>', 3600);

// 5 · wrong flag
await type(detail().getByLabel(/capture --flag/), 'flag{' + 'ab'.repeat(32) + '}', 6);
await click(detail().getByRole('button', { name: /prove & capture/ }));
await detail().locator('.terr').waitFor();
await caption('a wrong flag can\'t produce a valid proof. <i>nothing is recorded.</i>', 3200);

// 6 · real capture
await detail().getByLabel(/capture --flag/).fill('');
await click(detail().getByRole('button', { name: /auto-solve/ }));
await caption('decode the puzzle → <b>flag{…}</b>  (auto-solved here to keep the demo quick)', 2600);
await click(detail().getByRole('button', { name: /prove & capture/ }));
await detail().locator('.captured').waitFor();
await caption('<b>captured.</b> a zero-knowledge proof showed we know the flag. the flag was never sent.', 3400);
await point(page.locator('.receipt'));
await caption('the privacy console checks the real transaction: <b>flag</b> and <b>secret key</b> are not in it.', 4600);

// 7 · more captures + ghost mode
await click(row('Mirror, mirror'));
await click(detail().getByRole('button', { name: /auto-solve/ }));
await click(detail().getByRole('button', { name: /prove & capture/ }));
await detail().locator('.captured').waitFor();
await click(row('Single-byte XOR'));
await click(detail().getByRole('button', { name: /auto-solve/ }));
await click(detail().locator('label.tcheck'));
await caption('<b>ghost mode</b>: the solve counts, but your pseudonym stays off the scoreboard.', 2400);
await click(detail().getByRole('button', { name: /prove & capture/ }));
await detail().locator('.captured').waitFor();
await sleep(1200);
await click(row('Big number'));
await click(detail().getByRole('button', { name: /auto-solve/ }));
await click(detail().getByRole('button', { name: /prove & capture/ }));
await detail().locator('.captured').waitFor();
await caption('4/4 captured. every receipt in the console: <b>no secrets leaked</b>.', 2800);

// 8 · scoreboard
await click(tab('scoreboard'));
await caption('the scoreboard holds <b>pseudonyms only</b>, derived from a secret key. the ghost solve isn\'t shown.', 4200);

// 9 · credential
await click(tab('credential'));
await caption('a recruiter wants proof of skill. they create a <b>one-time request code</b>…', 2200);
await click(page.getByRole('button', { name: /create request code/ }));
await sleep(900);
const code = (await page.locator('.codebox code').first().innerText()).trim();
await caption('…and send it to the candidate, who proves <b>"≥ 3 hard solves"</b> privately.', 1200);
await type(page.getByPlaceholder('64 hex characters from the verifier'), code, 4);
await click(page.getByRole('button', { name: /prove privately/ }));
await page.locator('.cert').waitFor({ timeout: 30000 });
await point(page.locator('.cert'));
await caption('the verifier learns the claim <b>✓</b>. identity, score and which challenges: <i>[redacted]</i>.', 5400);

// 10 · permissions
await click(page.getByRole('radio', { name: 'bob' }));
await caption('bob hasn\'t solved 3 hard challenges, so he <i>can\'t</i> produce the credential.', 3000);
await click(tab('organizer'));
await type(page.getByPlaceholder('e.g. Hidden in plain sight'), 'bob tries to cheat', 18);
await type(page.getByPlaceholder('Describe the challenge, link files, give hints…'), 'free points', 18);
await click(page.getByRole('button', { name: /generate flag & post/ }));
await page.locator('.terr').first().waitFor({ timeout: 15000 });
await caption('only the organizer\'s secret key can post. the contract checks it <b>inside a proof</b>.', 3800);
await hideCaption();

// 11 · on-chain evidence
await card(
  `<h2>live on <span class="g">midnight preview</span></h2>
   <p class="d">every feature ran on-chain through the lace wallet, with proofs generated locally</p>
   <div class="box">
     <div class="kv"><span>demo event</span><span>31d7fcf8…bd20908d · block 311632</span></div>
     <div class="kv"><span>private captures</span><span>3 solves · 3 nullifiers · <span class="g">no flag anywhere</span></span></div>
     <div class="kv"><span>private credential tx</span><span>eddcd83c…5bc443d5 · block 312522</span></div>
     <div class="kv"><span>credential reveals prover?</span><span class="g">no. pseudonym absent from the tx</span></span></div>
   </div>
   <p class="d" style="margin-top:14px">verified by decoding the contract state from the preview indexer</p>`,
  8200,
);

// 12 · how it's built
await card(
  `<h2>how it's built</h2>` +
    lines([
      '<span class="g">compact</span> contract · 4 proving circuits · nullifiers · domain-separated hashes',
      'credentials use a <span class="g">historic merkle tree</span>, so map lookups never leak the prover',
      'identity from a secret-key witness, <span class="a">not ownPublicKey()</span>',
      '<span class="g">36 tests</span> with adversarial witnesses + transcript privacy checks · CI',
      'react + midnight-js 5 + lace (DApp connector, WASM prover)',
    ], 0.7),
  7600,
);

// 13 · close
await card(
  `<h1>⚑ flagless<span class="cur"></span></h1>
   <h2>capture the flag. <span class="g">reveal nothing.</span></h2>
   <p>▶ <span class="g">flag-less-zeta.vercel.app</span></p>
   <p>⌥ <span class="g">github.com/CapThunder19/FlagLess</span></p>
   <p class="d" style="margin-top:18px">built on midnight · midnight buildathon on akindo · wave 3</p>`,
  5200,
);

await cdp.send('Page.stopScreencast');
await browser.close();

// ------------------------------------------------------------ encode
const list = frames
  .map((f, i) => {
    const next = frames[i + 1]?.t ?? f.t + 0.5;
    const d = Math.max(0.001, next - f.t);
    return `file '${f.file.replace(/\\/g, '/').replace(/'/g, "'\\''")}'\nduration ${d.toFixed(4)}`;
  })
  .join('\n');
const listFile = join(WORK, 'frames.txt');
writeFileSync(listFile, list + `\nfile '${frames[frames.length - 1].file.replace(/\\/g, '/')}'\n`);
const seconds = frames[frames.length - 1].t - frames[0].t;
console.log(`captured ${frames.length} frames over ${seconds.toFixed(1)}s, encoding…`);
execFileSync(
  'ffmpeg',
  ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', listFile,
   '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x040605,fps=30,format=yuv420p',
   '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', OUT],
  { stdio: 'inherit' },
);
console.log('wrote', OUT);
