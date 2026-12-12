"""Bake Rift Titans sound effects from CC0 sample packs (Kenney Impact + Sci-fi, rubberduck creature SFX,
OpenGameArt monster packs). Layers and pitches samples down to giant scale with ffmpeg; writes sfx/*.m4a.
Sources live in tools/sfx-src (gitignored). Run: python -I tools/build_sfx.py
Each layer: (file, rate, gain_dB, start, end, delay_s). rate < 1 pitches down and slows (bigger, heavier)."""
import os, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'sfx-src')
OUT = os.path.join(ROOT, 'sfx')
I = 'kenney-impact-sounds/Audio/'
S = 'kenney-sci-fi-sounds/Audio/'
C1, C2 = 'creature1/', 'creature2/'
M2 = 'monster2/monster_sfx_pack_2/'

def L(f, rate=1.0, db=0.0, start=None, end=None, delay=0.0):
    return (f, rate, db, start, end, delay)

LOWEXP = S + 'lowFrequency_explosion_000.ogg'
LOWEXP2 = S + 'lowFrequency_explosion_001.ogg'

SOUNDS = {}
# titan footsteps: heavy plate hit an octave down, a dull metal clunk under it, and a sub thump; low-passed so nothing clacks
for i in range(4):
    SOUNDS[f'step{i}'] = dict(layers=[
        L(I + f'impactPlate_heavy_00{i}.ogg', 0.5, 0),
        L(I + f'impactSoft_heavy_00{i}.ogg', 0.5, -2),
        L(LOWEXP, 1.3, -3, 0, 0.5),
    ], lowpass=1800, fade=0.15, length=0.9)
# kaiju footsteps: a creature stomp and soft impact way down, more sub
for i in range(3):
    SOUNDS[f'kstep{i}'] = dict(layers=[
        L(C2 + 'stomp_01.ogg', 0.45 + 0.05 * i, 0),
        L(I + f'impactSoft_heavy_00{i + 1}.ogg', 0.4, -1),
        L(LOWEXP2, 1.0, -2, 0, 0.8),
    ], lowpass=1100, fade=0.3, length=1.3)
# punches: meaty punch, a metal clang a little down, crunch on top
for i in range(3):
    SOUNDS[f'punch{i}'] = dict(layers=[
        L(I + f'impactPunch_heavy_00{i}.ogg', 0.8, 0),
        L(I + f'impactMetal_heavy_00{i}.ogg', 0.6, -7),
        L(S + f'explosionCrunch_00{i}.ogg', 0.85, -9),
    ], lowpass=7000, fade=0.2, length=1.0)
SOUNDS['uppercut'] = dict(layers=[
    L(I + 'impactPunch_heavy_003.ogg', 0.75, 0),
    L(I + 'impactMetal_heavy_003.ogg', 0.55, -6),
    L(S + 'explosionCrunch_003.ogg', 0.7, -4),
    L(LOWEXP, 0.85, -3),
], lowpass=6000, fade=0.6, length=2.2)
SOUNDS['swordOn'] = dict(layers=[L(S + 'forceField_000.ogg', 0.7, 0), L(S + 'laserLarge_000.ogg', 0.45, -10)], fade=0.3, length=1.4)
for i in range(2):
    SOUNDS[f'slash{i}'] = dict(layers=[
        L(S + f'laserLarge_00{i + 1}.ogg', 0.75, -2),
        L(I + f'impactPunch_heavy_00{i + 3}.ogg', 0.7, 0),
        L(S + f'forceField_00{i + 1}.ogg', 1.2, -8),
    ], fade=0.25, length=1.0)
