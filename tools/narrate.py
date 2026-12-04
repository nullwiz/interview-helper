# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["kokoro-onnx>=0.4.9", "numpy"]
# ///
"""Render the guided lessons' narration to audio/guided/<lesson>/<nn>.mp3 and rewrite guided-audio.js.

    uv run tools/narrate.py          # only the chapters whose text changed
    uv run tools/narrate.py --all    # everything (after changing VOICE, for example)

The page only plays a recording whose hash matches the text on screen, so forgetting to run this is safe:
that chapter is read by the browser's own voice until you do.

Needs node (to read guided-data.js) and ffmpeg. The voice is Kokoro-82M, run locally on the CPU at about
5x realtime. Its model files (~350 MB) are downloaded once to ~/.cache/kokoro-onnx; set KOKORO_DIR to a
folder that already holds kokoro-v1.0.onnx and voices-v1.0.bin to skip that.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
import wave
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "audio" / "guided"
MANIFEST = ROOT / "guided-audio.js"
VOICE = "af_heart"
RATE = 24_000
LEAD, BETWEEN_PARTS, BETWEEN_SENTENCES, TAIL = 0.15, 0.10, 0.34, 0.30    # seconds of silence
MODELS = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"

# The same splitting and hashing the page does, by running the page's own helpers.
EXPORT = """
const fs = require('fs');
const src = ['grind-data.js', 'guided-data.js'].map(f => fs.readFileSync(f, 'utf8')).join(';\\n');
const { GUIDED, guidedParts, guidedHash } = new Function(src + '; return { GUIDED, guidedParts, guidedHash };')();
console.log(JSON.stringify(GUIDED.map(g => ({ id: g.id, chapters: g.chapters.map(c => ({ hash: guidedHash(c), say: c.say.map(guidedParts) })) }))));
"""


def models() -> Kokoro:
    folder = Path(os.environ.get("KOKORO_DIR", Path.home() / ".cache" / "kokoro-onnx")).expanduser()
    folder.mkdir(parents=True, exist_ok=True)
    for name in ("kokoro-v1.0.onnx", "voices-v1.0.bin"):
        if not (folder / name).exists():
            print(f"downloading {name} to {folder} ...")
            urllib.request.urlretrieve(MODELS + name, folder / name)
    return Kokoro(str(folder / "kokoro-v1.0.onnx"), str(folder / "voices-v1.0.bin"))


def silence(seconds: float) -> np.ndarray:
    return np.zeros(int(RATE * seconds), dtype=np.float32)


def render(kokoro: Kokoro, say: list[list[str]], target: Path) -> dict:
    """One chapter -> one mp3. Returns where each sentence starts, so the page can follow and seek."""
    chunks, starts, at = [silence(LEAD)], [], LEAD
    for sentence in say:
        starts.append(round(at, 2))
        for i, part in enumerate(sentence):
            samples, rate = kokoro.create(part, voice=VOICE, speed=1.0, lang="en-us")
            assert rate == RATE, rate
            pause = silence(BETWEEN_PARTS if i < len(sentence) - 1 else BETWEEN_SENTENCES)
            chunks += [samples.astype(np.float32), pause]
            at += (len(samples) + len(pause)) / RATE
    chunks.append(silence(TAIL))
    pcm = (np.clip(np.concatenate(chunks), -1, 1) * 32767).astype("<i2")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        with wave.open(tmp.name, "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(RATE)
            w.writeframes(pcm.tobytes())
        # Constant bitrate, so seeking to a sentence lands where the manifest says it starts.
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp.name, "-ac", "1", "-ar", str(RATE),
                        "-c:a", "libmp3lame", "-b:a", "40k", str(target)], check=True)
    return {"starts": starts, "end": round(len(pcm) / RATE, 2)}


def main() -> None:
    everything = "--all" in sys.argv
    lessons = json.loads(subprocess.run(["node", "-e", EXPORT], cwd=ROOT, check=True, capture_output=True, text=True).stdout)
    old = {}
    if MANIFEST.exists():
        text = MANIFEST.read_text()
        old = json.loads(text[text.index("=") + 1:].strip().rstrip(";"))
    kokoro, manifest, made, t0 = None, {}, 0, time.time()
    for lesson in lessons:
        manifest[lesson["id"]] = {}
        for i, chapter in enumerate(lesson["chapters"]):
            src = f"audio/guided/{lesson['id']}/{i + 1:02d}.mp3"
            have = old.get(lesson["id"], {}).get(str(i))
            if not everything and have and have["hash"] == chapter["hash"] and (ROOT / src).exists():
                manifest[lesson["id"]][str(i)] = have
                continue
            kokoro = kokoro or models()
            timing = render(kokoro, chapter["say"], ROOT / src)
            manifest[lesson["id"]][str(i)] = {"src": src, "hash": chapter["hash"], **timing}
            made += 1
            print(f"  {src}  {timing['end']:.0f}s", flush=True)
    # Recordings of chapters and lessons that no longer exist.
    wanted = {ROOT / c["src"] for chapters in manifest.values() for c in chapters.values()}
    for stale in OUT.glob("*/*.mp3"):
        if stale not in wanted:
            stale.unlink()
            print("  removed", stale.relative_to(ROOT))
    MANIFEST.write_text("// Generated by tools/narrate.py from guided-data.js. Do not edit.\n"
                        "const GUIDED_AUDIO = " + json.dumps(manifest, separators=(",", ":")) + ";\n")
    total = sum(c["end"] for chapters in manifest.values() for c in chapters.values())
    size = sum(f.stat().st_size for f in wanted if f.exists()) / 1e6
    print(f"rendered {made} chapter(s) in {time.time() - t0:.0f}s; {total / 60:.0f} min of audio in all, {size:.1f} MB")


if __name__ == "__main__":
    main()
