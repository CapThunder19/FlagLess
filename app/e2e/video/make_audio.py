"""Synthesises an original synthwave score + sound effects, places the voice-over
on the recorded timeline, ducks the music under the voice, and writes mix.wav.

Everything is generated here, so the soundtrack is free of third-party rights.
Usage: python make_audio.py <workdir>
"""
import json, subprocess, sys, wave
from pathlib import Path
import numpy as np

W = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
SR = 48000
_seed = [7]


def uniform(n):
    """Deterministic pseudo-random numbers in [0, 1) without numpy.random
    (whose DLL can be blocked by Windows Application Control)."""
    i = np.arange(n, dtype=np.float64) + _seed[0] * 7919.0
    _seed[0] += n + 1
    return np.modf(np.abs(np.sin(i * 12.9898 + 78.233) * 43758.5453))[0]


def noise(n):
    return uniform(n) * 2 - 1
tl = json.loads((W / "timeline.json").read_text())
TOTAL = tl["total"]
EV = tl["events"]
N = int(TOTAL * SR) + SR


def t_of(kind, **match):
    for e in EV:
        if e["type"] == kind and all(e.get(k) == v for k, v in match.items()):
            return e["t"]
    return None


def _filt(x, mag):
    """Zero-phase filtering in the frequency domain (numpy only: SciPy's DLLs can be
    blocked by Windows Application Control)."""
    x = np.asarray(x, dtype=np.float64)
    if len(x) < 4:
        return x
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(np.fft.rfft(x) * mag(np.maximum(f, 1e-6)), len(x))


def lp(x, hz, order=2):
    return _filt(x, lambda f: 1 / np.sqrt(1 + (f / hz) ** (2 * order)))


def hp(x, hz, order=2):
    return _filt(x, lambda f: 1 / np.sqrt(1 + (hz / f) ** (2 * order)))


def bp(x, lo, hi, order=2):
    return hp(lp(x, hi, order), lo, order)


def tt(sec):
    return np.arange(int(sec * SR)) / SR


def place(buf, clip, at, gain=1.0):
    i = int(at * SR)
    if i >= len(buf) or i < 0:
        return
    j = min(len(buf), i + len(clip))
    buf[i:j] += clip[: j - i] * gain


def midi(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def saw(f, t, harm=8):
    return sum(np.sin(2 * np.pi * f * k * t) / k for k in range(1, harm + 1)) * 0.6


# ---------------------------------------------------------------- music
BPM = 114
BEAT = 60 / BPM
BAR = 4 * BEAT
t_drop = t_of("drop") or 15.0
t_riser = t_of("riser") or max(0.0, t_drop - 6)
t_close = t_of("vo", id="close") or TOTAL - 6

CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]  # Am F C G
BASS = [45, 41, 36, 43]

pad = np.zeros(N)
arp = np.zeros(N)
bass = np.zeros(N)
drums = np.zeros(N)
fx = np.zeros(N)

# pad: detuned saws per bar, soft attack
for b in range(int(TOTAL / BAR) + 1):
    start = b * BAR
    ch = CHORDS[b % 4]
    t = tt(BAR + 0.6)
    env = np.minimum(1, t / 0.5) * np.exp(-np.maximum(0, t - BAR) * 6)
    s = sum(saw(midi(n) * d, t, 6) for n in ch for d in (0.996, 1.004))
    place(pad, lp(s * env, 1400) * 0.10, start)

# arp: 16th-note plucks over chord tones
step = BEAT / 4
pattern = [0, 1, 2, 3, 2, 1, 0, 2]
for i in range(int(TOTAL / step)):
    at = i * step
    ch = CHORDS[int(at / BAR) % 4]
    tones = [ch[0] + 12, ch[1] + 12, ch[2] + 12, ch[0] + 24]
    f = midi(tones[pattern[i % len(pattern)]])
    t = tt(step * 1.8)
    s = (np.sin(2 * np.pi * f * t) + 0.33 * np.sin(6 * np.pi * f * t) + 0.18 * np.sin(10 * np.pi * f * t)) * np.exp(-t * 9)
    place(arp, s * 0.09, at)

