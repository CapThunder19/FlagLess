# Demo video pipeline

Builds `flagless-demo.mp4` (1080p, about 2 minutes) from the live app: voice-over, original synthwave score, sound effects, camera zooms and burned-in subtitles.

| Step | Script | Output |
|---|---|---|
| 1. Voice-over | `make_tts.py`: Microsoft Edge neural TTS (`en-US-AndrewNeural`) from `narration.json` | `out/vo/*.mp3`, `out/durations.json` |
| 2. Recording | `record.mjs`: Playwright drives the app and title scenes; Chrome screencast frames; timeline of voice lines, sound effects, zooms and the music drop | `out/frames/`, `out/timeline.json` |
| 3. Audio | `make_audio.py`: synthesises the score and sound effects (no third-party audio), places the voice, ducks music under speech | `out/mix.wav` |
| 4. Final | `make_final.py`: ffmpeg zoompan camera moves, ASS subtitles, H.264/AAC, loudness -14 LUFS | `flagless-demo.mp4` |

Run everything with `npm run video -w app` (needs Python with `edge-tts` and `numpy`, plus `ffmpeg` on PATH). Set `FLAGLESS_URL` to record a local dev server instead of the live site.
