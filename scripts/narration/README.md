# Narration clips

The walkthrough's spoken lines live in `src/simulation/audio/voiceover.ts` (`VOICE_LINES`). The audio is generated
offline, at development time, and committed to `src/simulation/audio/narration/` with a `manifest.json` that records
each clip's text and duration. Nothing here runs in the app.

- Model: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0, open weights under **Apache-2.0** (commercial use permitted), via [`kokoro-onnx`](https://github.com/thewh1teagle/kokoro-onnx) (MIT). The phonemiser it uses (espeak-ng, GPL) runs only on the developer's machine; it isn't shipped.
- Voice: `af_heart`, speed 1.0. Output: trimmed, loudness-normalised (−18 LUFS, −1.5 dBTP), 24 kHz mono 48 kbps MP3.

## Regenerate after changing a line

```bash
python3 -m venv ~/.cache/gridsight-tts/venv
~/.cache/gridsight-tts/venv/bin/pip install kokoro-onnx soundfile
# model files (~330 MB) from the kokoro-onnx v1.0 release:
#   kokoro-v1.0.onnx and voices-v1.0.bin → ~/.cache/gridsight-tts/models/
npx vite-node scripts/narration/export-lines.ts > /tmp/lines.json
~/.cache/gridsight-tts/venv/bin/python -I scripts/narration/generate.py /tmp/lines.json src/simulation/audio/narration \
  --model ~/.cache/gridsight-tts/models/kokoro-v1.0.onnx --voices ~/.cache/gridsight-tts/models/voices-v1.0.bin
npm test   # fails if any clip is stale or missing
```

Only changed lines are regenerated (`--force` redoes all). Clip durations feed the walkthrough's timing
(`fitPlanToVoice`), so keep lines within about one beat. The timing test reports beats that would need stretching.

## Replacing the voice

For investor-grade delivery, a professional (for example Kenyan) voice artist can record the same 53 lines. Save them
with the same file names, update `manifest.json` (text, file, duration in seconds) and keep the text identical to
`VOICE_LINES`. The tests then confirm the set is complete and in sync.
