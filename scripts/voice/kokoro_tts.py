"""
Records the game's English phrases with Kokoro-82M (Apache-2.0) through
kokoro-onnx, offline. Called by scripts/generate-voice.mjs with a job file;
the game itself never runs this.

job.json:
  {"model": "...kokoro-v1.0.onnx", "voices": "...voices-v1.0.bin",
   "voice": "bf_emma", "speed": 0.9, "lang": "en-gb",
   "items": [{"text": "Let's go!", "wav": "/tmp/.../lets-go.wav"}]}

An item may bring its own "voice", "lang" and "speed" (Santa's "Ho ho ho!").

Kokoro sometimes slurs a short phrase on its own (a breath that sounds like
"the" in front of the word). With "whisper" set to a folder, every phrase is
recorded in a few takes (other end punctuation, a little faster or slower) and a local
Whisper speech recogniser picks the take it understands best: the one it hears
word for word, most confidently. Without it the plain phrase is used.

Each clip is trimmed of silence, brought to the same loudness and written as
16-bit WAV; the Node script encodes it. A report of the chosen takes goes to
job["report"].
"""

import difflib
import json
import re
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

FRAME_S = 0.01
# Silence kept before and after the words, and the fade at both ends.
PAD_S = 0.04
FADE_S = 0.012
# Loudness of the spoken part (RMS, dBFS) and the highest peak allowed.
TARGET_RMS_DB = -19.0
PEAK_DB = -1.5


def frame_rms(a: np.ndarray, sr: int) -> tuple[np.ndarray, int]:
    n = int(sr * FRAME_S)
    frames = len(a) // n
    return np.sqrt((a[: frames * n].reshape(frames, n) ** 2).mean(axis=1)), n


def trim(a: np.ndarray, sr: int) -> np.ndarray:
    rms, n = frame_rms(a, sr)
    loud = np.nonzero(rms > max(rms.max() * 0.04, 1e-4))[0]
    if len(loud) == 0:
        return a
    pad = int(sr * PAD_S)
    return a[max(0, loud[0] * n - pad) : min(len(a), (loud[-1] + 1) * n + pad)]


def level(a: np.ndarray, sr: int) -> np.ndarray:
    rms, _ = frame_rms(a, sr)
    voiced = rms[rms > rms.max() * 0.1]
    current = float(np.sqrt((voiced**2).mean())) if len(voiced) else 1e-6
    a = a * (10 ** (TARGET_RMS_DB / 20) / max(current, 1e-6))
    limit = 10 ** (PEAK_DB / 20)
    peak = float(np.abs(a).max())
    return a * (limit / peak) if peak > limit else a


def fade(a: np.ndarray, sr: int) -> np.ndarray:
    f = min(int(sr * FADE_S), len(a) // 2)
    ramp = np.linspace(0.0, 1.0, f)
    a = a.copy()
    a[:f] *= ramp
    a[len(a) - f :] *= ramp[::-1]
    return a


def words(text: str) -> str:
    text = text.lower().replace("'", "").replace("harbor", "harbour").replace("-", " ")
    return " ".join(re.sub(r"[^a-z ]", " ", text).split())


class Judge:
    """A local Whisper model that tells how well a take can be understood."""

    def __init__(self, folder: str) -> None:
        from faster_whisper import WhisperModel

        self.model = WhisperModel("small.en", device="cpu", compute_type="int8", download_root=folder)

    def hear(self, audio: np.ndarray, sr: int) -> tuple[str, float]:
        a16 = np.interp(np.arange(0, len(audio), sr / 16000), np.arange(len(audio)), audio).astype(np.float32)
        segments = list(self.model.transcribe(a16, language="en", beam_size=5, without_timestamps=True)[0])
        heard = " ".join(s.text for s in segments).strip()
        return heard, float(np.mean([s.avg_logprob for s in segments])) if segments else -9.0


def takes(text: str, say: str | None, speed: float) -> list[tuple[str, float]]:
    if say:
        return [(say, speed)]
    base = text.rstrip("!?.,")
    texts = list(dict.fromkeys([text, base + ".", base + "!", base + ","]))
    speeds = [round(speed + d, 2) for d in (0.0, 0.05, -0.05, -0.1)]
    return [(t, s) for s in speeds for t in texts]


def main() -> None:
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    tts = Kokoro(job["model"], job["voices"])
    judge = Judge(job["whisper"]) if job.get("whisper") else None
    report = {}
    for item in job["items"]:
        best = None
        voice = item.get("voice", job["voice"])
        lang = item.get("lang", job["lang"])
        base_speed = item.get("speed", job["speed"])
        for say, speed in takes(item["text"], item.get("say"), base_speed) if judge else [(item.get("say", item["text"]), base_speed)]:
            audio, sr = tts.create(say, voice=voice, speed=speed, lang=lang)
            audio = fade(level(trim(np.asarray(audio, dtype=np.float64), sr), sr), sr)
            heard, confidence = judge.hear(audio, sr) if judge else ("", 0.0)
            similar = difflib.SequenceMatcher(None, words(heard), words(item["text"])).ratio()
            score = (words(heard) == words(item["text"]), similar, confidence)
            if best is None or score > best[0]:
                best = (score, audio, sr, {"say": say, "speed": speed, "heard": heard})
        _, audio, sr, take = best
        sf.write(item["wav"], audio.astype(np.float32), sr, subtype="PCM_16")
        report[item["text"]] = take
        mark = "" if not judge else ("  ok" if best[0][0] else f"  (heard {take['heard']!r})")
        print(f"  {item['text']}  ({len(audio) / sr:.2f} s, {take['say']!r} at {take['speed']}){mark}", flush=True)
    if job.get("report"):
        json.dump(report, open(job["report"], "w", encoding="utf-8"), ensure_ascii=False)


if __name__ == "__main__":
    main()
