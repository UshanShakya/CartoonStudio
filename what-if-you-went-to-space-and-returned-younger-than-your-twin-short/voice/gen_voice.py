import asyncio
import json
import os
import subprocess
import numpy as np
import edge_tts

SCRIPT_LINES = [
    ("Two brothers were born on the same day—but somehow, one ended up forty-five years older than the other.", 0.22),
    ("In 2050, two identical twins celebrate their twenty-fifth birthday.", 0.14),
    ("One boards a futuristic spaceship capable of travelling at nearly the speed of light, while his brother stays on Earth.", 0.14),
    ("Before launching, he promises he'll be back in just five years.", 0.16),
    ("Five years pass aboard the ship, and the astronaut finally lands back home.", 0.14),
    ("He steps out smiling—but his brother is nowhere to be seen.", 0.16),
    ("Instead, an elderly man walks up with tears in his eyes.", 0.16),
    ("The astronaut asks, Do you know where my brother is?", 0.18),
    ("The old man smiles and says, I've been waiting fifty years for you, idiot.", 0.28),
    ("The astronaut freezes.", 0.22),
    ("He's only thirty years old—yet his identical twin is now seventy-five.", 0.20),
    ("You see, this is called time dilation, predicted by Albert Einstein.", 0.14),
    ("The closer you travel to the speed of light, the slower time ticks for you compared to everyone back on Earth.", 0.14),
    ("It's like two identical clocks—one racing on a rocket, the other sitting still—suddenly running at completely different speeds.", 0.16),
    ("They were born on the exact same day, yet lived through two completely different amounts of time.", 0.18),
    ("He travelled through space, but without realizing it, he had also travelled into the future.", 0.26),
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
    for w in words:
        w["s"] = max(0.0, w["s"] - lead_s)
        w["e"] = max(w["s"] + 0.03, w["e"] - lead_s)
    return x_trim, words


async def main():
    chunks = [np.zeros(int(0.08 * SR), dtype=np.float32)]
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
        line_timings.append({"i": i, "s": round(line_start, 3), "e": round(cursor, 3), "text": text})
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
        print(f"  L{lt['i']:02d} [{lt['s']:6.2f}s - {lt['e']:6.2f}s] (f{int(round(lt['s']*30)):4d}-f{int(round(lt['e']*30)):4d}): {lt['text'][:58]}")


if __name__ == "__main__":
    asyncio.run(main())
