import asyncio
import json
import os
import subprocess
import numpy as np
import edge_tts

# (text, pause_after_seconds)
SCRIPT_LINES = [
    ("You might be an unpaid background character inside a billionaire's favorite video game.", 0.20),
    ("Meet Gary. It's Tuesday, his coffee costs nine dollars, and his bus just vanished.", 0.14),
    ("Three blocks away, a guy in a gold suit buys the whole street without checking the price.", 0.14),
    ("Gary thinks life is just unfair, until he starts spotting the glitches.", 0.14),
    ("Nothing can move faster than light, almost like the server has a speed limit.", 0.14),
    ("Tiny particles don't pick a spot until someone looks—the exact trick games use to save graphics power.", 0.14),
    ("In 2016, real Silicon Valley billionaires even paid scientists to check if we're inside a simulation.", 0.16),
    ("Then Gary's rent doubles overnight, and the sky flickers for half a second.", 0.24),
    ("Luckily, there's zero proof rich people are playing us like a game.", 0.18),
    ("Unluckily, that's the exact thing you'd hide from the characters.", 0.26),
    ("You see, in 2003, Oxford philosopher Nick Bostrom did the math.", 0.14),
    ("Ever played a city-builder game? You drop tiny people on a map, hike their rent, and give yourself unlimited gold.", 0.14),
    ("Bostrom argued if future civilizations run millions of simulated worlds, our odds of being in the real one are basically zero.", 0.14),
    ("And who owns a planet-sized supercomputer? Not Gary—the trillionaires running the server for fun.", 0.14),
    ("That's why they spawn with cheat codes while everyone else grinds for coffee.", 0.18),
    ("So if your day feels rigged, don't blame bad luck—someone upstairs just bought the deluxe edition.", 0.25),
]

VOICE = "en-US-AndrewNeural"
RATE = "+18%"
SR = 48000

HERE = os.path.dirname(os.path.abspath(__file__))
TMP_DIR = os.path.join(HERE, "_segs")
WAV_PATH = os.path.join(HERE, "voice.wav")
WORDS_PATH = os.path.join(HERE, "words.json")
LINES_PATH = os.path.join(HERE, "lines.json")


def decode_mp3_f32(path: str) -> np.ndarray:
    cmd = ["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", str(SR), "-"]
    raw = subprocess.check_output(cmd)
    return np.frombuffer(raw, dtype=np.float32).copy()


def trim_silence(x: np.ndarray, thresh: float = 0.008, pad_s: float = 0.02):
    idx = np.where(np.abs(x) > thresh)[0]
    if len(idx) == 0:
        return x, 0.0
    pad = int(pad_s * SR)
    i0 = max(0, int(idx[0]) - pad)
    i1 = min(len(x), int(idx[-1]) + pad)
    return x[i0:i1], i0 / SR


def write_wav_24(path: str, x: np.ndarray):
    x = np.clip(x, -1.0, 1.0)
    cmd = ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "pcm_s24le", path]
    subprocess.run(cmd, input=x.astype(np.float32).tobytes(), check=True)


async def gen_segment(i: int, text: str):
    os.makedirs(TMP_DIR, exist_ok=True)
    mp3 = os.path.join(TMP_DIR, f"seg_{i:02d}.mp3")
    comm = edge_tts.Communicate(text, voice=VOICE, rate=RATE, boundary="WordBoundary")
    words = []
    with open(mp3, "wb") as f:
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                s = chunk["offset"] / 1e7
                e = (chunk["offset"] + chunk["duration"]) / 1e7
                words.append({"w": chunk["text"], "s": s, "e": e})
    x = decode_mp3_f32(mp3)
    x_trim, lead_s = trim_silence(x)
    # Shift word timings by trimmed lead
    for w in words:
        w["s"] = max(0.0, w["s"] - lead_s)
        w["e"] = max(w["s"] + 0.03, w["e"] - lead_s)
    return x_trim, words


async def main():
    chunks = [np.zeros(int(0.08 * SR), dtype=np.float32)]  # start at frame 2-3 (0.08s)
    cursor = 0.08
    all_words = []
    line_timings = []

    for i, (text, pause) in enumerate(SCRIPT_LINES):
        seg, words = await gen_segment(i, text)
        dur = len(seg) / SR
        line_start = cursor
        for w in words:
            all_words.append({
                "w": w["w"],
                "s": round(cursor + w["s"], 3),
                "e": round(cursor + min(w["e"], dur), 3),
                "line": i,
            })
        chunks.append(seg)
        cursor += dur
        line_timings.append({
            "i": i,
            "s": round(line_start, 3),
            "e": round(cursor, 3),
            "text": text,
        })
        if pause > 0:
            chunks.append(np.zeros(int(pause * SR), dtype=np.float32))
            cursor += pause

    full = np.concatenate(chunks)
    write_wav_24(WAV_PATH, full)
    with open(WORDS_PATH, "w", encoding="utf-8") as f:
        json.dump(all_words, f, indent=2)
    with open(LINES_PATH, "w", encoding="utf-8") as f:
        json.dump(line_timings, f, indent=2)

    dur = len(full) / SR
    print(f"Generated {WAV_PATH}: {dur:.3f}s ({int(round(dur*30))} frames @ 30fps), {len(all_words)} words ({len(all_words)/dur:.2f} w/s)")
    for lt in line_timings:
        print(f"  L{lt['i']:02d} [{lt['s']:6.2f}s - {lt['e']:6.2f}s] (f{int(round(lt['s']*30)):4d}-f{int(round(lt['e']*30)):4d}): {lt['text'][:55]}")


if __name__ == "__main__":
    asyncio.run(main())
