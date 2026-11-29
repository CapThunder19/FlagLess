"""Assembles the final promo: frames -> smooth camera zooms (zoompan) -> burned-in
subtitles synced to the voice-over -> H.264 + AAC with loudness normalisation.

Usage: python make_final.py <workdir> <out.mp4>
"""
import json, subprocess, sys, textwrap
from pathlib import Path

W = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "flagless-demo.mp4").resolve()
tl = json.loads((W / "timeline.json").read_text())
EV, TOTAL = tl["events"], tl["total"]
DUR = json.loads((W / "durations.json").read_text())
LINES = {l["id"]: l["text"] for l in json.loads((Path(__file__).with_name("narration.json")).read_text(encoding="utf-8"))}
VIEW_W = 1280  # CSS viewport width the timeline coordinates are in
_fw = subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width",
                               "-of", "csv=p=0", str(sorted((W / "frames").glob("*.jpg"))[0])]).decode().strip()
DPR = int(_fw) / VIEW_W  # actual frame pixels per CSS pixel (screencast may ignore deviceScaleFactor)
MAX_ZOOM = 1.45 if DPR < 1.5 else 1.8  # keep upscaled text crisp

# ---------------------------------------------------------------- zooms
segs, cur = [], None
for e in EV:
    if e["type"] == "zoom":
        if cur:
            cur["b"] = e["t"]
            segs.append(cur)
        cur = {"a": e["t"], "b": None, "cx": e["cx"] * DPR, "cy": e["cy"] * DPR, "s": min(e["scale"], MAX_ZOOM)}
    elif e["type"] in ("unzoom", "end") and cur:
        cur["b"] = e["t"]
        segs.append(cur)
        cur = None
UP, DOWN = 0.65, 0.55


def ss(u):  # smoothstep of a clipped expression
    return f"(({u})*({u})*(3-2*({u})))"


def env(s):
    rise = ss(f"clip((it-{s['a']:.3f})/{UP},0,1)")
    fall = ss(f"clip((it-{s['b']:.3f})/{DOWN},0,1)")
    return f"{rise}*(1-{fall})"


z = "1" + "".join(f"+{s['s'] - 1:.3f}*{env(s)}" for s in segs)


def piecewise(key, default):
    expr = str(default)
    for s in reversed(segs):
        expr = f"if(between(it,{s['a'] - 0.05:.3f},{s['b'] + DOWN + 0.05:.3f}),{s[key]:.1f},{expr})"
    return expr


x = f"clip(({piecewise('cx', 640 * DPR)})-iw/zoom/2,0,iw-iw/zoom)"
y = f"clip(({piecewise('cy', 360 * DPR)})-ih/zoom/2,0,ih-ih/zoom)"

# ---------------------------------------------------------------- subtitles (ASS)
def ts(t):
    t = max(0, t)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


ass = [
    "[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0", "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    "Style: Sub,Consolas,40,&H00F0FFE8,&H00F0FFE8,&H18050A06,&H18050A06,-1,0,0,0,100,100,0,0,3,14,0,2,120,120,64,1",
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
]
for e in EV:
    if e["type"] != "vo":
        continue
    text = LINES[e["id"]].replace("…", "...")
    words, start, dur = text.split(), e["t"] + 0.05, DUR[e["id"]]
    # split long lines into ~2-line chunks timed by word share
    chunks, buf = [], []
    for w in words:
        buf.append(w)
        if len(" ".join(buf)) > 62 and w[-1] in ".,?!:":
            chunks.append(" ".join(buf))
            buf = []
    if buf:
        chunks.append(" ".join(buf))
    total_chars = sum(len(c) for c in chunks)
    t = start
    for c in chunks:
        d = dur * len(c) / total_chars
        wrapped = "\\N".join(textwrap.wrap(c, 58))
        ass.append(f"Dialogue: 0,{ts(t)},{ts(t + d - 0.04)},Sub,,0,0,0,,{wrapped}")
        t += d
(W / "subs.ass").write_text("\n".join(ass) + "\n", encoding="utf-8")

# ---------------------------------------------------------------- encode
graph = (
    f"[0:v]fps=30,zoompan=z='{z}':x='{x}':y='{y}':d=1:s=1920x1080:fps=30,"
    f"subtitles=subs.ass,format=yuv420p[v];"
    f"[1:a]loudnorm=I=-14:TP=-1.5:LRA=11[a]"
)
(W / "graph.txt").write_text(graph)
cmd = ["ffmpeg", "-y", "-v", "error", "-stats", "-f", "concat", "-safe", "0", "-i", "frames.txt", "-i", "mix.wav",
       "-/filter_complex", "graph.txt", "-map", "[v]", "-map", "[a]",
       "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
       "-movflags", "+faststart", "-shortest", str(OUT)]
subprocess.run(cmd, cwd=W, check=True)
print(f"wrote {OUT} · frames {_fw}px wide (x{DPR:g}) · {len(segs)} camera moves · {sum(1 for e in EV if e['type'] == 'vo')} subtitles")
