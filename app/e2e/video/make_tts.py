"""Generate the voice-over clips with Microsoft Edge neural TTS and record their durations."""
import asyncio, json, subprocess, sys
from pathlib import Path
import edge_tts

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "out")
VOICE, RATE, PITCH = "en-US-AndrewNeural", "+7%", "-2Hz"

async def main():
    (OUT / "vo").mkdir(parents=True, exist_ok=True)
    lines = json.loads(Path(__file__).with_name("narration.json").read_text(encoding="utf-8"))
    durations = {}
    for line in lines:
        mp3 = OUT / "vo" / f"{line['id']}.mp3"
        await edge_tts.Communicate(line["text"], VOICE, rate=RATE, pitch=PITCH).save(str(mp3))
        d = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                           "-of", "default=nw=1:nk=1", str(mp3)]).decode().strip())
        durations[line["id"]] = round(d, 3)
        print(f"{line['id']:10s} {d:5.2f}s")
    (OUT / "durations.json").write_text(json.dumps(durations, indent=2))
    print(f"total voice {sum(durations.values()):.1f}s")

asyncio.run(main())
