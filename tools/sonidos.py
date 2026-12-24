"""Fabrica los sonidos de cada tema en src/assets/sounds/<tema>/<efecto>.mp3.

Todo se sintetiza aquí (golpes, cuerdas, campanas, público, pólvora): no hay grabaciones de terceros.
Uso: python tools/sonidos.py [tema]     Requiere numpy, scipy y ffmpeg.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 44100
OUT = Path(__file__).resolve().parent.parent / 'src' / 'assets' / 'sounds'
rng = np.random.default_rng(7)

# Nivel de cada efecto (RMS de sus 50 ms más fuertes, en dB): lo repetido suena bajo, lo importante alto.
LEVEL = dict(count=-19, start=-16, spin=-23, reveal=-18, tick=-28, tickUrgent=-22, timeUp=-14, hit=-17, streak=-16,
             bombAppear=-18, bombHit=-15, bombPass=-13, stolen=-18, win=-15, tie=-17, lead=-16, lost=-18,
             beatA=-22, beatB=-29, bass=-24)
LEVEL['pass'] = -19


# ---------- Herramientas ----------
def t(dur):
    return np.arange(int(SR * dur)) / SR


def mix(*parts):
    """Suma partes (señal, inicio en s, volumen)."""
    parts = [(p, 0, 1) if isinstance(p, np.ndarray) else (*p, 1)[:3] for p in parts]
    out = np.zeros(max(int(at * SR) + len(s) for s, at, _ in parts))
    for s, at, vol in parts:
        i = int(at * SR)
        out[i:i + len(s)] += s * vol
    return out


def band(x, lo=None, hi=None, order=2):
    if lo and hi:
        return sosfilt(butter(order, [lo, hi], 'band', fs=SR, output='sos'), x)
    return sosfilt(butter(order, lo or hi, 'high' if lo else 'low', fs=SR, output='sos'), x)


def noise(dur, decay, lo=None, hi=None, attack=.001):
    n = rng.standard_normal(int(SR * dur))
    env = np.minimum(t(dur) / attack, 1) * np.exp(-t(dur) / decay)
    return (band(n, lo, hi) if lo or hi else n) * env


def modal(partials, dur=.5, click=.3):
    """Cuerpo que resuena al golpearlo: lista de (frecuencia, volumen, decaimiento)."""
    x = t(dur)
    s = sum(a * np.sin(2 * np.pi * f * x + rng.uniform(0, .6)) * np.exp(-x / d) for f, a, d in partials)
    s[:int(.004 * SR)] += click * rng.standard_normal(int(.004 * SR)) * np.linspace(1, 0, int(.004 * SR))
    return s * np.minimum(x / .0006, 1)


def sweep(f0, f1, dur, curve=1.0):
    x = t(dur) / dur
    f = f0 * (f1 / f0) ** (x ** curve)
    return np.sin(2 * np.pi * np.cumsum(f) / SR)


def env(dur, attack=.01, release=.05):
    x = t(dur)
    return np.minimum(x / attack, 1) * np.clip((dur - x) / release, 0, 1)


def room(s, size=.35, wet=.25, tail=None):
    """Reverberación: el espacio donde suena."""
    n = tail or size * 1.6
    ir = band(rng.standard_normal(int(SR * n)) * np.exp(-t(n) / (size / 3)), 200, 6000)
    w = fftconvolve(s, ir / np.sqrt(np.sum(ir ** 2)))
    return np.pad(s, (0, len(w) - len(s))) + wet * w


def midi(n):
    return 440 * 2 ** ((n - 69) / 12)


def spin_times():
    """Los topes de la ruleta, que se van espaciando igual que el carrete (2,4 s)."""
    at, out = 0, []
    for i in range(22):
        if at >= 2.3:
            break
        out.append(at)
        at += .035 * 1.17 ** i
    return out


def spin(make):
    return mix(*[(make(i), at, .6 + .4 * at / 2.3) for i, at in enumerate(spin_times())])


# ---------- Instrumentos ----------
def bottle(n, dur=.7):
    """Botella de vidrio tocada con una cuchara."""
    f = midi(n)
    return modal([(f, 1, dur / 4), (f * 2.76, .35, dur / 9), (f * 5.4, .14, dur / 16)], dur, .12)


def magnet(heavy=1.0):
    """Imán que pega en la puerta de lata."""
    j = rng.uniform(.95, 1.05)
    return modal([(210 * j, .9 * heavy, .035), (365 * j, .5 * heavy, .03), (1850 * j, .5, .012), (3300 * j, .35, .008), (5200 * j, .2, .005)], .25, .7)


def thunk():
    """Puerta de nevera que cierra con su goma."""
    return mix((band(noise(.12, .05, 300, 2500, .03), hi=2500), 0, .25), (modal([(62, 1, .09), (118, .8, .07), (205, .4, .05)], .5, .5), .06), (noise(.2, .04, 900, 4000), .07, .12))


def glass_break():
    shards = [(modal([(rng.uniform(2200, 9000), 1, rng.uniform(.01, .07))], .3, .2), rng.exponential(.12), rng.uniform(.1, .5)) for _ in range(46)]
    return room(mix((noise(.3, .05, 1800), 0, .9), *shards), .3, .2)


def tile(hard=1.0):
    """Piedra de dominó contra la mesa de madera."""
    j = rng.uniform(.94, 1.06)
    return modal([(2350 * j, .7, .012), (3900 * j, .5, .009), (6100 * j, .3, .005), (185 * j, .9 * hard, .05), (290 * j, .6 * hard, .04), (460 * j, .3 * hard, .03)], .35, .8)


def slam():
    """La piedra que se estrella, con los vasos temblando."""
    glasses = [(bottle(rng.integers(96, 103), .3), .05 + k * .035, .05) for k in range(4)]
    return room(mix((tile(2), 0), (modal([(78, 1.4, .1), (142, .9, .08)], .5, .3), 0), *glasses), .25, .2)


def knock():
    """Nudillos en la mesa: así se pasa en dominó."""
    return modal([(165, 1, .05), (270, .6, .035), (520, .25, .02)], .3, .15)


def shuffle_tiles(dur, count):
    return mix(*[(tile(rng.uniform(.1, .5)), rng.uniform(0, dur), rng.uniform(.2, .8)) for _ in range(count)])


def pluck(n, dur=1.0, bright=.5):
    """Cuerda pulsada (Karplus-Strong)."""
    period = SR / midi(n)
    p = int(period - .5)
    x = np.zeros(int(SR * dur))
    x[:p] = band(rng.uniform(-1, 1, p), hi=2500 + 6000 * bright)
    a = np.zeros(p + 2)
    a[0], a[p], a[p + 1] = 1, -.498, -.498
    return lfilter([1], a, x) * env(dur, .0005, .05)


def cuatro(notes, dur=1.0, up=False, spread=.014):
    """Rasgueo de cuatro."""
    order = notes[::-1] if up else notes
    body = mix(*[(pluck(n, dur, .7), k * spread, 1) for k, n in enumerate(order)])
    return body + .5 * band(body, 180, 420)


def maraca(strong=1.0):
    return noise(.12, .022, 3800, 9500, .012) * strong


def tambora():
    return mix((sweep(150, 72, .3, .4) * np.exp(-t(.3) / .08), 0), (noise(.05, .01, 200, 1500), 0, .5))


def furruco(n=33, dur=.28):
    """El «uh» grave de la gaita."""
    x = t(dur)
    f = midi(n) * (1 + .12 * np.exp(-x / .05))
    phase = np.cumsum(f) / SR
    return band(2 * (phase % 1) - 1, 50, 420) * env(dur, .03, .12)


def bell(n, dur=2.0):
    f = midi(n)
    return modal([(f * .5, .4, dur / 2.5), (f, 1, dur / 3.5), (f * 1.19, .5, dur / 4.5), (f * 1.5, .35, dur / 5), (f * 2, .5, dur / 6), (f * 2.74, .3, dur / 9), (f * 4.1, .15, dur / 14)], dur, .1)


def jingle():
    return mix(*[(modal([(rng.uniform(5200, 8800), 1, .03)], .15, .05), rng.uniform(0, .03), .4) for _ in range(6)])


def organ(notes, dur, gap=.02):
    """Órgano de estadio, con vibrato."""
    x = t(dur)
    vib = np.cumsum(1 + .004 * np.sin(2 * np.pi * 6.3 * x)) / SR
    s = sum(a * np.sin(2 * np.pi * midi(n) * h * vib) for n in notes for h, a in ((.5, .35), (1, 1), (2, .7), (3, .3), (4, .35), (6, .12), (8, .15)))
    return s * env(dur, .008, gap + .02) / len(notes)


def melody(play, notes, step):
    """Notas (o acordes) seguidas: (nota, duración en pasos)."""
    at, parts = 0, []
    for n, length in notes:
        if n is not None:
            parts.append((play(n, length * step), at))
        at += length * step
    return mix(*parts)


def crowd(dur, rise=1.25, voices=46, tail=.6, attack=.12):
    """Público: muchas gargantas distintas gritando a la vez. rise > 1 celebra, < 1 se lamenta."""
    parts = []
    for _ in range(voices):
        d = dur * rng.uniform(.6, 1)
        x = t(d)
        base = rng.uniform(170, 480)
        f = base * (1 + (rise - 1) * np.minimum(x / (d * .4), 1)) * (1 + .02 * np.sin(2 * np.pi * rng.uniform(4, 7) * x))
        saw = 2 * ((np.cumsum(f) / SR) % 1) - 1
        formant = rng.uniform(550, 950) if rise > 1 else rng.uniform(380, 620)
        voice = band(saw, formant * .75, formant * 1.3) + .4 * band(saw, 1700, 2900)
        parts.append((voice * env(d, attack * rng.uniform(.5, 1.6), min(tail, d * .6)), rng.uniform(0, .14), rng.uniform(.4, 1)))
    air = band(rng.standard_normal(int(SR * dur)), 500, 3800) * env(dur, attack, tail) * .5
    return room(mix(*parts, (air, 0, 3)), .8, .35)


def claps(count=14):
    return mix(*[(noise(.05, .012, 900, 3200), rng.uniform(0, .03), rng.uniform(.4, 1)) for _ in range(count)])


def bat():
    """Batazo seco."""
    return mix((modal([(880, 1, .02), (1560, .8, .015), (2700, .5, .01), (240, .6, .04)], .3, 1.6), 0), (noise(.1, .012, 1200, 7000), 0, .8))


def boom(size=1.0):
    """Explosión con retumbo."""
    low = sweep(130, 34, .9 * size, .35) * np.exp(-t(.9 * size) / (.22 * size))
    return room(np.tanh(2.2 * mix((low, 0, 1.2), (noise(.8 * size, .12 * size, hi=900), 0, 2.2), (noise(.1, .015, 1000), 0, .7))), .9 * size, .5)


def crackle(dur, count=40):
    return mix(*[(noise(.02, .003, 2500), rng.uniform(0, dur) * rng.uniform(.3, 1), rng.uniform(.1, .7)) for _ in range(count)])


def whistle(dur=.45):
    return (sweep(900, 2900, dur, .7) + .3 * band(rng.standard_normal(int(SR * dur)), 2000, 6000)) * env(dur, .04, .06)


def rocket(big=1.0):
    return mix((whistle(.35), 0, .3), (boom(.5 * big), .35, 1), (crackle(.6), .45, .35))


def fuse(dur):
    return band(rng.standard_normal(int(SR * dur)), 3500, 11000) * (.6 + .4 * rng.random(int(SR * dur))) * env(dur, .05, .08) + np.pad(crackle(dur * .9, int(60 * dur)), (0, SR))[:int(SR * dur)]


def fm(n, dur=.5, ratio=2.0, index=3.0, decay=.15):
    x = t(dur)
    f = midi(n)
    return np.sin(2 * np.pi * f * x + index * np.exp(-x / (decay * .6)) * np.sin(2 * np.pi * f * ratio * x)) * np.exp(-x / decay) * np.minimum(x / .002, 1)


def echo(s, delay=.11, times=3, fade=.42):
    return mix(*[(s, k * delay, fade ** k) for k in range(times + 1)])


def beating(n, dur, hz):
    """Dos tonos casi iguales: se oye latir, como las franjas que vibran."""
    x = t(dur)
    f = midi(n)
    return (np.sin(2 * np.pi * f * x) + np.sin(2 * np.pi * (f + hz) * x)) * env(dur, .02, .1)


def triangle(n, dur):
    return 2 / np.pi * np.arcsin(np.sin(2 * np.pi * midi(n) * t(dur))) * np.exp(-t(dur) / (dur / 3)) * np.minimum(t(dur) / .004, 1)


# ---------- Un juego de sonidos por tema ----------
def nevera():
    """Imanes, botellas y la puerta."""
    ring = lambda d: mix(*[(modal([(2450, 1, .05), (3920, .6, .04), (6100, .3, .02)], .2, .2), k * .045, 1) for k in range(int(d / .045))])
    beep = lambda n: np.sin(2 * np.pi * midi(n) * t(.09)) * env(.09, .004, .01)
    fall = lambda n: [(magnet(.5), .16 + k * .05 * (1 + k * .12), .9 - k * .1) for k in range(n)]
    return {
        'count': mix((magnet(), 0), (bottle(76), 0, .5)),
        'start': mix((noise(.18, .09, 500, 5000, .05), 0, .35), (thunk(), .02, .6), (bottle(88), .12, .5), (bottle(95), .2, .5)),
        'spin': spin(lambda i: magnet(.6)),
        'reveal': mix((magnet(), 0), (bottle(83), .02, .7), (bottle(90), .12, .7)),
        'tick': magnet(.3),
        'tickUrgent': mix((magnet(), 0), (magnet(.6), .07, .6)),
        'timeUp': room(ring(1.0), .25, .2),
        'hit': mix((magnet(), 0), (magnet(1.2), .07), (bottle(88), .07, .55), (bottle(95), .14, .5)),
        'pass': mix((noise(.22, .1, 700, 3200, .05), 0, .3), *fall(4)),
        'streak': melody(lambda n, d: bottle(n, .6), [(83, 1), (86, 1), (90, 1), (95, 2)], .085),
        'bombAppear': mix(*[(beep(95), k * .16, .5) for k in range(3)], (band(2 * ((55 * t(.6)) % 1) - 1, hi=300) * env(.6, .1, .2), 0, .5)),
        'bombHit': mix((thunk(), 0), *[(bottle(n), .16 + k * .06, .45) for k, n in enumerate((83, 87, 90, 95, 99))]),
        'bombPass': mix((thunk(), 0, 1.3), (glass_break(), .05, .8)),
        'stolen': mix((noise(.16, .1, 900, 5000, .1), 0, .3), (magnet(1.2), .16), (bottle(92), .18, .5)),
        'win': room(mix((melody(lambda n, d: bottle(n, .8), [(83, 1), (83, 1), (88, 1), (90, 1), (87, 1), (90, 1), (95, 3)], .13), 0), (ring(.6), 1.05, .3), *[(magnet(), k * .13, .6) for k in range(7)]), .3, .2),
        'tie': mix((bottle(76), 0), (bottle(76), .28), (magnet(), .28, .6)),
        'lead': mix(*[(bottle(n, .7), k * .055, .7) for k, n in enumerate((83, 88, 90, 95, 100))], (magnet(), 0)),
        'lost': mix((bottle(83, .3), 0, .6), *fall(6)),
        'beatA': mix((thunk(), 0)), 'beatB': magnet(.2), 'bass': bottle(52, .6),
    }


def beisbol():
    """Batazo, guante, órgano de estadio y tribuna."""
    org = lambda n, d: organ([n], d)
    glove = mix((modal([(130, 1, .035), (240, .6, .025)], .25, .3), 0), (noise(.08, .018, 400, 2600), 0, .9))
    horn = sum(band(2 * ((f * t(1.0)) % 1) - 1, 150, 2600) for f in (233, 277, 349)) * env(1.0, .03, .15)
    stomp = mix((modal([(68, 1, .06), (105, .6, .05)], .3, .2), 0), (noise(.08, .02, hi=700), 0, .8))
    return {
        'count': organ([64, 71], .16),
        'start': mix((organ([64, 71, 76, 80], .5), 0), (claps(), .0, .5)),
        'spin': spin(lambda i: noise(.03, .006, 1500, 5000) + 0),
        'reveal': mix((organ([67, 72], .1), 0), (organ([72, 76, 79], .4), .11)),
        'tick': modal([(1150, 1, .012), (1900, .5, .008)], .08, .2),
        'tickUrgent': claps(9),
        'timeUp': room(horn, .6, .3),
        'hit': mix((bat(), 0, 1.6), (crowd(.75, 1.3, 26, .45, .08), .09, .16)),
        'pass': room(glove, .4, .15),
        'streak': mix((melody(org, [(60, 1), (64, 1), (67, 1), (72, 1.6), (67, .8), (72, 2.4)], .095), 0), (claps(), .56, .4)),
        'bombAppear': mix(*[(stomp, k * .15, 1) for k in (0, 1)], (claps(20), .3, .9), *[(stomp, .6 + k * .15, 1) for k in (0, 1)], (claps(20), .9, .9)),
        'bombHit': mix((bat(), 0, 1.8), (crowd(1.5, 1.35, 46, .8, .1), .1, .3), (organ([60, 64, 67, 72], .7), .2, .5)),
        'bombPass': mix((glove, 0, 1.4), (crowd(1.2, .72, 46, .7, .1), .08, .35), (melody(org, [(60, 1), (59, 1), (58, 1), (57, 3)], .13), .1, .45)),
        'stolen': mix((noise(.4, .16, 600, 4200, .06), 0, .7), (glove, .3), (organ([72, 76], .2), .38, .5)),
        'win': mix((crowd(2.4, 1.3, 60, 1.2, .15), 0, .3), (melody(lambda n, d: organ(n, d), [((60, 64), 1), ((60, 64), 1), ((64, 67), 1), ((67, 72), 2), ((64, 67), 1), ((67, 72, 76), 4)], .16), 0, .8)),
        'tie': mix((organ([60, 65, 67], .35), 0), (organ([60, 65, 67, 70], .55), .4)),
        'lead': mix((melody(lambda n, d: organ(n, d), [((67, 72), 1), ((72, 76), 1), ((76, 79, 84), 3)], .11), 0), (crowd(.9, 1.3, 30, .5), .1, .16)),
        'lost': melody(org, [(67, 1), (66, 1), (65, 1), (64, 2.5)], .11),
        'beatA': stomp, 'beatB': claps(6), 'bass': organ([45], .3),
    }


def domino():
    """Piedras en la mesa, nudillos y cuatro."""
    D, G, A7 = [62, 66, 69, 74], [62, 67, 71, 74], [61, 67, 69, 76]
    cascade = lambda n: mix(*[(tile(.5), k * .055, .5 + .4 * k / n) for k in range(n)])
    return {
        'count': mix((tile(), 0), (tile(.6), .06, .6)),
        'start': mix((shuffle_tiles(.35, 16), 0, .5), (slam(), .42)),
        'spin': spin(lambda i: tile(.4)),
        'reveal': mix((slam(), 0, .8), (cuatro(G, .7), .05, .7)),
        'tick': tile(.15),
        'tickUrgent': mix((tile(.6), 0), (tile(.6), .08, .7)),
        'timeUp': mix((slam(), 0), (slam(), .17), (slam(), .34, 1.3), (cuatro([50, 57, 62], 1.0), .36, .6)),
        'hit': slam(),
        'pass': mix((knock(), 0), (knock(), .13, .9)),
        'streak': mix((cuatro(D, .5), 0), (cuatro(D, .4, True), .13, .8), (cuatro(G, .9), .26), (tile(), 0, .6), (tile(), .26, .6)),
        'bombAppear': mix(*[(tile(.4), k * .045, .4 + .04 * k) for k in range(13)], (tambora(), 0), (tambora(), .3), (tambora(), .6)),
        'bombHit': mix((slam(), 0, 1.4), (cuatro(A7, .3), .1, .8), (cuatro(D, 1.1), .28)),
        'bombPass': mix((boom(.5), 0, .8), (shuffle_tiles(.7, 34), .03, .8)),
        'stolen': mix((noise(.2, .1, 800, 3600, .08), 0, .4), (tile(1.3), .2), (cuatro([69, 74], .4), .22, .5)),
        'win': mix(*[(cuatro(c, .5, k % 2 == 1), k * .15, .8 if k % 3 else 1.1) for k, c in enumerate([D, D, D, G, G, G, A7, A7, A7])], (cuatro(D, 1.4), 1.35, 1.2), *[(maraca(), k * .15, .8 if k % 3 else 1.3) for k in range(10)], (slam(), 1.35, .9)),
        'tie': mix((knock(), 0), (cuatro(A7, .5), .05, .7), (cuatro(A7, .8), .45, .8)),
        'lead': mix((tile(1.4), 0), (cuatro(A7, .3, True), .02, .8), (cuatro(D, 1.0), .16)),
        'lost': cascade(9),
        'beatA': tambora(), 'beatB': maraca(), 'bass': pluck(45, .5, .1),
    }


def cinetico():
    """Tonos puros que laten, rebotan y barren."""
    chord = lambda ns, step=.05: mix(*[(fm(n, .8, 2, 2.4, .2), k * step, .7) for k, n in enumerate(ns)])
    down = band(sweep(900, 130, .32) + .3 * rng.standard_normal(int(SR * .32)), 100, 3000) * env(.32, .005, .12)
    return {
        'count': echo(fm(69, .25, 1, 1.5, .07), .08, 2),
        'start': echo(chord([69, 76, 81], .04), .12, 3),
        'spin': spin(lambda i: fm(72 + i % 4 * 5, .08, 3, 1.5, .02)),
        'reveal': echo(chord([74, 81], .08), .12, 3),
        'tick': fm(93, .05, 1, .5, .009),
        'tickUrgent': mix((fm(93, .06, 1, 1, .015), 0), (fm(98, .06, 1, 1, .015), .07)),
        'timeUp': beating(50, .95, 11) + .5 * beating(57, .95, 7),
        'hit': echo(chord([76, 83], .06), .1, 3, .35),
        'pass': down,
        'streak': echo(chord([69, 73, 76, 81, 85], .055), .11, 3, .35),
        'bombAppear': mix((beating(45, .85, 14), 0), (beating(51, .85, 19), 0, .7)),
        'bombHit': echo(chord([57, 69, 73, 76, 81, 88], .035), .13, 4),
        'bombPass': mix((np.tanh(3 * sweep(420, 38, .8, .5) * env(.8, .002, .4)), 0), (noise(.6, .12, 300, 5000), 0, .7)),
        'stolen': echo(mix((fm(81, .2, 2, 2, .05), 0), (fm(74, .2, 2, 2, .05), .08), (fm(86, .4, 2, 2, .1), .16)), .09, 2, .3),
        'win': echo(mix(*[(fm(n, .9, 2, 2.4, .22), k * .11, .8) for k, n in enumerate((69, 76, 73, 81, 76, 85, 81, 88))], (chord([69, 73, 76, 81, 93], .02), .95, .9)), .165, 3, .4),
        'tie': mix((beating(69, .3, 5), 0), (beating(69, .55, 5), .36)),
        'lead': echo(sweep(440, 1760, .22) * env(.22, .01, .04) * .6, .1, 3, .4),
        'lost': echo(mix(*[(fm(n, .25, 1.5, 3, .07), k * .08, .8) for k, n in enumerate((81, 76, 70, 63))]), .1, 2, .3),
        'beatA': sweep(170, 48, .22, .4) * np.exp(-t(.22) / .06), 'beatB': noise(.05, .01, 7000), 'bass': fm(45, .4, 1, 2, .12),
    }


def navidad():
    """Gaita, campanas y pólvora."""
    G, C, D7 = [62, 67, 71, 74], [64, 67, 72, 76], [62, 66, 69, 72]
    off = band(2 * ((np.cumsum(120 * np.exp(-t(.5) / .16)) / SR) % 1) - 1, 40, 900) * env(.5, .005, .2)
    relay = modal([(1400, 1, .006), (2600, .7, .004)], .08, .8)
    chimes = lambda ns, step=.09, d=1.3: mix(*[(bell(n, d), k * step, .7) for k, n in enumerate(ns)])
    gaita = lambda bars, step=.14: mix(*[p for b, c in enumerate(bars) for p in (
        (furruco(31), b * 3 * step, .8), (tambora(), b * 3 * step, .8), (tambora(), (b * 3 + 2) * step, .5), (cuatro(c, .4), b * 3 * step, .8),
        (cuatro(c, .25, True), (b * 3 + 1) * step, .5), (cuatro(c, .3), (b * 3 + 2) * step, .6), *[(maraca(), (b * 3 + k) * step, .8) for k in range(3)])])
    return {
        'count': bell(79, 1.0),
        'start': mix((whistle(.3), 0, .3), (boom(.35), .3, .9), (crackle(.4), .36, .3), (chimes([79, 86], .06), .3, .6)),
        'spin': spin(lambda i: maraca(1 if i % 3 else 1.5)),
        'reveal': mix((chimes([79, 83, 86], .07), 0), (jingle(), 0), (jingle(), .14)),
        'tick': maraca(.6),
        'tickUrgent': mix((maraca(), 0), (maraca(1.3), .08), (jingle(), .08, .3)),
        'timeUp': mix((boom(1.1), 0, 1.1), (bell(67, 1.8), .12, .5), (bell(67, 1.6), .55, .4)),
        'hit': mix((cuatro(G, .7), 0), (maraca(1.4), 0), (boom(.22), .1, .3), (crackle(.3, 22), .14, .3), (bell(91, .8), .04, .25)),
        'pass': mix((relay, 0, .9), (off, .01, .9)),
        'streak': gaita([G, D7, G]),
        'bombAppear': mix((fuse(.9), 0, .8), (whistle(.12), 0, .1)),
        'bombHit': mix((noise(.35, .12, 2500, 9000, .01), 0, .6), (chimes([79, 83, 86, 91], .07), .16, .8), (cuatro(G, .9), .16, .6)),
        'bombPass': mix((boom(1.0), 0), (boom(.7), .42, .3), (boom(.5), .85, .12)),
        'stolen': mix(*[(maraca(1.2), k * .05, 1) for k in range(4)], (cuatro([67, 71, 74], .5, True), .18)),
        'win': mix((gaita([G, C, D7, G, C, D7], .13), 0), (cuatro([55, 62, 67, 71, 74], 1.4), 2.34, 1.1), (chimes([79, 83, 86, 91], .08), 2.34, .6), (rocket(), 1.5, .5), (rocket(1.2), 2.2, .6)),
        'tie': mix((bell(74, 1.2), 0), (bell(74, 1.4), .4), (cuatro(D7, .9), .4, .5)),
        'lead': mix((rocket(.6), 0, .7), (chimes([83, 86, 91], .06), .32, .6)),
        'lost': mix((cuatro(D7, .25), 0, .8), (relay, .12), (off, .13, .8), (relay, .28, .6)),
        'beatA': mix((tambora(), 0), (furruco(31), 0, .7)), 'beatB': maraca(), 'bass': pluck(43, .6, .15),
    }


# ---------- Acabado ----------
def finish(name, s):
    s = band(s, 35)
    loud = np.max(np.abs(s))
    s = s[:np.nonzero(np.abs(s) > loud * .002)[0][-1] + 1]  # sin cola muda
    w = min(len(s), int(.05 * SR))
    power = np.convolve(band(s, 120) ** 2, np.ones(w) / w, 'valid').max()
    s = s * 10 ** (LEVEL[name] / 20) / np.sqrt(power)
    s = np.where(np.abs(s) > .6, np.sign(s) * (.6 + .35 * np.tanh((np.abs(s) - .6) / .35)), s)  # recorte suave
    fade = min(len(s), int(.012 * SR))
    s[-fade:] *= np.linspace(1, 0, fade)
    return s


def main():
    sets = dict(nevera=nevera, beisbol=beisbol, domino=domino, cinetico=cinetico, navidad=navidad)
    for theme in sys.argv[1:] or sets:
        (OUT / theme).mkdir(parents=True, exist_ok=True)
        sounds = sets[theme]()
        assert set(sounds) == set(LEVEL), set(sounds) ^ set(LEVEL)
        for name, s in sounds.items():
            data = (finish(name, s) * 32767).astype('<i2').tobytes()
            subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-',
                            '-c:a', 'libmp3lame', '-b:a', '64k', str(OUT / theme / f'{name}.mp3')], input=data, check=True)
        print(theme, len(sounds), 'sonidos', sum(f.stat().st_size for f in (OUT / theme).iterdir()) // 1024, 'KB')


if __name__ == '__main__':
    main()
