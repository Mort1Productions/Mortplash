"""Render Mortplash's original, procedural cinematic end-credit score.
No sampled music, voices, or external resources. Requires NumPy and ffmpeg.
"""
from pathlib import Path
import numpy as np
import subprocess, tempfile, wave

RATE=32000
BEAT=.75
DURATION=48
rng=np.random.default_rng(741)
mix=np.zeros((int(RATE*DURATION),2),dtype=np.float32)
def hz(n):return 440*2**((n-69)/12)

def note(n,start,duration,kind,level,pan=0):
    t=np.arange(int(duration*RATE))/RATE
    f=hz(n); phase=2*np.pi*f*t
    if kind=='strings':
        signal=np.zeros(len(t))
        for detune in (-.004,0,.003):
            p=phase*(1+detune)+.16*np.sin(2*np.pi*5.1*t+detune*100)
            signal+=(np.sin(p)+.31*np.sin(2*p)+.15*np.sin(3*p)+.07*np.sin(4*p))/3
        env=np.minimum(1,t/.45)*np.minimum(1,(duration-t)/.55)
    elif kind=='horn':
        p=phase+.17*np.sin(2*np.pi*4.2*t)
        signal=np.sin(p)+.45*np.sin(2*p)+.18*np.sin(3*p)+.09*np.sin(4*p)
        env=np.minimum(1,t/.18)*np.minimum(1,(duration-t)/.28)*(.86+.14*np.sin(np.pi*t/duration))
    elif kind=='harp':
        signal=np.sin(phase)+.3*np.sin(2.002*phase)+.12*np.sin(3.01*phase)
        env=np.minimum(1,t/.012)*np.exp(-t*4.5)*np.minimum(1,(duration-t)/.12)
    elif kind=='timpani':
        p=2*np.pi*(f*t+f*.15*(1-np.exp(-t*12))/12)
        signal=np.sin(p)+.22*np.sin(p*1.46)+.12*np.sin(p*2.04)
        env=np.minimum(1,t/.02)*np.exp(-t*3)*np.minimum(1,(duration-t)/.15)
    else: # warm low strings
        signal=np.sin(phase)+.30*np.sin(2*phase)+.10*np.sin(3*phase)
        env=np.minimum(1,t/.12)*np.minimum(1,(duration-t)/.25)
    a=(signal*env*level).astype(np.float32)
    # Wrap note tails around the loop.
    i=(np.arange(len(a))+int(start*RATE))%len(mix)
    mix[i,0]+=a*np.sqrt((1-pan)/2)
    mix[i,1]+=a*np.sqrt((1+pan)/2)

# D minor, Bb, F, C; a more hopeful B section and an unresolved loop cadence.
chords=[(38,[57,62,65]),(34,[53,58,62]),(41,[57,60,65]),(36,[55,60,64]),
        (38,[57,62,65]),(34,[58,62,65]),(43,[55,62,67]),(33,[57,61,64]),
        (41,[57,60,65]),(36,[55,60,64]),(38,[57,62,65]),(34,[53,58,62]),
        (43,[55,58,62]),(34,[53,58,62]),(33,[57,61,64]),(33,[57,61,64])]
melodies=[
 [(69,0,1.5),(74,2,1.7)],[(72,0,1),(70,1,1),(65,2,1.8)],
 [(69,0,2),(72,2,1.8)],[(67,0,1),(64,1,1),(67,2,1.8)],
 [(74,0,1),(77,1,1),(76,2,1),(74,3,.85)],[(70,0,2),(72,2,1.8)],
 [(74,0,1),(79,1,2.7)],[(76,0,1.5),(73,2,1.7)],
 [(77,0,2),(76,2,1),(72,3,.85)],[(79,0,1),(76,1,1),(72,2,1.8)],
 [(81,0,1),(77,1,1),(74,2,1.8)],[(77,0,1.5),(74,2,1.7)],
 [(79,0,2),(74,2,1.8)],[(77,0,1),(74,1,1),(70,2,1.8)],
 [(73,0,1),(76,1,1),(79,2,1.8)],[(76,0,2),(73,2,1.7)]]
for bar,(bass,chord) in enumerate(chords):
    s=bar*4*BEAT
    dynamics=.76 if bar<4 else .91 if bar<8 else 1
    for j,n in enumerate(chord):
        note(n,s,3.55,'strings',.057*dynamics,(-.58,0,.58)[j])
        note(n+12,s+.08,3.35,'strings',.023*dynamics,(-.32,.2,.42)[j])
    note(bass,s,3.2,'bass',.087*dynamics,-.12)
    note(bass+12,s+1.5,1.48,'bass',.035*dynamics,.23)
    for j,n in enumerate([chord[0],chord[1],chord[2],chord[1],chord[0]+12,chord[2],chord[1],chord[2]]):
        note(n+12,s+j*BEAT/2,.62,'harp',.035*dynamics,.25 if j%2 else -.25)
    for n,b,d in melodies[bar]:
        note(n,s+b*BEAT,d*BEAT,'horn',.066*dynamics,0)
        if bar>=8:note(n-12,s+b*BEAT,d*BEAT,'horn',.025,.15)
    if bar%2==0 or bar>=12:
        note(bass,s,1.25,'timpani',.13*dynamics,0)
        if bar>=8: note(bass,s+2.25,.75,'timpani',.068,0)
# Soft stereo concert-hall reflections, periodic so the loop does not click.
dry=mix.copy()
for delay,gain in [(0.071,.16),(.113,.14),(.163,.11),(.239,.085),(.371,.055),(.503,.034)]:
    mix+=np.roll(dry[:,::-1],int(delay*RATE),axis=0)*gain
mix=np.tanh(mix*1.35)
mix*=.86/max(.86,float(np.max(np.abs(mix))))
output=Path(__file__).resolve().parent.parent/'public/music/mort1-credits.mp3'
with tempfile.TemporaryDirectory() as temp:
    wav=Path(temp)/'score.wav'
    with wave.open(str(wav),'wb') as f:
        f.setnchannels(2);f.setsampwidth(2);f.setframerate(RATE);f.writeframes((mix*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-codec:a','libmp3lame','-b:a','80k','-metadata','title=Mort1 Takes All the Credit','-metadata','artist=Mort1 Productions',str(output)],check=True)
print(output,output.stat().st_size)