SOUNDS['blast'] = dict(layers=[
    L(S + 'laserLarge_004.ogg', 0.5, 0),
    L(LOWEXP2, 0.85, 0),
    L(S + 'explosionCrunch_004.ogg', 0.65, -4),
], fade=0.8, length=2.6)
SOUNDS['block'] = dict(layers=[
    L(I + 'impactBell_heavy_001.ogg', 0.6, -3),
    L(I + 'impactMetal_heavy_004.ogg', 0.55, 0),
    L(I + 'impactPlate_heavy_004.ogg', 0.6, -3),
], lowpass=6000, fade=0.6, length=1.8)
SOUNDS['hurt'] = dict(layers=[
    L(I + 'impactPlate_heavy_002.ogg', 0.55, 0),
    L(S + 'explosionCrunch_001.ogg', 0.75, -2),
    L(I + 'impactMetal_heavy_001.ogg', 0.5, -6),
], lowpass=5000, fade=0.4, length=1.2)
SOUNDS['boom'] = dict(layers=[L(LOWEXP, 0.7, 0), L(S + 'explosionCrunch_002.ogg', 0.55, -3)], lowpass=3000, fade=1.0, length=3.0)
SOUNDS['thunder'] = dict(layers=[L(LOWEXP2, 0.4, 0), L(S + 'explosionCrunch_000.ogg', 0.35, -6, delay=0.1)], lowpass=900, fade=2.0, length=5.0)
SOUNDS['thrust'] = dict(layers=[L(S + 'thrusterFire_001.ogg', 0.8, 0, 0, 1.0), L(LOWEXP, 1.2, -8, 0, 0.6)], fade=0.5, length=1.3)
# loops: reactor hum and the ion charge whine (pitch changed live by the game)
SOUNDS['hum'] = dict(layers=[L(S + 'spaceEngineLow_000.ogg', 1.0, 0)], loop=True)
SOUNDS['charge'] = dict(layers=[L(S + 'engineCircular_000.ogg', 1.0, 0)], loop=True)
# kaiju voices: real snarls and roars pitched down per type (2 takes each)
SOUNDS.update({
    'roar_crawler0': dict(layers=[L('monster-snarl-attack.ogg', 0.85, 0, 1.6, 2.95), L(C2 + 'roar_05.ogg', 0.8, -6)], fade=0.4),
    'roar_crawler1': dict(layers=[L('monster-snarl-attack.ogg', 0.85, 0, 3.25, 4.25), L(C1 + 'roar_03.ogg', 0.8, -6)], fade=0.4),
    'roar_brute0': dict(layers=[L('monsters-snarls-3_0.ogg', 0.7, 0, 0, 2.25), L(C2 + 'roar_04.ogg', 0.6, -5)], lowpass=6000, fade=0.5),
    'roar_brute1': dict(layers=[L('monsters-snarls-3_0.ogg', 0.7, 0, 2.85, 5.33), L(C2 + 'roar_06.ogg', 0.6, -5)], lowpass=6000, fade=0.5),
    'roar_spitter0': dict(layers=[L('monster-snarl-5.ogg', 0.78, 0, 0.3, 1.7), L(C2 + 'slime_01.ogg', 0.7, -6)], fade=0.4),
    'roar_spitter1': dict(layers=[L('monster-snarl-5.ogg', 0.78, 0, 2.0, 3.5), L(C2 + 'slime_03.ogg', 0.7, -6)], fade=0.4),
    'roar_boss0': dict(layers=[L('monster-snarls_0.ogg', 0.58, 0, 0, 3.55), L(C2 + 'roar_06.ogg', 0.5, -3), L(LOWEXP, 0.6, -6)], lowpass=4500, fade=1.2, length=4.6),
    'roar_boss1': dict(layers=[L('monster-snarls_0.ogg', 0.58, 0, 4.9, 8.8), L(C2 + 'roar_04.ogg', 0.5, -3), L(LOWEXP2, 0.6, -6)], lowpass=4500, fade=1.2, length=4.6),
})

def build(name, spec):
    args, chains, labels = ['ffmpeg', '-y', '-loglevel', 'error'], [], []
    for n, (f, rate, db, start, end, delay) in enumerate(spec['layers']):
        path = os.path.join(SRC, f)
        if not os.path.exists(path): sys.exit('missing ' + path)
        args += ['-i', path]
        trim = ''
        if start is not None or end is not None:
            trim = 'atrim=' + ':'.join(x for x in [f'start={start}' if start is not None else '', f'end={end}' if end is not None else ''] if x) + ',asetpts=PTS-STARTPTS,'
        d = f',adelay={int(delay * 1000)}' if delay else ''
        chains.append(f'[{n}:a]{trim}aformat=channel_layouts=mono,aresample=44100,asetrate={44100 * rate:.0f},aresample=44100,volume={db}dB{d}[a{n}]')
        labels.append(f'[a{n}]')
    post = []
    if len(labels) > 1: post.append(f'amix=inputs={len(labels)}:normalize=0:duration=longest')
    if spec.get('lowpass'): post.append(f"lowpass=f={spec['lowpass']}")
    if spec.get('length'): post.append(f"atrim=end={spec['length']}")
    if spec.get('fade') and spec.get('length'): post.append(f"afade=t=out:st={spec['length'] - spec['fade']:.2f}:d={spec['fade']}")
    post.append('alimiter=limit=0.8:level=false')
    graph = ';'.join(chains) + ';' + ''.join(labels) + ','.join(post) + '[out]'
    out = os.path.join(OUT, name + '.m4a')
    subprocess.run(args + ['-filter_complex', graph, '-map', '[out]', '-ac', '1', '-c:a', 'aac', '-b:a', '96k', out], check=True)

os.makedirs(OUT, exist_ok=True)
for name, spec in SOUNDS.items():
    build(name, spec)
print('built', len(SOUNDS), 'sounds into', OUT)
