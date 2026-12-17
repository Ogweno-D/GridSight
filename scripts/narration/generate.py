"""Generates the walkthrough's narration clips offline with Kokoro-82M (Apache-2.0 weights) via kokoro-onnx (MIT).

No paid API or key, and nothing runs at app runtime: the app ships the resulting MP3s plus a manifest of each clip's
text and duration (the walkthrough uses durations to keep the voice, captions and scenes in step).

Usage (see scripts/narration/README.md):
  npx vite-node scripts/narration/export-lines.ts > /tmp/lines.json
  python -I scripts/narration/generate.py /tmp/lines.json src/simulation/audio/narration \
      --model <dir>/kokoro-v1.0.onnx --voices <dir>/voices-v1.0.bin [--voice af_heart] [--speed 1.0] [--force]

Only lines whose text, voice or speed changed are regenerated. Clips are loudness-normalised (EBU R128, -18 LUFS,
-1.5 dBTP), trimmed of leading/trailing silence and encoded as 24 kHz (Kokoro's native rate) mono 48 kbps MP3; the app bundles them inline (no runtime fetch).
"""
import argparse, json, os, subprocess, sys, tempfile

def run(cmd):
    return subprocess.run(cmd, check=True, capture_output=True, text=True).stdout

def duration(path):
    return round(float(run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]).strip()), 3)

def main():
    p = argparse.ArgumentParser()
    p.add_argument('lines'); p.add_argument('out')
    p.add_argument('--model', required=True); p.add_argument('--voices', required=True)
    p.add_argument('--voice', default='af_heart'); p.add_argument('--speed', type=float, default=1.0)
    p.add_argument('--force', action='store_true')
    a = p.parse_args()
    import soundfile as sf
    from kokoro_onnx import Kokoro
    lines = json.load(open(a.lines, encoding='utf-8'))
    manifest_path = os.path.join(a.out, 'manifest.json')
    old = json.load(open(manifest_path, encoding='utf-8')) if os.path.exists(manifest_path) else {'lines': {}}
    generator = f'kokoro-onnx · Kokoro-82M v1.0 · voice {a.voice} · speed {a.speed}'
    same_voice = old.get('generator') == generator
    tts = Kokoro(a.model, a.voices)
    out_lines = {}
    for line_id, text in lines.items():
        file = f'{line_id}.mp3'
        target = os.path.join(a.out, file)
        prev = old.get('lines', {}).get(line_id)
        if not a.force and same_voice and prev and prev.get('text') == text and os.path.exists(target):
            out_lines[line_id] = prev; continue
        samples, rate = tts.create(text, voice=a.voice, speed=a.speed, lang='en-us')
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, 'raw.wav'); sf.write(wav, samples, rate)
            trim = 'silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.08,areverse'
            run(['ffmpeg', '-y', '-v', 'error', '-i', wav, '-af', f'{trim},loudnorm=I=-18:TP=-1.5:LRA=7,aresample=24000',
                 '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', target])
        out_lines[line_id] = {'text': text, 'file': file, 'duration': duration(target)}
        print(f'{line_id}: {out_lines[line_id]["duration"]}s', file=sys.stderr)
    for stale in set(old.get('lines', {})) - set(lines):
        path = os.path.join(a.out, old['lines'][stale]['file'])
        if os.path.exists(path): os.remove(path)
    json.dump({'voice': f'Kokoro-82M {a.voice} (Apache-2.0)', 'generator': generator, 'lines': out_lines},
              open(manifest_path, 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    open(manifest_path, 'a').write('\n')

if __name__ == '__main__':
    main()
