"""Compose Mortplash's original, sample-free instrumental loops.

Requires Python + NumPy and ffmpeg. Normal website builds use the supplied MP3s.
Every instrument is synthesized here; note tails/reverb wrap across the loop.
"""
from pathlib import Path
import json
import subprocess
import wave
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RATE = 44100
OUTPUT = ROOT / 'public/music'
QA = ROOT / 'qa/music'
OUTPUT.mkdir(parents=True, exist_ok=True)
QA.mkdir(parents=True, exist_ok=True)


def compose(name, bpm, lively):
    rng = np.random.default_rng(7051 + int(lively))
    beat = 60 / bpm
    length = round(32 * beat * RATE)
    dry = np.zeros((length, 2), dtype=np.float64)
    wet = np.zeros_like(dry)

    def add(midi, at, duration, level, kind='keys', pan=0., reverb=True):
        t = np.arange(round(duration * RATE)) / RATE
        hz = 440 * 2 ** ((midi - 69) / 12)
        if kind == 'bass':
            tone = np.sin(2*np.pi*hz*t) + .23*np.sin(4*np.pi*hz*t) + .06*np.sin(6*np.pi*hz*t)
            envelope = (1-np.exp(-t*170))*np.exp(-t*5.5)*np.minimum(1, (duration-t)/.07)
        elif kind == 'pad':
            tone = np.sin(2*np.pi*hz*t) + .18*np.sin(2*np.pi*hz*1.002*t) + .08*np.sin(4*np.pi*hz*t)
            envelope = (1-np.exp(-t*10))*np.exp(-t*.9)*np.minimum(1, (duration-t)/.3)
        else:
            # Soft FM electric piano, with a gently decaying tine.
            tine = .7*np.sin(2*np.pi*hz*2*t)*np.exp(-t*12)
            tone = np.sin(2*np.pi*hz*t+tine) + .1*np.sin(4*np.pi*hz*t)*np.exp(-t*6)
            envelope = (1-np.exp(-t*320))*np.exp(-t*(3.8 if lively else 2.8))*np.minimum(1, (duration-t)/.12)
        signal = tone * envelope * level
        indices = (round(at*beat*RATE) + np.arange(len(t))) % length
        stereo = signal[:, None] * np.array([np.sqrt((1-pan)/2), np.sqrt((1+pan)/2)])
        np.add.at(dry, indices, stereo)
        if reverb:
            np.add.at(wet, indices, stereo)

    def drum(at, kind, level):
        duration = .32 if kind == 'kick' else .12
        t = np.arange(round(duration*RATE))/RATE
        if kind == 'kick':
            signal = np.sin(2*np.pi*(49*t + 42*.018*(1-np.exp(-t/.018)))) * np.exp(-t*20)
        else:
            noise = rng.normal(0, .4, len(t))
            signal = np.diff(noise, prepend=0) * np.exp(-t*(70 if kind == 'hat' else 35))
            if kind == 'rim':
                signal = .35*signal + .35*np.sin(2*np.pi*880*t)*np.exp(-t*75)
        signal *= level * np.minimum(1, t*3000)
        indices = (round(at*beat*RATE) + np.arange(len(t))) % length
        np.add.at(dry, indices, signal[:, None]*np.array([.68,.73]))

    chords = [[57,60,64,67,71], [54,60,64,69], [55,59,62,66], [55,60,64,71],
              [57,60,64,67,71], [54,60,64,69], [55,59,64,67], [55,59,62,64]]
    roots = [45,38,43,48,45,38,40,43]
    for bar, (chord, root) in enumerate(zip(chords, roots)):
        base = bar*4
        for position in ([.0,1.5,2.75] if lively else [.0,2.5]):
            for i, note in enumerate(chord):
                add(note+12, base+position+i*.009, .85 if lively else 1.8,
                    .065 if lively else .038, 'keys' if lively else 'pad', (i-2)*.22)
        for position, note in ([(0,root),(.75,root),(1.5,root+7),(2.5,root),(3.25,root+12)] if lively else [(0,root),(2.5,root+7)]):
            add(note, base+position, .4 if lively else .65, .24 if lively else .13, 'bass', -.08, False)
        if lively:
            for position in [0,1.75,2.5]: drum(base+position,'kick',.2)
            for position in [1,3]: drum(base+position,'rim',.12)
            for i in range(8): drum(base+i*.5+(.035 if i%2 else 0),'hat',.055 if i%2 else .035)
        else:
            drum(base,'kick',.07)
            for position in [1.5,3.5]: drum(base+position,'hat',.022)

    # A three-note E–G–A motif connects the two arrangements.
    melody = [(0.5,76),(1.25,79),(2.5,81),(5.5,79),(6.25,76),
              (8.5,74),(10,76),(13.5,71),(14.5,74),
              (16.5,76),(17.25,79),(18.5,81),(21.5,79),(22.5,78),
              (24.5,76),(26,74),(29.5,71),(30.5,74)]
    for index,(at,note) in enumerate(melody):
        if lively or index in [0,1,2,7,9,10,11,16]:
            add(note if lively else note-12,at,.65 if lively else 1.2,.12 if lively else .038,'keys',.18)
    for seconds,amount in [(.173,.12),(.269,.08),(.407,.05),(.631,.025)]:
        dry += np.roll(wet,round(seconds*RATE),axis=0)[:,::-1]*amount
    dry -= dry.mean(axis=0)
    dry = np.tanh(dry*1.15)
    dry *= .66/np.max(np.abs(dry))
    pcm = np.int16(np.clip(dry,-1,1)*32767)
    wav = QA / f'{name}.wav'
    with wave.open(str(wav),'wb') as out:
        out.setnchannels(2);out.setsampwidth(2);out.setframerate(RATE);out.writeframes(pcm.tobytes())
    mp3 = OUTPUT / f'mortplash-{name}-v1.mp3'
    subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(wav),
                    '-codec:a','libmp3lame','-q:a','4','-map_metadata','-1',str(mp3)],check=True)
    seam = float(np.max(np.abs(dry[0]-dry[-1])))
    assert seam < .035, f'Loop boundary discontinuity: {seam}'
    return {'name':name,'bpm':bpm,'bars':8,'seconds':length/RATE,
            'peak':float(np.max(np.abs(dry))),'rms':float(np.sqrt(np.mean(dry**2))),
            'seam_delta':seam,'bytes':mp3.stat().st_size}


if __name__ == '__main__':
    print(json.dumps([compose('writing',96,False),compose('results',112,True)],indent=2))
