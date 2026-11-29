#!/usr/bin/env python3
"""
Genera sonidos emocionales y narrativos (stereo 44.1 kHz, 16-bit WAV) dentro de
`detective/sonidos/fabricados/` para complementar la biblioteca mecánica existente.
"""

import math
import os
import wave
import numpy as np

SR = 44100
RAIZ = r'C:\graphify\_worktrees\cipher-visuales-20261014\detective\sonidos\fabricados'
DIR_SOUNDS = os.path.join(RAIZ, 'sounds')
DIR_CAMAS = os.path.join(RAIZ, 'camas')
os.makedirs(DIR_SOUNDS, exist_ok=True)
os.makedirs(DIR_CAMAS, exist_ok=True)


def guardar_wav(ruta: str, audio: np.ndarray, peak: float = 0.85) -> None:
    if audio.ndim == 1:
        audio = np.stack([audio, audio], axis=1)
    mx = float(np.max(np.abs(audio))) or 1.0
    norm = np.clip(audio / mx * peak, -0.99, 0.99)
    pcm = (norm * 32767.0).astype(np.int16)
    with wave.open(ruta, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())
    print(f'OK: {os.path.basename(ruta)} ({len(pcm)/SR:.2f}s)')


def env_adsr(n: int, a: float, d: float, s: float, r: float) -> np.ndarray:
    na = max(1, int(a * SR))
    nd = max(1, int(d * SR))
    nr = max(1, int(r * SR))
    ns = max(0, n - na - nd - nr)
    parts = [
        np.linspace(0.0, 1.0, na, endpoint=False),
        np.linspace(1.0, s, nd, endpoint=False),
        np.full(ns, s),
        np.linspace(s, 0.0, nr),
    ]
    e = np.concatenate(parts)
    if len(e) < n:
        e = np.pad(e, (0, n - len(e)))
    return e[:n]


def gen_positivo_acorde() -> None:
    """Acorde cálido luminoso (Cmaj9) para momentos buenos / alivio / positivo."""
    dur = 1.6
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freqs = [261.63, 329.63, 392.00, 493.88, 587.33]
    L = np.zeros_like(t)
    R = np.zeros_like(t)
    for idx, f in enumerate(freqs):
        wave_l = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * f * 2 * t)
        wave_r = np.sin(2 * np.pi * (f * 1.003) * t) + 0.25 * np.sin(2 * np.pi * (f * 2.002) * t)
        delay = int(idx * 0.045 * SR)
        if delay < len(t):
            L[delay:] += wave_l[: len(t) - delay] * (0.7 ** idx)
            R[delay:] += wave_r[: len(t) - delay] * (0.7 ** idx)
    e = env_adsr(len(t), 0.12, 0.35, 0.55, 0.8)
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-positivo-acorde.wav'), np.stack([L * e, R * e], axis=1))


def gen_acierto_brillo() -> None:
    """Campana ascendente cristalina (dos notas) para acierto / logro / dato positivo."""
    dur = 1.0
    n = int(SR * dur)
    out = np.zeros((n, 2))
    notas = [(0.0, 659.25, 0.45), (0.14, 987.77, 0.75)]
    for t0, f, d in notas:
        i0 = int(t0 * SR)
        m = min(n - i0, int(d * SR))
        tt = np.linspace(0, m / SR, m, endpoint=False)
        sig = (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * f * 2 * tt) + 0.12 * np.sin(2 * np.pi * f * 3 * tt)) * np.exp(-tt * 5.2)
        out[i0 : i0 + m, 0] += sig
        out[i0 : i0 + m, 1] += sig * 0.95
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-acierto-brillo.wav'), out)


def gen_retro_alegre() -> None:
    """Arpegio corto estilo 8-bit / arcade alegre (inspirado en muscia.mp4)."""
    notas = [523.25, 659.25, 783.99, 1046.50, 783.99, 1046.50]
    paso = 0.085
    dur = len(notas) * paso + 0.25
    n = int(SR * dur)
    out = np.zeros(n)
    for k, f in enumerate(notas):
        i0 = int(k * paso * SR)
        m = min(n - i0, int((paso * 1.15) * SR))
        tt = np.linspace(0, m / SR, m, endpoint=False)
        # Onda cuadrada suave (armónicos impares 1, 3, 5)
        sq = np.sin(2 * np.pi * f * tt) + (1 / 3) * np.sin(6 * np.pi * f * tt) + (1 / 5) * np.sin(10 * np.pi * f * tt)
        e = env_adsr(m, 0.005, 0.03, 0.65, 0.04)
        out[i0 : i0 + m] += sq * e
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-retro-alegre.wav'), out, peak=0.72)


def gen_giro_oscuro() -> None:
    """Sub-bass cinematográfico oscuro (braam) para giro negativo / alerta / revelación."""
    dur = 2.1
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Bajada sutil de 72 Hz -> 42 Hz + armónico metálico oscuro
    freq = 72.0 - 28.0 * (t / dur) ** 0.7
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) + 0.5 * np.sin(phase * 2.0) + 0.22 * np.sin(phase * 3.01)
    # Saturación suave para cuerpo cinematográfico
    body = np.tanh(sub * 1.7)
    e = env_adsr(len(t), 0.03, 0.4, 0.65, 1.1)
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-giro-oscuro.wav'), body * e, peak=0.88)


