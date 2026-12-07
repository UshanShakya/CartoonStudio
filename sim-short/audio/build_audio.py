"""Synthesize original quirky march/chiptune-brass score + frame-accurate SFX + ducked voice mix
for 'The Billionaire's Server' (66.200 s, 48 kHz stereo, -14 LUFS integrated)."""
import json
import os
import subprocess
import numpy as np

SR = 48000
FPS = 30
FRAMES = 1986
DUR = FRAMES / FPS  # 66.200 s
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
    # st_arr shape: (2, N)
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
    a = np.minimum(1.0, t / max(1e-4, a_s))
    d = np.exp(-np.maximum(0.0, t - a_s) / max(1e-4, d_s))
    return a * d


def midi_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_note(freq: float, dur: float, kind="pizz") -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    if kind == "pizz":
        w = np.sin(2 * np.pi * freq * t) + 0.45 * np.sin(4 * np.pi * freq * t) + 0.2 * np.sin(6 * np.pi * freq * t)
        return w * env_ad(n, 0.006, dur * 0.35)
    elif kind == "brass":
        w = (
            np.sin(2 * np.pi * freq * t)
            + 0.6 * np.sin(4 * np.pi * freq * t)
            + 0.35 * np.sin(6 * np.pi * freq * t)
            + 0.18 * np.sin(8 * np.pi * freq * t)
        )
        return w * env_ad(n, 0.02, dur * 0.7) * 0.65
    elif kind == "tuba":
        w = np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(4 * np.pi * freq * t)
        return w * env_ad(n, 0.015, dur * 0.45) * 0.85
    else:  # warm pad
        w = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 1.003 * t)
        fade = np.minimum(1.0, t / 0.12) * np.minimum(1.0, (dur - t) / 0.18)
        return w * np.maximum(0.0, fade) * 0.5


def synth_kick(dur=0.14) -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    f = 130 * np.exp(-t / 0.03) + 46
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-t / 0.055)


def synth_snare(dur=0.11, rng=None) -> np.ndarray:
    rng = rng or np.random.default_rng(7)
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    noise = rng.standard_normal(n) * np.exp(-t / 0.038)
    tone = np.sin(2 * np.pi * 195 * t) * np.exp(-t / 0.02)
    return 0.55 * noise + 0.35 * tone


def build_music() -> np.ndarray:
    rng = np.random.default_rng(42)
    mus = np.zeros((2, N), dtype=np.float64)
    bpm = 116.0
    beat = 60.0 / bpm  # ~0.517s

    # Quirky cartoon-march progression in C minor / Eb major (mischievous, bouncy, slightly satirical)
    bass_prog = [48, 48, 43, 43, 44, 44, 46, 43]  # C3, G2, Ab2, Bb2/G2
    mel_A = [72, None, 75, 74, 72, None, 67, 70, 72, 75, 79, None, 77, 75, 74, None]
    mel_B = [79, None, 77, 75, 74, None, 72, 70, 68, 72, 75, None, 74, None, 71, None]

    # Stop music briefly for dramatic snap/deadpan beat (31.4s - 38.7s)
    total_beats = int(DUR / beat)
    for b in range(total_beats):
        t = b * beat
        # Drop out on "Luckily / Unluckily" deadpan moment, keep only tiny pizz pulse
        deadpan = 31.8 <= t < 38.6
        golden_pad = 48.0 <= t < 58.6

        if not deadpan:
            # Oom-pah march bass + snare
            root = bass_prog[(b // 2) % len(bass_prog)]
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(root), beat * 0.85, "tuba"), t, gain=0.22, pan=-0.1)
                add_stereo(mus, synth_kick(), t, gain=0.20, pan=0.0)
            else:
                add_stereo(mus, synth_note(midi_hz(root + 12), beat * 0.45, "pizz"), t, gain=0.14, pan=0.15)
                add_stereo(mus, synth_snare(rng=rng), t, gain=0.10, pan=-0.12)

            # Playful melody on eighth/quarter grid
            mel = mel_A if (b // 16) % 2 == 0 else mel_B
            note = mel[b % len(mel)]
            if note is not None and not golden_pad:
                kind = "brass" if (t < 3.6 or t >= 58.6) else "pizz"
                add_stereo(mus, synth_note(midi_hz(note), beat * 0.72, kind), t, gain=0.16, pan=0.18)

            # Warm sci-fi pad during supercomputer reveal
            if golden_pad and b % 4 == 0:
                for chord_n in (60, 67, 72, 75):
                    add_stereo(mus, synth_note(midi_hz(chord_n), beat * 3.9, "pad"), t, gain=0.07, pan=0.0)
        else:
            # Minimal sneaky pizzicato tick on odd beats
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(60), 0.18, "pizz"), t, gain=0.08, pan=0.0)

    return mus


