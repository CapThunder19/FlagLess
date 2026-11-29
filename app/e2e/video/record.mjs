// Records the Flagless promo: drives the live app and animated title scenes,
// captures 1440p frames through Chrome's screencast, and writes a timeline of
// voice lines, sound effects, camera zooms and the music drop for the mixer.
//
// Usage: node record.mjs <workdir>      (after make_tts.py wrote <workdir>/durations.json)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const URL = process.env.FLAGLESS_URL ?? 'https://flag-less-zeta.vercel.app/';
const WORK = process.argv[2] ?? 'out';
const FR = join(WORK, 'frames');
rmSync(FR, { recursive: true, force: true });
mkdirSync(FR, { recursive: true });
const DUR = JSON.parse(readFileSync(join(WORK, 'durations.json'), 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => Date.now() / 1000;

// ------------------------------------------------------------ capture + timeline
const frames = [];
const events = [];
const ev = (type, data = {}) => events.push({ t: now(), type, ...data });
const cdp = await page.context().newCDPSession(page);
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(FR, `f${String(frames.length).padStart(5, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  frames.push({ file, t: metadata.timestamp });
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});

/** Start a voice line; resolves when it has finished (plus a breath). */
const say = (id, pad = 280) => {
  ev('vo', { id });
  return wait(DUR[id] * 1000 + pad);
};
const sfx = (name) => ev('sfx', { name });

/** Camera zoom onto a locator, done in post so the page layout is untouched. */
async function zoomOn(locator, scale = 1.45) {
  const b = await locator.boundingBox();
  if (!b) return;
  ev('zoom', { cx: b.x + b.width / 2, cy: b.y + b.height / 2, scale });
}
const unzoom = () => ev('unzoom');

// ------------------------------------------------------------ in-page FX: cursor + glitch
const FX_CSS = `
#__cur{position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transition:transform .5s cubic-bezier(.25,.8,.25,1)}
#__cur.click::after{content:'';position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;
  border:2px solid #3dff8a;animation:__rip .45s ease-out forwards}
@keyframes __rip{from{transform:scale(.3);opacity:1}to{transform:scale(1.7);opacity:0}}
#__gl{position:fixed;inset:0;z-index:2147483646;pointer-events:none;overflow:hidden}
#__gl i{position:absolute;left:-5%;width:110%;mix-blend-mode:screen}
#__gl.flash{background:#e8fff0;animation:__fl .32s ease-out forwards}
@keyframes __fl{from{opacity:.95}to{opacity:0}}`;

async function fx() {
  await page.evaluate((css) => {
    if (document.getElementById('__cur')) return;
    const st = document.createElement('style');
    st.textContent = css;
    document.head.appendChild(st);
    const cur = document.createElement('div');
    cur.id = '__cur';
    cur.innerHTML =
      '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2l17 11-8 1.5L7 23z" fill="#e8fff0" stroke="#040605" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    cur.style.transform = `translate(${window.__cx ?? 700}px, ${window.__cy ?? 460}px)`;
    document.body.appendChild(cur);
  }, FX_CSS);
}

/** RGB-split slice glitch over the whole screen. */
async function glitch(ms = 380, flash = false) {
  await fx();
  sfx('glitch');
  await page.evaluate(
    ([ms, flash]) => {
      const g = document.createElement('div');
      g.id = '__gl';
      if (flash) g.className = 'flash';
      const colors = ['rgba(61,255,138,.55)', 'rgba(255,60,90,.45)', 'rgba(80,160,255,.45)', 'rgba(255,255,255,.35)'];
      let n = 0;
      const tick = () => {
        g.innerHTML = '';
        for (let i = 0; i < 9; i++) {
          const s = document.createElement('i');
          s.style.top = Math.random() * 100 + '%';
          s.style.height = 2 + Math.random() * 9 + '%';
          s.style.background = colors[i % colors.length];
          s.style.transform = `translateX(${(Math.random() - 0.5) * 18}%)`;
          g.appendChild(s);
        }
        document.documentElement.style.filter = n % 2 ? 'hue-rotate(40deg) contrast(1.4)' : 'none';
        if ((n += 1) * 45 < ms) setTimeout(tick, 45);
        else {
          g.remove();
          document.documentElement.style.filter = 'none';
        }
      };
      document.body.appendChild(g);
      tick();
    },
    [ms, flash],
  );
  await wait(ms + 40);
}

async function point(locator) {
  await fx();
  await locator.scrollIntoViewIfNeeded();
  const b = await locator.boundingBox();
  if (!b) return;
  const [x, y] = [b.x + Math.min(b.width / 2, 60), b.y + b.height / 2];
  await page.evaluate(([x, y]) => {
    window.__cx = x;
    window.__cy = y;
    document.getElementById('__cur').style.transform = `translate(${x}px, ${y}px)`;
  }, [x, y]);
  await wait(520);
}
async function click(locator, sound = 'click') {
  await point(locator);
  await page.evaluate(() => {
    const c = document.getElementById('__cur');
    c.classList.remove('click');
    void c.offsetWidth;
    c.classList.add('click');
  });
  if (sound) sfx(sound);
  await locator.click();
  await wait(180);
}
async function type(locator, text, delay = 10) {
  await click(locator);
  sfx('typing');
  await locator.pressSequentially(text, { delay });
}

// ------------------------------------------------------------ scenes (cards)
const CARD_CSS = `
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{display:grid;place-items:center;background:#040605;color:#c9f7d8;font-family:'JetBrains Mono',monospace;overflow:hidden}
body::after{content:'';position:fixed;inset:0;pointer-events:none;z-index:10;
  background:repeating-linear-gradient(to bottom,rgba(255,255,255,.035) 0 1px,transparent 1px 3px),radial-gradient(ellipse at center,transparent 50%,rgba(0,0,0,.7) 100%)}
.g{color:#3dff8a;text-shadow:0 0 14px rgba(61,255,138,.55)}.a{color:#ffb547}.r{color:#ff5c5c}.d{color:#4f7a60}
.cur{display:inline-block;width:.55em;height:1em;background:#3dff8a;vertical-align:-.12em;box-shadow:0 0 12px #3dff8a;animation:bk 1s steps(1) infinite}
@keyframes bk{50%{opacity:0}}
.in{opacity:0;animation:in .45s cubic-bezier(.2,.8,.2,1) forwards}
@keyframes in{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
.pop{opacity:0;animation:pop .5s cubic-bezier(.2,1.5,.4,1) forwards}
@keyframes pop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}
/* synthwave floor */
.floor{position:fixed;left:-50%;right:-50%;bottom:-10%;height:60%;z-index:0;transform:perspective(420px) rotateX(62deg);
  background:linear-gradient(transparent 0 92%,rgba(61,255,138,.5) 92%) 0 0/100% 44px,linear-gradient(90deg,transparent 0 96%,rgba(61,255,138,.45) 96%) 0 0/44px 100%;
  animation:fl 1.1s linear infinite;mask-image:linear-gradient(transparent,#000 40%)}
@keyframes fl{to{background-position:0 44px,0 0}}
.sun{position:fixed;left:50%;bottom:34%;width:420px;height:420px;margin-left:-210px;border-radius:50%;z-index:0;opacity:.18;
  background:radial-gradient(circle,#3dff8a 0%,transparent 70%)}
.wrap{position:relative;z-index:2}
.glitch{position:relative;display:inline-block}
.glitch::before,.glitch::after{content:attr(data-t);position:absolute;inset:0}
.glitch::before{color:#ff3c5a;transform:translate(-3px,0);mix-blend-mode:screen;animation:gx 2.4s infinite steps(2)}
.glitch::after{color:#50a0ff;transform:translate(3px,0);mix-blend-mode:screen;animation:gx 1.9s infinite reverse steps(2)}
@keyframes gx{0%,86%{clip-path:inset(0 0 100% 0)}88%{clip-path:inset(20% 0 55% 0)}92%{clip-path:inset(60% 0 10% 0)}96%{clip-path:inset(40% 0 35% 0)}100%{clip-path:inset(0 0 100% 0)}}
.shake{animation:sh .5s}
@keyframes sh{20%{transform:translate(-8px,4px)}40%{transform:translate(7px,-5px)}60%{transform:translate(-5px,-3px)}80%{transform:translate(4px,5px)}}
`;
async function card(html, extraCss = '') {
  await page.setContent(
    `<!doctype html><html><head><link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;700;800&display=swap" rel="stylesheet"><style>${CARD_CSS}${extraCss}</style></head><body>${html}</body></html>`,
    { waitUntil: 'networkidle' },
  );
  await fx();
}
/** Type text into #id char by char inside the page. */
const typeIn = (id, text, cps = 34) =>
  page.evaluate(
    ([id, text, cps]) =>
      new Promise((res) => {
        const el = document.getElementById(id);
        let i = 0;
        const t = setInterval(() => {
          el.textContent = text.slice(0, ++i);
          if (i >= text.length) {
            clearInterval(t);
            res();
          }
        }, 1000 / cps);
      }),
    [id, text, cps],
  );

// ------------------------------------------------------------ the film
const row = (title) => page.locator(`button.crow[data-title="${title}"]`);
const detail = () => page.locator('.detail-pane');
const tab = (name) => page.getByRole('tab', { name: new RegExp(name) });

await card('<div class="wrap"></div>');
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 2560, maxHeight: 1440, everyNthFrame: 1 });
const T0 = now();
ev('start');

// 1 · HOOK
await card(
  `<div class="wrap" style="width:1100px;font-size:46px;font-weight:800;line-height:1.25">
     <div><span class="d">$ </span><span id="q1"></span></div>
     <div class="g" style="margin-top:18px"><span id="q2"></span><span class="cur"></span></div>
   </div>`,
);
await wait(350);
{
  const v = say('hook', 500);
  await typeIn('q1', 'what if you could prove you solved a puzzle…', 30);
  await typeIn('q2', 'without revealing the answer?', 26);
  await v;
}
await glitch(360);

// 2 · PROBLEM (mempool front-running, animated)
await card(
  `<div class="wrap" id="stage" style="width:1160px">
     <p class="r in" style="font-size:22px;letter-spacing:.2em;margin:0 0 30px">THE PROBLEM · TRANSPARENT CHAINS</p>
     <div style="display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:26px;align-items:center;font-size:22px">
       <div class="box in" style="animation-delay:.2s">👩‍💻<br/><b>alice</b><br/><span class="d">solved it</span></div>
       <div class="box in" id="mem" style="animation-delay:.9s;min-height:200px">
         <span class="d">public mempool</span>
         <div class="tx in" style="animation-delay:1.5s">tx · <span class="a">flag{9f3a1c…}</span><br/><span class="d">fee 1×</span></div>
         <div class="tx in r" style="animation-delay:4.6s;border-color:#ff5c5c">tx · <span class="a">flag{9f3a1c…}</span><br/>fee 3× ⚡</div>
       </div>
       <div class="box in" style="animation-delay:3.1s;border-color:#ff5c5c">🤖<br/><b class="r">front-run bot</b><br/><span class="d">watching…</span></div>
     </div>
     <div id="stamp" class="r" style="opacity:0;position:absolute;left:50%;top:52%;transform:translate(-50%,-50%) rotate(-12deg);
        font-size:110px;font-weight:800;border:10px solid #ff5c5c;padding:0 34px;text-shadow:0 0 24px rgba(255,92,92,.6);background:rgba(4,6,5,.6)">STOLEN</div>
   </div>`,
  `.box{border:1px solid #1f4a31;background:#070b09;padding:22px;text-align:center;line-height:1.6}
   .tx{margin-top:14px;border:1px dashed #1f4a31;padding:10px;font-size:18px}
   #stamp.on{animation:stamp .35s cubic-bezier(.2,1.6,.4,1) forwards}
   @keyframes stamp{from{opacity:0;transform:translate(-50%,-50%) rotate(-12deg) scale(2.2)}to{opacity:1;transform:translate(-50%,-50%) rotate(-12deg) scale(1)}}`,
);
{
  const v = say('problem', 200);
  ev('riser', { len: DUR.problem + 0.2 }); // music builds under the problem…
  await wait(1500);
  sfx('whoosh');
  await wait(3100);
  sfx('whoosh');
  await wait(1700);
  sfx('impact');
  await page.evaluate(() => {
    document.getElementById('stamp').classList.add('on');
    document.getElementById('stage').classList.add('shake');
  });
  await v;
}

// 3 · REVEAL (the drop)
await card(
  `<div class="floor"></div><div class="sun"></div>
   <div class="wrap" style="text-align:center">
     <div class="pop" style="font-size:150px;font-weight:800;letter-spacing:-.04em;line-height:1">
       <span class="g">⚑</span> <span class="glitch" data-t="flagless">flagless</span>
     </div>
     <div style="font-size:34px;margin-top:22px;font-weight:700"><span id="tag"></span><span class="cur"></span></div>
     <div class="in d" style="animation-delay:2.4s;font-size:20px;margin-top:16px">zero-knowledge capture-the-flag · built on midnight</div>
   </div>`,
);
ev('drop'); // …and drops here
await glitch(260, true);
{
  const v = say('reveal', 300);
  await wait(700);
  await typeIn('tag', 'capture the flag. reveal nothing.', 30);
  await v;
}
await glitch(340);

// 4 · LIVE SITE
await page.goto(URL);
await page.getByRole('heading', { name: /capture the flag/ }).waitFor();
await fx();
{
  const v = say('live');
  await wait(900);
  await zoomOn(page.locator('.hero-term'), 1.35);
  await wait(2600);
  unzoom();
  await wait(700);
  await click(page.getByRole('button', { name: /play the demo/ }));
  await page.locator('.list-pane').waitFor({ timeout: 60000 });
  await v;
}

// 5 · CHALLENGE
await click(row('Warm-up: Base64'));
{
  const v = say('challenge');
  await wait(1200);
  await zoomOn(page.locator('.detail-pane .kv'), 1.6);
  await v;
  unzoom();
}

// 6 · WRONG FLAG
{
  await type(detail().getByLabel(/capture --flag/), 'flag{' + 'ab'.repeat(32) + '}', 4);
  const v = say('wrong');
  await click(detail().getByRole('button', { name: /prove & capture/ }));
  await detail().locator('.terr').waitFor();
  sfx('error');
  await zoomOn(detail().locator('.terr'), 1.5);
  await v;
  unzoom();
}

// 7 · CAPTURE
{
  await detail().getByLabel(/capture --flag/).fill('');
  const v = say('capture');
  await click(detail().getByRole('button', { name: /auto-solve/ }), 'whoosh');
  await wait(1100);
  await click(detail().getByRole('button', { name: /prove & capture/ }));
  await detail().locator('.captured').waitFor();
  sfx('success');
  await zoomOn(detail().locator('.captured'), 1.5);
  await v;
  unzoom();
}

// 8 · PRIVACY CONSOLE
{
  await wait(300);
  await point(page.locator('.receipt'));
  await zoomOn(page.locator('.receipt'), 1.7);
  const v = say('console');
  await wait(4200);
  sfx('tick');
  await wait(1300);
  sfx('tick');
  await v;
  unzoom();
}

// 9 · GHOST MODE (+ remaining captures)
{
  const v = say('ghost');
  await click(row('Single-byte XOR'));
  await click(detail().getByRole('button', { name: /auto-solve/ }), 'whoosh');
  await click(detail().locator('label.tcheck'));
  await zoomOn(detail().locator('.capture-opts'), 1.6);
  await wait(1000);
  unzoom();
  await click(detail().getByRole('button', { name: /prove & capture/ }));
  await detail().locator('.captured').waitFor();
  sfx('success');
  await v;
}
for (const t of ['Mirror, mirror', 'Big number']) {
  await click(row(t));
  await click(detail().getByRole('button', { name: /auto-solve/ }), null);
  await click(detail().getByRole('button', { name: /prove & capture/ }));
  await detail().locator('.captured').waitFor();
  sfx('success');
}

// 10 · SCOREBOARD
await click(tab('scoreboard'));
{
  const v = say('score');
  await wait(500);
  await zoomOn(page.locator('.ttable'), 1.45);
  await v;
  unzoom();
}
await glitch(320);

// 11 · CREDENTIAL
await click(tab('credential'));
{
  const v = say('cred1');
  await wait(2600);
  await click(page.getByRole('button', { name: /create request code/ }));
  await v;
}
const code = (await page.locator('.codebox code').first().innerText()).trim();
{
  const v = say('cred2');
  await type(page.getByPlaceholder('64 hex characters from the verifier'), code, 3);
  await click(page.getByRole('button', { name: /prove privately/ }));
  await page.locator('.cert').waitFor({ timeout: 30000 });
  await v;
}
sfx('impact');
await zoomOn(page.locator('.cert'), 1.55);
await say('cred3', 400);
unzoom();

// 12 · NO CHEATING
{
  const v = say('bob');
  await click(page.getByRole('radio', { name: 'bob' }));
  await wait(500);
  await zoomOn(page.getByRole('button', { name: /prove privately/ }), 1.4);
  await wait(1300);
  unzoom();
  await click(tab('organizer'));
  await type(page.getByPlaceholder('e.g. Hidden in plain sight'), 'free points', 12);
  await type(page.getByPlaceholder('Describe the challenge, link files, give hints…'), 'trust me', 12);
  await click(page.getByRole('button', { name: /generate flag & post/ }));
  await page.locator('.terr').first().waitFor({ timeout: 15000 });
  sfx('error');
  await zoomOn(page.locator('.terr').first(), 1.5);
  await v;
  unzoom();
}
await glitch(360);

// 13 · ON-CHAIN EVIDENCE
await card(
  `<div class="wrap" style="width:1120px">
     <p class="in" style="font-size:22px;letter-spacing:.2em;margin:0 0 8px"><span class="g">● LIVE</span> <span class="d">ON MIDNIGHT PREVIEW</span></p>
     <h2 class="in" style="font-size:44px;margin:0 0 26px;animation-delay:.2s">not a mock-up.</h2>
     <div style="border:1px solid #1f4a31;background:#070b09;padding:24px 28px;font-size:21px;line-height:2">
       <div class="in" style="animation-delay:.9s"><span class="g">✓</span> deployed from lace <span class="d">· contract 31d7fcf8…bd20908d · block 311632</span></div>
       <div class="in" style="animation-delay:1.9s"><span class="g">✓</span> 3 private captures <span class="d">· 3 nullifiers ·</span> <span class="g">no flag anywhere on-chain</span></div>
       <div class="in" style="animation-delay:2.9s"><span class="g">✓</span> private credential <span class="d">· tx eddcd83c…5bc443d5 · block 312522</span></div>
       <div class="in" style="animation-delay:3.9s"><span class="g">✓</span> credential tx contains the prover's pseudonym? <span class="g">no.</span></div>
       <div class="in" style="animation-delay:4.9s"><span class="g">✓</span> proofs generated locally <span class="d">· lace wasm prover</span></div>
     </div>
   </div>`,
);
{
  const v = say('onchain');
  for (let i = 0; i < 5; i++) {
    await wait(i === 0 ? 900 : 1000);
    sfx('tick');
  }
  await v;
}
await glitch(300);

// 14 · HOW IT'S BUILT
await card(
  `<div class="wrap" style="width:1140px">
     <p class="in d" style="font-size:22px;letter-spacing:.2em;margin:0 0 26px">HOW IT'S BUILT</p>
     <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:18px;font-size:19px;line-height:1.55">
       <div class="t pop" style="animation-delay:.3s"><div class="g n">compact</div>4 proving circuits · nullifiers · domain-separated hashes</div>
       <div class="t pop" style="animation-delay:1.3s"><div class="g n">merkle tree</div>private credentials without leaking map keys</div>
       <div class="t pop" style="animation-delay:2.4s"><div class="g n">36 tests</div>adversarial witnesses + transcript privacy checks · CI</div>
       <div class="t pop" style="animation-delay:3.5s"><div class="g n">lace</div>midnight-js 5 · DApp connector · local WASM proving</div>
     </div>
   </div>`,
  `.t{border:1px solid #1f4a31;background:#070b09;padding:20px;min-height:200px}.n{font-size:28px;font-weight:800;margin-bottom:10px}`,
);
{
  const v = say('built');
  for (const d of [300, 1000, 1100, 1100]) {
    await wait(d);
    sfx('pop');
  }
  await v;
}
await glitch(300, true);

// 15 · CLOSE
await card(
  `<div class="floor"></div><div class="sun"></div>
   <div class="wrap" style="text-align:center">
     <div class="pop" style="font-size:120px;font-weight:800;letter-spacing:-.04em;line-height:1">
       <span class="g">⚑</span> <span class="glitch" data-t="flagless">flagless</span>
     </div>
     <div class="in" style="font-size:32px;margin-top:20px;font-weight:700;animation-delay:.5s">capture the flag. <span class="g">reveal nothing.</span></div>
     <div class="in" style="font-size:22px;margin-top:34px;line-height:1.9;animation-delay:1.6s">
       ▶ <span class="g">flag-less-zeta.vercel.app</span><br/>⌥ <span class="g">github.com/CapThunder19/FlagLess</span>
     </div>
     <div class="in d" style="font-size:17px;margin-top:22px;animation-delay:2.4s">built on midnight · midnight buildathon on akindo · wave 3</div>
   </div>`,
);
await say('close', 300);
await wait(3200);
ev('end');

await cdp.send('Page.stopScreencast');
await browser.close();

// ------------------------------------------------------------ write timeline + frame list
const base = frames[0].t;
const timeline = events.map((e) => ({ ...e, t: +(e.t - base).toFixed(3) }));
const total = frames[frames.length - 1].t - base + 0.5;
writeFileSync(join(WORK, 'timeline.json'), JSON.stringify({ total: +total.toFixed(3), events: timeline }, null, 2));
const list = frames
  .map((f, i) => {
    const d = Math.max(0.001, (frames[i + 1]?.t ?? f.t + 0.5) - f.t);
    return `file '${f.file.replace(/\\/g, '/')}'\nduration ${d.toFixed(4)}`;
  })
  .join('\n');
writeFileSync(join(WORK, 'frames.txt'), list + `\nfile '${frames[frames.length - 1].file.replace(/\\/g, '/')}'\n`);
console.log(`recorded ${frames.length} frames · ${total.toFixed(1)}s · ${events.length} timeline events (T0 offset ${(T0 - base).toFixed(2)}s)`);
