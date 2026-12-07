"""Synthesize emotional sci-fi piano/pad/clockwork score + frame-locked SFX + ducked voice mix
for 'The Man Who Returned Younger Than His Twin' (59.367 s, 48 kHz stereo, -14 LUFS)."""
import json
import os
import subprocess
import numpy as np

SR = 48000
FPS = 30
FRAMES = 1781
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


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_piano(freq: float, dur: float) -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    w = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t) + 0.12 * np.sin(6 * np.pi * freq * t)
    env = np.minimum(1.0, t / 0.01) * np.exp(-t / (dur * 0.55))
    return w * env * 0.65


def synth_pad(freq: float, dur: float) -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    w = np.sin(2 * np.pi * freq * t) + 0.32 * np.sin(2 * np.pi * freq * 1.004 * t) + 0.15 * np.sin(4 * np.pi * freq * t)
    fade = np.minimum(1.0, t / 0.25) * np.minimum(1.0, (dur - t) / 0.30)
    return w * np.maximum(0.0, fade) * 0.42


def synth_tick(hi=True) -> np.ndarray:
    n = int(round(0.035 * SR))
    t = np.arange(n) / SR
    f = 2400 if hi else 1600
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.007) * 0.55


def build_music() -> np.ndarray:
    mus = np.zeros((2, N), dtype=np.float64)
    # Emotional Interstellar-inspired C minor / Ab / Eb / Bb piano arpeggio + warm cosmic pads
    chords = [
        (48, [60, 67, 72, 75]),  # Cm
        (44, [56, 63, 68, 72]),  # Ab
        (51, [63, 70, 75, 79]),  # Eb
        (46, [58, 65, 70, 74]),  # Bb
    ]
    step = 0.28  # crisp arpeggio pulse
    total_steps = int(DUR / step)
    for i in range(total_steps):
        t = i * step
        c_idx = (i // 8) % len(chords)
        bass, notes = chords[c_idx]
        freeze_beat = 31.4 <= t < 33.2  # dramatic silence on "The astronaut freezes."

        if not freeze_beat:
            if i % 8 == 0:
                add_stereo(mus, synth_pad(midi_hz(bass), step * 8.2), t, gain=0.16, pan=0.0)
                add_stereo(mus, synth_pad(midi_hz(notes[1]), step * 8.0), t, gain=0.09, pan=-0.2)
                add_stereo(mus, synth_pad(midi_hz(notes[2]), step * 8.0), t, gain=0.08, pan=0.2)
            # Gentle ticking piano arpeggio
            n_midi = notes[i % 4]
            add_stereo(mus, synth_piano(midi_hz(n_midi), step * 2.4), t, gain=0.14, pan=((i % 4) - 1.5) * 0.14)

            # Time dilation dual-speed clock ticking during Shot 9 (36.6s - 50.9s)
            if 36.6 <= t < 50.9:
                add_stereo(mus, synth_tick(i % 2 == 0), t, gain=0.16, pan=0.35)  # fast Earth clock (right)
                if i % 4 == 0:
                    add_stereo(mus, synth_tick(False), t, gain=0.22, pan=-0.35)  # slow Rocket clock (left)

    return mus


def build_sfx() -> np.ndarray:
    rng = np.random.default_rng(303)
    sfx = np.zeros((2, N), dtype=np.float64)

    def whoosh(dur=0.45, f0=180, f1=1500):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        w = rng.standard_normal(n) * np.sin(np.pi * t / dur) ** 1.4
        s = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, n)) / SR) * np.sin(np.pi * t / dur)
        return (0.45 * w + 0.35 * s) * 0.65

    def rumble(dur=1.6):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        env = np.minimum(1.0, t / 0.18) * np.exp(-np.maximum(0.0, t - 0.5) / 0.7)
        low = np.sin(2 * np.pi * 58 * t) + 0.6 * np.sin(2 * np.pi * 87 * t)
        noise = rng.standard_normal(n) * 0.35
        return (0.65 * low + noise) * env * 0.6

    def chime(freq=1046.5, dur=0.55):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.0 * t)) * np.exp(-t / 0.18) * 0.45

    # Hook flash (f141)
    add_stereo(sfx, whoosh(0.32, 260, 1400), 139 / FPS, gain=0.42)
    add_stereo(sfx, chime(1318.5, 0.4), 141 / FPS, gain=0.28)

    # Rocket blastoff (f450)
    add_stereo(sfx, rumble(1.65), 448 / FPS, gain=0.68)
    add_stereo(sfx, whoosh(0.8, 120, 1800), 452 / FPS, gain=0.48)

    # Relativistic light-speed streak whooshes (Shot 4)
    add_stereo(sfx, whoosh(0.6, 300, 2200), 515 / FPS, gain=0.35, pan=-0.25)
    add_stereo(sfx, whoosh(0.55, 400, 2400), 555 / FPS, gain=0.32, pan=0.25)

    # Astronaut freezes bass hit (f950)
    add_stereo(sfx, rumble(0.55), 950 / FPS, gain=0.58)

    # Einstein time dilation reveal chime (f1105)
    add_stereo(sfx, chime(1568.0, 0.6), 1105 / FPS, gain=0.32)
    add_stereo(sfx, chime(1046.5, 0.7), 1530 / FPS, gain=0.30)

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
    mix = voice * 0.95 + music * duck * 0.44 + sfx * 0.35

    fade_n = int(0.18 * SR)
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