def build_sfx() -> np.ndarray:
    rng = np.random.default_rng(123)
    sfx = np.zeros((2, N), dtype=np.float64)

    def whoosh(dur=0.35, f0=220, f1=1400):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        w = rng.standard_normal(n) * np.sin(np.pi * t / dur) ** 1.5
        s = np.sin(2 * np.pi * np.cumsum(np.linspace(f0, f1, n)) / SR) * np.sin(np.pi * t / dur)
        return 0.45 * w + 0.35 * s

    def pop_glitch(dur=0.22):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        f = 900 * np.exp(-t / 0.05) + 180 * (np.sin(2 * np.pi * 40 * t) > 0)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.07)

    def coin_clink(pitch=1.0):
        n = int(round(0.28 * SR))
        t = np.arange(n) / SR
        w = np.sin(2 * np.pi * 2450 * pitch * t) + 0.6 * np.sin(2 * np.pi * 3820 * pitch * t)
        return w * np.exp(-t / 0.075) * 0.5

    def slam(dur=0.35):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        f = 160 * np.exp(-t / 0.04) + 38
        body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.12)
        cr = rng.standard_normal(n) * np.exp(-t / 0.04) * 0.4
        return body + cr

    def chime(freq=1320, dur=0.45):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * freq * t) + 0.4 * np.sin(2 * np.pi * freq * 2.01 * t)) * np.exp(-t / 0.14) * 0.5

    # Exact frame-locked SFX events!
    add_stereo(sfx, whoosh(0.30, 300, 1600), 106 / FPS, gain=0.38)
    add_stereo(sfx, chime(1568, 0.35), 108 / FPS, gain=0.28)

    # Bus vanishes (f210)
    add_stereo(sfx, pop_glitch(0.28), 210 / FPS, gain=0.55, pan=0.2)
    add_stereo(sfx, chime(980, 0.25), 212 / FPS, gain=0.22, pan=0.2)

    # Gold coins slam onto street (f290-308)
    for i in range(6):
        add_stereo(sfx, coin_clink(0.92 + i * 0.06), (290 + i * 3) / FPS, gain=0.34, pan=(i - 2.5) * 0.15)
    add_stereo(sfx, slam(0.22), 296 / FPS, gain=0.35)

    # Glitch cubes crackle (f405-430)
    for i in range(3):
        add_stereo(sfx, pop_glitch(0.11), (405 + i * 10) / FPS, gain=0.26, pan=-0.2 + i * 0.2)

    # Light beam slams speed barrier (f515)
    add_stereo(sfx, whoosh(0.45, 500, 2600), 498 / FPS, gain=0.32)
    add_stereo(sfx, slam(0.35), 515 / FPS, gain=0.52)
    add_stereo(sfx, chime(1760, 0.4), 515 / FPS, gain=0.30)

    # Quantum orb snaps solid (f630)
    add_stereo(sfx, chime(2093, 0.35), 630 / FPS, gain=0.42, pan=0.15)
    add_stereo(sfx, pop_glitch(0.14), 629 / FPS, gain=0.25)

    # Silicon Valley hologram & cash ding (f730)
    add_stereo(sfx, coin_clink(1.15), 750 / FPS, gain=0.30, pan=-0.2)
    add_stereo(sfx, chime(1174, 0.45), 720 / FPS, gain=0.24)

    # Rent house doubles (f900) + sky flickers (f945)
    add_stereo(sfx, whoosh(0.42, 140, 520), 895 / FPS, gain=0.40)
    add_stereo(sfx, slam(0.42), 902 / FPS, gain=0.58)
    add_stereo(sfx, pop_glitch(0.32), 945 / FPS, gain=0.50)

    # Deadpan "Unluckily" pluck (f1074)
    add_stereo(sfx, synth_note(midi_hz(48), 0.3, "pizz"), 1074 / FPS, gain=0.45)

    # Tabletop tiny people popping onto map (f1295-1325)
    for i in range(4):
        add_stereo(sfx, pop_glitch(0.12), (1295 + i * 7) / FPS, gain=0.32, pan=-0.3 + i * 0.2)

    # Tabletop gold coin shower (f1370-1395)
    for i in range(5):
        add_stereo(sfx, coin_clink(0.95 + i * 0.08), (1372 + i * 4) / FPS, gain=0.30, pan=0.3)

    # Deluxe golden yacht drops from sky (f1905-1922)
    add_stereo(sfx, whoosh(0.48, 1200, 180), 1905 / FPS, gain=0.44)
    add_stereo(sfx, slam(0.48), 1918 / FPS, gain=0.65)
    add_stereo(sfx, chime(1046.5, 0.55), 1920 / FPS, gain=0.35, pan=0.2)
    add_stereo(sfx, chime(1568.0, 0.55), 1922 / FPS, gain=0.32, pan=-0.2)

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
    # Duck music by -4.5 dB when voice speaks, bloom up in gaps
    db = -4.5 * env
    gain = 10.0 ** (db / 20.0)
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl_sr, gain)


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

    # Standard mix balance: voice = 1.0, music ducked under voice (+3 dB standard bed), SFX = -6 dB
    duck = duck_envelope(words)
    mix = voice * 0.95 + music * duck * 0.42 + sfx * 0.34

    # Soft fade-out last 0.15 s to prevent clicks
    fade_n = int(0.15 * SR)
    mix[:, -fade_n:] *= np.linspace(1.0, 0.0, fade_n)

    write_wav_stereo(MIX_RAW, mix)

    # Loudness normalize to -14 LUFS, true peak -1.0 dBTP via ffmpeg loudnorm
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