def gen_incomodo_tension() -> None:
    """Swell disonante (tritono sutil) que genera incomodidad / inquietud."""
    dur = 1.9
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Tritono suave (220 Hz + 311.13 Hz) con vibrato lento
    vib = 1.0 + 0.008 * np.sin(2 * np.pi * 4.5 * t)
    s1 = np.sin(2 * np.pi * 220.0 * vib * t)
    s2 = np.sin(2 * np.pi * 311.13 * vib * t) * 0.75
    s3 = np.sin(2 * np.pi * 110.0 * t) * 0.6
    e = env_adsr(len(t), 0.45, 0.3, 0.7, 0.75)
    L = (s1 * 0.9 + s2 * 0.6 + s3) * e
    R = (s1 * 0.6 + s2 * 0.9 + s3) * e
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-incomodo-tension.wav'), np.stack([L, R], axis=1), peak=0.78)


def gen_negativo_caida() -> None:
    """Caída tonal corta para error / pérdida / dato negativo."""
    dur = 0.75
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    freq = 340.0 * np.exp(-1.2 * t)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sig = (np.sin(phase) + 0.35 * np.sin(2 * phase)) * env_adsr(len(t), 0.015, 0.15, 0.5, 0.35)
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-negativo-caida.wav'), sig, peak=0.78)


def gen_latido() -> None:
    """Doble latido grave tenso (lub-dub) para suspense."""
    dur = 1.1
    n = int(SR * dur)
    out = np.zeros(n)
    for t0, amp, f0 in [(0.02, 1.0, 62.0), (0.28, 0.72, 54.0)]:
        i0 = int(t0 * SR)
        m = min(n - i0, int(0.32 * SR))
        tt = np.linspace(0, m / SR, m, endpoint=False)
        freq = f0 * np.exp(-2.8 * tt) + 28.0
        ph = 2 * np.pi * np.cumsum(freq) / SR
        out[i0 : i0 + m] += amp * np.sin(ph) * np.exp(-tt * 11.0)
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-latido.wav'), out, peak=0.88)


def gen_tictac() -> None:
    """Pulso de reloj tenso (4 ticks nítidos) para presión / cuenta atrás."""
    dur = 1.6
    n = int(SR * dur)
    out = np.zeros(n)
    for k in range(4):
        i0 = int((0.05 + k * 0.36) * SR)
        m = min(n - i0, int(0.06 * SR))
        tt = np.linspace(0, m / SR, m, endpoint=False)
        f = 1650.0 if k % 2 == 0 else 1280.0
        click = np.sin(2 * np.pi * f * tt) * np.exp(-tt * 75.0)
        out[i0 : i0 + m] += click
    guardar_wav(os.path.join(DIR_SOUNDS, 'emo-tictac.wav'), out, peak=0.75)


def gen_cama_nostalgia() -> None:
    """Cama ambiental cálida y nostálgica (loop de 12 s) inspirada en el arranque de muscia.mp4."""
    dur = 12.0
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Pad cálido en Fmaj7 -> Cmaj7 con modulación muy lenta y suave
    L = np.zeros_like(t)
    R = np.zeros_like(t)
    acordes = [
        (0.0, 6.0, [174.61, 220.00, 261.63, 329.63]),
        (6.0, 12.0, [130.81, 196.00, 246.94, 329.63]),
    ]
    for a0, a1, freqs in acordes:
        mask = (t >= a0) & (t < a1)
        tt = t[mask] - a0
        m = len(tt)
        e = env_adsr(m, 1.2, 0.5, 0.85, 1.4)
        l_seg = np.zeros(m)
        r_seg = np.zeros(m)
        for f in freqs:
            lfo = 1.0 + 0.002 * np.sin(2 * np.pi * 0.35 * tt)
            l_seg += np.sin(2 * np.pi * f * lfo * tt) * 0.25 + np.sin(2 * np.pi * (f * 0.5) * tt) * 0.15
            r_seg += np.sin(2 * np.pi * (f * 1.002) * lfo * tt) * 0.25 + np.sin(2 * np.pi * (f * 0.5) * tt) * 0.15
        L[mask] += l_seg * e
        R[mask] += r_seg * e
    guardar_wav(os.path.join(DIR_CAMAS, 'cama-nostalgia.wav'), np.stack([L, R], axis=1), peak=0.45)


if __name__ == '__main__':
    gen_positivo_acorde()
    gen_acierto_brillo()
    gen_retro_alegre()
    gen_giro_oscuro()
    gen_incomodo_tension()
    gen_negativo_caida()
    gen_latido()
    gen_tictac()
    gen_cama_nostalgia()
    print('Todos los sonidos emocionales generados.')
