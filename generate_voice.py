#!/usr/bin/env python3
"""Generates the customers' voice clips in src/assets/voice/.

Uses Piper (https://github.com/OHF-Voice/piper1-gpl) with the Arabic voice
ar_JO-kareem-medium from https://huggingface.co/rhasspy/piper-voices

    pip install piper-tts lameenc numpy
    python scripts/generate_voice.py path/to/ar_JO-kareem-medium.onnx [clip ...]

The text is fully vowelled on purpose, and words ending in ta marbuta are spelt
with ha so the engine pronounces them the colloquial way.

Any clip can be replaced by a real recording: just keep the same file name.
"""

import pathlib
import sys

import lameenc
import numpy as np
from piper import PiperVoice, SynthesisConfig

OUT = pathlib.Path(__file__).resolve().parent.parent / "src" / "assets" / "voice"

DISHES = {
    "saltah": "سَلْتَه",
    "fahsa": "فَحْسَه",
    "malawah": "مَلُوحْ",
    "tea": "شَاهِي عَدَنِي",
    "mandi": "مَنْدِي",
    "bintsahn": "بِنْتِصَّحْنْ",
    "fish": "سَمَكْ مَخْبَازَه",
}
COUNTS = {1: "وَاحِدْ", 2: "اِثْنِينْ", 3: "ثَلَاثَه"}

PHRASES = {
    "call": "يَا وَلَدْ!",
    "thanks": "تِسْلَمْ يَا وَلَدْ!",
    "hurry": "يَا وَلَدْ! وِينَ الأَكْلْ؟",
    "angry": "خَلَاصْ! مَا عَادْ نِشْتِي شَيْء!",
    "bill": "يَا وَلَدْ! هَاتِ الحِسَابْ!",
}
for dish, word in DISHES.items():
    for n, count in COUNTS.items():
        PHRASES[f"q{n}-{dish}"] = f"{count} {word}!"
    PHRASES[f"and-{dish}"] = f"وَوَاحِدْ {word}!"


def synthesize(voice: PiperVoice, text: str) -> tuple[np.ndarray, int]:
    chunks = list(voice.synthesize(text, SynthesisConfig(length_scale=1.02)))
    rate = chunks[0].sample_rate
    gap = np.zeros(int(rate * 0.08), dtype=np.float32)
    parts: list[np.ndarray] = []
    for chunk in chunks:
        audio = chunk.audio_float_array.astype(np.float32)
        loud = np.flatnonzero(np.abs(audio) > 0.015)
        if loud.size:
            audio = audio[max(0, loud[0] - int(rate * 0.015)) : loud[-1] + int(rate * 0.05)]
        if parts:
            parts.append(gap)
        parts.append(audio)
    out = np.concatenate(parts)
    return out * (0.89 / max(1e-6, float(np.abs(out).max()))), rate


def to_mp3(audio: np.ndarray, rate: int) -> bytes:
    encoder = lameenc.Encoder()
    encoder.set_bit_rate(40)
    encoder.set_in_sample_rate(rate)
    encoder.set_channels(1)
    encoder.set_quality(2)
    pcm = (audio * 32767).astype(np.int16)
    return bytes(encoder.encode(pcm.tobytes()) + encoder.flush())


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    voice = PiperVoice.load(sys.argv[1])
    voice.use_tashkeel = False  # the text already carries its vowels
    OUT.mkdir(parents=True, exist_ok=True)
    total = 0
    for name in sys.argv[2:] or PHRASES:
        audio, rate = synthesize(voice, PHRASES[name])
        data = to_mp3(audio, rate)
        (OUT / f"{name}.mp3").write_bytes(data)
        total += len(data)
        print(f"{name:14s} {len(audio) / rate:4.2f}s")
    print(f"total {total / 1024:.0f} KB")


if __name__ == "__main__":
    main()
