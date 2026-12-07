"""Synthesize steampunk march/clockwork score + frame-locked SFX + ducked voice mix
for 'What If Electricity Was Never Invented?' (64.133 s, 48 kHz stereo, -14 LUFS)."""
import json
import os
import subprocess
import numpy as np

SR = 48000
FPS = 30
FRAMES = 1924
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


def synth_note(freq: float, dur: float, kind="pizz") -> np.ndarray:
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    if kind == "pizz":
        w = np.sin(2 * np.pi * freq * t) + 0.4 * np.sin(4 * np.pi * freq * t)
        return w * env_ad(n, 0.005, dur * 0.32)
    elif kind == "brass":
        w = np.sin(2 * np.pi * freq * t) + 0.6 * np.sin(4 * np.pi * freq * t) + 0.3 * np.sin(6 * np.pi * freq * t)
        return w * env_ad(n, 0.02, dur * 0.68) * 0.65
    else:
        w = np.sin(2 * np.pi * freq * t) + 0.5 * np.sin(4 * np.pi * freq * t)
        return w * env_ad(n, 0.015, dur * 0.45) * 0.85


def synth_tick(hi=True) -> np.ndarray:
    n = int(round(0.03 * SR))
    t = np.arange(n) / SR
    f = 2200 if hi else 1550
    return np.sin(2 * np.pi * f * t) * np.exp(-t / 0.006) * 0.5


def build_music() -> np.ndarray:
    rng = np.random.default_rng(77)
    mus = np.zeros((2, N), dtype=np.float64)
    bpm = 120.0
    beat = 60.0 / bpm  # 0.50 s

    # Jaunty Victorian steampunk march in D minor / F major
    bass_prog = [50, 50, 45, 45, 46, 46, 48, 45]  # D3, A2, Bb2, C3/A2
    mel_A = [74, None, 77, 76, 74, None, 69, 72, 74, 77, 81, None, 79, 77, 76, None]
    mel_B = [81, None, 79, 77, 76, None, 74, 72, 70, 74, 77, None, 76, None, 73, None]

    total_beats = int(DUR / beat)
    for b in range(total_beats):
        t = b * beat
        deadpan = 35.5 <= t < 42.3
        clockwork = 42.3 <= t < 53.2

        if not deadpan:
            root = bass_prog[(b // 2) % len(bass_prog)]
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(root), beat * 0.85, "tuba"), t, gain=0.22, pan=-0.1)
            else:
                add_stereo(mus, synth_note(midi_hz(root + 12), beat * 0.42, "pizz"), t, gain=0.14, pan=0.15)
                sn = rng.standard_normal(int(0.09 * SR)) * np.exp(-np.arange(int(0.09 * SR)) / (0.03 * SR))
                add_stereo(mus, sn, t, gain=0.07, pan=-0.1)

            mel = mel_A if (b // 16) % 2 == 0 else mel_B
            note = mel[b % len(mel)]
            if note is not None:
                kind = "brass" if (t < 4.3 or t >= 58.5) else "pizz"
                add_stereo(mus, synth_note(midi_hz(note), beat * 0.7, kind), t, gain=0.16, pan=0.15)

            if clockwork:
                add_stereo(mus, synth_tick(b % 2 == 0), t, gain=0.18, pan=0.25 if b % 2 == 0 else -0.25)
                add_stereo(mus, synth_tick(b % 2 == 1), t + beat * 0.5, gain=0.12, pan=-0.2 if b % 2 == 0 else 0.2)
        else:
            if b % 2 == 0:
                add_stereo(mus, synth_note(midi_hz(50), 0.16, "pizz"), t, gain=0.08)

    return mus


def build_sfx() -> np.ndarray:
    rng = np.random.default_rng(99)
    sfx = np.zeros((2, N), dtype=np.float64)

    def knock():
        n = int(round(0.09 * SR))
        t = np.arange(n) / SR
        return (np.sin(2 * np.pi * 620 * t) + 0.5 * np.sin(2 * np.pi * 1180 * t)) * np.exp(-t / 0.018) * 0.6

    def steam_hiss(dur=0.65):
        n = int(round(dur * SR))
        t = np.arange(n) / SR
        return rng.standard_normal(n) * np.sin(np.pi * t / dur) * np.exp(-t / (dur * 0.65)) * 0.38

    def pop_tube():
        n = int(round(0.24 * SR))
        t = np.arange(n) / SR
        f = 180 + 720 * np.exp(-t / 0.035)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.065) * 0.7

    def boom():
        n = int(round(0.45 * SR))
        t = np.arange(n) / SR
        f = 150 * np.exp(-t / 0.045) + 38
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.14) + rng.standard_normal(n) * np.exp(-t / 0.08) * 0.45

    # Knocker-upper tapping window (f75, 83, 91)
    for kf in (75, 83, 91):
        add_stereo(sfx, knock(), kf / FPS, gain=0.55, pan=-0.15)

    # Hook flash whoosh (f130)
    add_stereo(sfx, steam_hiss(0.32), 129 / FPS, gain=0.4)

    # Pneumatic tube POP! (f388)
    add_stereo(sfx, steam_hiss(0.35), 382 / FPS, gain=0.32)
    add_stereo(sfx, pop_tube(), 389 / FPS, gain=0.62, pan=0.15)

    # 300-lb Ice Block thud (f530)
    add_stereo(sfx, boom(), 530 / FPS, gain=0.45)

    # Boiler steam hisses (f640, 720)
    add_stereo(sfx, steam_hiss(0.8), 640 / FPS, gain=0.35, pan=0.25)
    add_stereo(sfx, steam_hiss(0.75), 720 / FPS, gain=0.30, pan=-0.2)

    # Semaphore wooden clacks (f820-930)
    for sf in range(820, 940, 22):
        add_stereo(sfx, knock(), sf / FPS, gain=0.30, pan=0.2 if sf % 44 == 0 else -0.2)

    # Steam pipe BURST + hiss (f1005)
    add_stereo(sfx, boom(), 1005 / FPS, gain=0.72)
    add_stereo(sfx, steam_hiss(1.1), 1006 / FPS, gain=0.50)

    # Foot pedal shock pluck (f1215)
    add_stereo(sfx, synth_note(midi_hz(45), 0.35, "pizz"), 1215 / FPS, gain=0.48)

    # Coal shovel scrape/clink (f1855)
    add_stereo(sfx, knock(), 1855 / FPS, gain=0.42)
    add_stereo(sfx, steam_hiss(0.35), 1860 / FPS, gain=0.25)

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
    return np.interp(np.arange(N) / SR, np.arange(nc) / ctrl_sr, 10.0 ** (-4.5 * env / 20.0))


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

    fade_n = int(0.15 * SR)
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