intro = np.arange(N) / SR < t_drop
arp = np.where(intro, lp(arp, 1800), arp)

# bass: 8th notes after the drop
for i in range(int(TOTAL / (BEAT / 2))):
    at = i * BEAT / 2
    if at < t_drop or at > t_close:
        continue
    f = midi(BASS[int(at / BAR) % 4])
    t = tt(BEAT / 2 * 0.92)
    env = np.minimum(1, t / 0.005) * np.exp(-t * 4)
    place(bass, lp(saw(f, t, 10) * env, 520) * 0.35, at)


def kick():
    t = tt(0.38)
    f = 45 + 115 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8) * 0.9


def clap():
    t = tt(0.22)
    n = bp(noise(len(t)), 900, 3200)
    env = np.exp(-t * 20) + 0.6 * np.exp(-np.maximum(0, t - 0.012) * 40) * (t > 0.012)
    return n * env * 0.35


def hat():
    t = tt(0.07)
    return hp(noise(len(t)), 7000) * np.exp(-t * 70) * 0.16


K, C, H = kick(), clap(), hat()
side = np.ones(N)
for i in range(int(TOTAL / BEAT) + 1):
    at = i * BEAT
    if t_drop <= at < t_close:
        place(drums, K, at)
        if i % 2 == 1:
            place(drums, C, at)
        seg = tt(BEAT)
        a = int(at * SR)
        side[a : a + len(seg)] = np.minimum(side[a : a + len(seg)], 1 - 0.55 * np.exp(-seg / 0.11))
    if t_drop <= at + BEAT / 2 < t_close:
        place(drums, H, at + BEAT / 2)

# riser into the drop + impact on it
rl = max(1.0, t_drop - t_riser)
rt = tt(rl)
rnoise = noise(len(rt))
chunks = np.array_split(np.arange(len(rt)), 48)
riser = np.zeros(len(rt))
for k, idx in enumerate(chunks):
    riser[idx] = lp(rnoise[idx], 300 + 9000 * (k / 48) ** 2)
riser *= (rt / rl) ** 2.2 * 0.22
riser += np.sin(2 * np.pi * np.cumsum(180 + 900 * (rt / rl) ** 2) / SR) * (rt / rl) ** 3 * 0.05
place(fx, riser, t_riser)
it = tt(1.8)
boom = np.sin(2 * np.pi * np.cumsum(32 + 60 * np.exp(-it * 9)) / SR) * np.exp(-it * 2.6) * 0.9
crash = hp(noise(len(it)), 4000) * np.exp(-it * 2.2) * 0.12
place(fx, boom + crash, t_drop)

pad_pumped = pad * np.where(np.arange(N) / SR >= t_drop, side, 1)
music = pad_pumped + arp + bass + drums * 0.85 + fx
# fade in/out
tm = np.arange(N) / SR
music *= np.clip(tm / 1.5, 0, 1) * np.clip((TOTAL - tm) / 3.5, 0, 1)

# ---------------------------------------------------------------- sound effects
def s_click():
    t = tt(0.035)
    return hp(noise(len(t)), 3000) * np.exp(-t * 220) * 0.5 + np.sin(2 * np.pi * 1900 * t) * np.exp(-t * 160) * 0.25


def s_tick():
    t = tt(0.06)
    return np.sin(2 * np.pi * 2600 * t) * np.exp(-t * 70) * 0.35


def s_pop():
    t = tt(0.1)
    return np.sin(2 * np.pi * np.cumsum(500 + 700 * t / 0.1) / SR) * np.exp(-t * 35) * 0.5


def s_whoosh():
    t = tt(0.5)
    n = noise(len(t))
    out = np.zeros(len(t))
    for k, idx in enumerate(np.array_split(np.arange(len(t)), 20)):
        c = 600 + 5000 * np.sin(np.pi * k / 20)
        out[idx] = bp(n[idx], c * 0.6, min(c * 1.4, 20000))
    return out * np.sin(np.pi * t / 0.5) ** 2 * 0.5


