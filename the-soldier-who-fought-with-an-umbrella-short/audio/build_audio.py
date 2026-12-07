"""Synthesize jaunty British WWII fife/brass march + comedic SFX + ducked voice mix
for 'The Soldier Who Fought WWII With an Umbrella' (62.633 s, 48 kHz stereo, -14 LUFS)."""
import json
import os
import subprocess
import numpy as np

SR = 48000
FPS = 30
FRAMES = 1879
DUR = FRAMES / FPS
N = int(round(DUR * SR))

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
VOICE_WAV = os.path.join(ROOT, "voice", "voice.wav")
WORDS_JSON = os.path.join(ROOT, "voice", "words.json")
MIX_RAW = os.path.join(HERE, "mix_raw.wav")
MIX_WAV = os.path.join(HERE, "mix.wav")


def read_wav_mono(path: str) -> np.ndarray:
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", str(SR), "-"]
    )
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def write_wav_stereo(path: str, st_arr: np.ndarray):
    inter = np.empty(st_arr.shape[1] * 2, dtype=np.float32)
    inter[0::2] = np.clip(st_arr[0], -0.98, 0.98)
    inter[1::2] = np.clip(st_arr[1], -0.98, 0.98)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-c:a", "pcm_s24le", path],
        input=inter.tobytes(),
        check=True,
    )


def add_stereo(buf: np.ndarray, sig: np.ndarray, t_sec: float, gain=1.0, pan=0.0):
    i0 = int(round(t_sec * SR))
    if i0 >= buf.shape[1] or i0 + len(sig) <= 0:
        return
    s0 = max(0, -i0)
    d0 = max(0, i0)
    ln = min(len(sig) - s0, buf.shape[1] - d0)
    if ln <= 0:
        return
    gl = gain * np.cos((pan + 1) * np.pi / 4)
    gr = gain * np.sin((pan + 1) * np.pi / 4)
    chunk = sig[s0 : s0 + ln]
    buf[0, d0 : d0 + ln] += chunk * gl
    buf[1, d0 : d0 + ln] += chunk * gr


def env_ad(n: int, a_s: float, d_s: float) -> np.ndarray:
    t = np.arange(n) / SR
    return np.minimum(1.0, t / max(1e-4, a_s)) * np.exp(-np.maximum(0.0, t - a_s) / max(1e-4, d_s))


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_note(freq: float, dur: float, kind="fife") -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    if kind == "fife":
        w = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(6 * np.pi * freq * t)
        return w * env_ad(n, 0.015, dur * 0.55) * 0.55
    elif kind == "brass":
        w = np.sin(2 * np.pi * freq * t) + 0.55 * np.sin(4 * np.pi * freq * t) + 0.3 * np.sin(6 * np.pi * freq * t)
        return w * env_ad(n, 0.02, dur * 0.65) * 0.65
    else:
        w = np.sin(2 * np.pi * freq * t) + 0.45 * np.sin(4 * np.pi * freq * t)
        return w * env_ad(n, 0.012, dur * 0.4) * 0.85


def build_music() -> np.ndarray:
    rng = np.random.default_rng(1944)
    mus = np.zeros((2, N), dtype=np.float64)
    bpm = 122.0
    beat = 60.0 / bpm

    # Jaunty British paratrooper march in Bb major / G minor
    bass_prog = [46, 46, 53, 53, 51, 51, 53, 46]
    mel_A = [70, None, 74, 77, 79, None, 77, 74, 75, 74, 72, None, 74, 72, 70, None]
    mel_B = [77, None, 79, 77, 74, None, 70, 72, 74, 75, 77, None, 75, 74, 70, None]

    total_beats = int(DUR / beat)
    for b in range(total_beats):
        t = b * beat
        deadpan = 41.8 <= t < 46.9  # Luckily / Unluckily hospital beat

        if not deadpan:
            root = bass_prog[(b // 2) % len(bass_prog)]
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(root), beat * 0.85, "tuba"), t, gain=0.22, pan=-0.1)
            else:
                sn = rng.standard_normal(int(0.09 * SR)) * np.exp(-np.arange(int(0.09 * SR)) / (0.028 * SR))
                add_stereo(mus, sn, t, gain=0.11, pan=-0.15)
            mel = mel_A if (b // 16) % 2 == 0 else mel_B
            note = mel[b % len(mel)]
            if note is not None:
                kind = "brass" if (t < 6.2 or t >= 53.4) else "fife"
                add_stereo(mus, synth_note(midi_hz(note), beat * 0.7, kind), t, gain=0.15, pan=0.16)
        else:
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(46), 0.16, "tuba"), t, gain=0.08)

    return mus


