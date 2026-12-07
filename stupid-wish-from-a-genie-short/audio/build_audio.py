"""Synthesize whimsical comedy-adventure marimba/flute + space pad + comedic SFX + ducked voice mix
for 'Stupid Wish From a Genie' (45.733 s, 48 kHz stereo, -14 LUFS)."""
import json
import os
import subprocess
import numpy as np

SR = 48000
FPS = 30
FRAMES = 1372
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


def synth_note(freq: float, dur: float, kind="marimba") -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    if kind == "marimba":
        w = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t) * np.exp(-t / 0.04)
        return w * env_ad(n, 0.006, dur * 0.45) * 0.65
    elif kind == "pad":
        w = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * freq * 1.5 * t)
        return w * env_ad(n, 0.12, dur * 0.85) * 0.35
    else:  # bass pizz
        w = np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(4 * np.pi * freq * t)
        return w * env_ad(n, 0.008, dur * 0.35) * 0.78


def build_music() -> np.ndarray:
    rng = np.random.default_rng(777)
    mus = np.zeros((2, N), dtype=np.float64)
    bpm = 116.0
    beat = 60.0 / bpm

    # Quirky comedic pizzicato/marimba groove in C major / A minor
    bass_prog = [48, 48, 45, 45, 41, 41, 43, 43]
    mel_A = [72, None, 76, 79, 81, None, 79, 76, 77, 76, 74, None, 72, 74, 76, None]
    mel_B = [79, None, 81, 79, 76, None, 72, 74, 76, 77, 79, None, 76, 74, 72, None]

    total_beats = int(DUR / beat)
    for b in range(total_beats):
        t = b * beat
        # Awkward silence beat in space!
        if 40.9 <= t < 41.7:
            continue

        in_space = t >= 35.8
        if not in_space:
            root = bass_prog[(b // 2) % len(bass_prog)]
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(root), beat * 0.7, "bass"), t, gain=0.22, pan=-0.1)
            else:
                sh = rng.standard_normal(int(0.06 * SR)) * np.exp(-np.arange(int(0.06 * SR)) / (0.018 * SR))
                add_stereo(mus, sh, t, gain=0.07, pan=-0.15)
            mel = mel_A if (b // 16) % 2 == 0 else mel_B
            note = mel[b % len(mel)]
            if note is not None:
                add_stereo(mus, synth_note(midi_hz(note), beat * 0.65, "marimba"), t, gain=0.18, pan=0.15)
        else:
            # Floaty deep-space pad
            if b % 4 == 0:
                add_stereo(mus, synth_note(midi_hz(60), beat * 3.8, "pad"), t, gain=0.16, pan=-0.2)
                add_stereo(mus, synth_note(midi_hz(67), beat * 3.8, "pad"), t, gain=0.14, pan=0.2)

    return mus


def build_sfx() -> np.ndarray:
    rng = np.random.default_rng(99)
    sfx = np.zeros((2, N), dtype=np.float64)

    def genie_chime(dur=0.55):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        sig = np.zeros(n)
        for idx, freq in enumerate([523.25, 659.25, 783.99, 1046.5]):
            d = int(idx * 0.055 * SR)
            if d < n:
                tt = np.arange(n - d) / SR
                sig[d:] += np.sin(2 * np.pi * freq * tt) * np.exp(-tt / 0.16) * 0.35
        return sig + rng.standard_normal(n) * np.exp(-t / 0.08) * 0.12

    def snap():
        n = int(round(0.12 * SR))
        t = np.arange(n) / SR
        f = 1800 * np.exp(-t / 0.012) + 420
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.022) + rng.standard_normal(n) * np.exp(-t / 0.01) * 0.35) * 0.85

    def whoosh(dur=0.45):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        env = np.sin(np.pi * t / dur) ** 1.5
        return rng.standard_normal(n) * env * 0.35

    def poof(dur=0.32):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        f = 340 * np.exp(-t / 0.05) + 90
        return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09) + rng.standard_normal(n) * np.exp(-t / 0.06) * 0.45) * 0.65

    def knock():
        n = int(round(0.10 * SR))
        t = np.arange(n) / SR
        return np.sin(2 * np.pi * 320 * t) * np.exp(-t / 0.022) * 0.75

    def slide(dur=0.42):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 240 * t) * 0.18 + rng.standard_normal(n) * 0.12) * np.sin(np.pi * t / dur)

    # Genie appears from teapot! (f72)
    add_stereo(sfx, genie_chime(0.65), 72 / FPS, gain=0.65)
    # Genie snaps fingers -> floating! (f452)
    add_stereo(sfx, snap(), 452 / FPS, gain=0.85)
    add_stereo(sfx, genie_chime(0.45), 455 / FPS, gain=0.45)
    # Superhero pose whoosh (f612)
    add_stereo(sfx, whoosh(0.45), 612 / FPS, gain=0.55)
    # Genie disappears! (f852)
    add_stereo(sfx, poof(0.35), 852 / FPS, gain=0.65)
    # Airplane window knocks! (f956, f963, f970)
    add_stereo(sfx, knock(), 956 / FPS, gain=0.65, pan=0.15)
    add_stereo(sfx, knock(), 963 / FPS, gain=0.60, pan=0.15)
    add_stereo(sfx, knock(), 970 / FPS, gain=0.65, pan=0.15)
    # Passenger closes window shade (f1022)
    add_stereo(sfx, slide(0.45), 1022 / FPS, gain=0.50, pan=0.2)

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