def s_success():
    out = np.zeros(int(0.9 * SR))
    for k, (f, at) in enumerate([(1046.5, 0.0), (1568.0, 0.085), (2093.0, 0.17)]):
        t = tt(0.7)
        s = (np.sin(2 * np.pi * f * t) + 0.25 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 5.5)
        i = int(at * SR)
        out[i : i + len(s)] += s[: len(out) - i] * (0.32 - 0.05 * k)
    return out


def s_error():
    t = tt(0.32)
    sq = np.sign(np.sin(2 * np.pi * 110 * t)) + np.sign(np.sin(2 * np.pi * 116.5 * t))
    return lp(sq, 900) * np.exp(-t * 6) * 0.22


def s_impact():
    t = tt(1.2)
    b = np.sin(2 * np.pi * np.cumsum(40 + 90 * np.exp(-t * 14)) / SR) * np.exp(-t * 3.5)
    n = lp(noise(len(t)), 2500) * np.exp(-t * 9) * 0.4
    return (b + n) * 0.55


def s_glitch():
    t = tt(0.34)
    n = noise(len(t))
    gate = np.repeat(uniform(len(t) // 600 + 1) > 0.35, 600)[: len(t)]
    crushed = np.round(n * 3) / 3
    tone = np.sign(np.sin(2 * np.pi * np.repeat(np.array([180, 340, 760, 1500])[(uniform(len(t) // 900 + 1) * 4).astype(int)], 900)[: len(t)] * t))
    return (crushed * 0.5 + tone * 0.25) * gate * np.exp(-t * 3) * 0.32


def s_typing():
    out = np.zeros(int(0.9 * SR))
    for at in np.sort(uniform(16)) * 0.85:
        c = s_click() * (0.5 + uniform(1)[0] * 0.4)
        i = int(at * SR)
        out[i : i + len(c)] += c[: len(out) - i]
    return out * 0.6


SFX = {"click": s_click(), "tick": s_tick(), "pop": s_pop(), "whoosh": s_whoosh(), "success": s_success(),
       "error": s_error(), "impact": s_impact(), "glitch": s_glitch(), "typing": s_typing()}
sfx = np.zeros(N)
for e in EV:
    if e["type"] == "sfx" and e["name"] in SFX:
        place(sfx, SFX[e["name"]], e["t"])

# ---------------------------------------------------------------- voice-over
def load_mp3(path):
    raw = subprocess.check_output(["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"])
    return np.frombuffer(raw, dtype=np.int16).astype(np.float64) / 32768


vo = np.zeros(N)
for e in EV:
    if e["type"] == "vo":
        place(vo, load_mp3(W / "vo" / f"{e['id']}.mp3"), e["t"] + 0.05)
vo = hp(vo, 80) * 1.15

# duck music under the voice (10 ms blocks, fast attack, slow release)
blk = SR // 100
env = np.abs(vo[: len(vo) // blk * blk]).reshape(-1, blk).max(axis=1)
target = 1 - 0.72 * np.clip(env / 0.05, 0, 1)
g = np.ones_like(target)
for i in range(1, len(target)):
    a = 0.5 if target[i] < g[i - 1] else 0.04
    g[i] = g[i - 1] + a * (target[i] - g[i - 1])
duck = np.repeat(g, blk)
duck = np.pad(duck, (0, N - len(duck)), constant_values=1)

# ---------------------------------------------------------------- master (stereo)
music_d = music * duck * 0.30
arp_l = arp * duck * 0.30
left = music_d + 0.15 * arp_l + vo + sfx * 0.6
right = music_d - 0.15 * arp_l + vo + sfx * 0.6
mix = np.stack([left, right], axis=1)
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= max(1e-9, np.abs(mix).max()) / 0.89
mix = mix[: int(TOTAL * SR)]

with wave.open(str(W / "mix.wav"), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype(np.int16).tobytes())
print(f"mix.wav · {TOTAL:.1f}s · drop at {t_drop:.1f}s · {sum(1 for e in EV if e['type'] == 'sfx')} sfx · {sum(1 for e in EV if e['type'] == 'vo')} voice lines")