def build_sfx() -> np.ndarray:
    rng = np.random.default_rng(44)
    sfx = np.zeros((2, N), dtype=np.float64)

    def pop_umb():
        n = int(round(0.22 * SR))
        t = np.arange(n) / SR
        f = 220 + 680 * np.exp(-t / 0.03)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.06) * 0.65

    def boom(dur=0.45):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        f = 155 * np.exp(-t / 0.04) + 40
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.14) + rng.standard_normal(n) * np.exp(-t / 0.07) * 0.45)

    def bike_bell():
        n = int(round(0.32 * SR))
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 2400 * t) + 0.5 * np.sin(2 * np.pi * 3650 * t)) * np.exp(-t / 0.09) * 0.45

    # Hook flash (f188)
    add_stereo(sfx, pop_umb(), 186 / FPS, gain=0.42)
    # Umbrella pops open in Shot 3 (f498)
    add_stereo(sfx, pop_umb(), 498 / FPS, gain=0.62)
    # Umbrella pokes armored car slit! (f855)
    add_stereo(sfx, pop_umb(), 853 / FPS, gain=0.55)
    add_stereo(sfx, boom(0.38), 855 / FPS, gain=0.65)
    # Mortar blast behind chaplain (f1020)
    add_stereo(sfx, boom(0.55), 1020 / FPS, gain=0.50, pan=-0.25)
    # Hospital window swings open! (f1348)
    add_stereo(sfx, pop_umb(), 1348 / FPS, gain=0.55)
    # Dutch Resistance bicycle bell! (f1660, f1672)
    add_stereo(sfx, bike_bell(), 1660 / FPS, gain=0.52, pan=0.15)
    add_stereo(sfx, bike_bell(), 1672 / FPS, gain=0.45, pan=0.15)

    return sfx


def duck_envelope(words: list) -> np.ndarray:
    ctrl_sr = 200
    nc = int(DUR * ctrl_sr) + 2
    active = np.zeros(nc)
    for w in words:
        s = max(0, int((float(w["s"]) - 0.06) * ctrl_sr))
        e = min(nc, int((float(w["e"]) + 0.10) * ctrl_sr))
        active[s:e] = 1.0
    env = np.zeros(nc)
    v = 0.0
    for i in range(nc):
        tgt = active[i]
        v += (tgt - v) * (0.18 if tgt > v else 0.03)
        env[i] = v
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl_sr, 10.0 ** (-4.2 * env / 20.0))


def main():
    voice_m = read_wav_mono(VOICE_WAV)
    voice = np.zeros((2, N), dtype=np.float64)
    ln = min(N, len(voice_m))
    voice[0, :ln] = voice_m[:ln]
    voice[1, :ln] = voice_m[:ln]

    with open(WORDS_JSON, "r", encoding="utf-8") as f:
        words = json.load(f)

    music = build_music()
    sfx = build_sfx()
    duck = duck_envelope(words)
    mix = voice * 0.95 + music * duck * 0.42 + sfx * 0.35

    fade_n = int(0.16 * SR)
    mix[:, -fade_n:] *= np.linspace(1.0, 0.0, fade_n)
    write_wav_stereo(MIX_RAW, mix)

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", MIX_RAW,
            "-af", "loudnorm=I=-14:TP=-1.0:LRA=4",
            "-ar", str(SR), "-ac", "2", "-c:a", "pcm_s24le",
            MIX_WAV,
        ],
        check=True,
    )
    print(f"Wrote final audio mix: {MIX_WAV} ({DUR:.3f}s, 48kHz stereo, -14 LUFS)")


if __name__ == "__main__":
    main()
