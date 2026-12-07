import asyncio
import json
import os
import subprocess
import numpy as np
import edge_tts

SCRIPT_LINES = [
    ("A British paratrooper marched into one of World War Two's fiercest battles holding a black umbrella—and used it to stop an armored car.", 0.22),
    ("It's September 1944, and Major Digby Tatham-Warter is dropping into the Dutch town of Arnhem.", 0.14),
    ("There's just one tiny problem: Digby is terrible at remembering secret battlefield passwords.", 0.14),
    ("His solution? Carry a gentleman's umbrella into combat, because only an Englishman would be crazy enough to bring one to a war.", 0.14),
    ("Right away, a German armored car rumbles down the street straight toward his unit.", 0.14),
    ("Digby doesn't run—he charges up and pokes his umbrella right through the driver's tiny viewing slit, stopping the vehicle cold.", 0.16),
    ("Minutes later, he spots a chaplain pinned down by mortar fire, strolls over with his umbrella wide open, and says, Don't worry about the bullets—I've got an umbrella.", 0.18),
    ("Then his luck runs out, and he's wounded and captured.", 0.22),
    ("Luckily, the Germans put him in a hospital on the ground floor.", 0.18),
    ("Unluckily for them, they didn't lock the window.", 0.26),
    ("You see, under extreme chaos, calm confidence acts like a superpower—it's like walking past security with a clipboard and a smile.", 0.14),
    ("Digby climbed out, teamed up with the Dutch Resistance, and biked right past enemy patrols to lead over a hundred and thirty soldiers to safety.", 0.18),
    ("He lost the umbrella—but he definitely won the story.", 0.25),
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
