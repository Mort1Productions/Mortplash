from pathlib import Path
import math,random,wave,struct,subprocess,tempfile
random.seed(734);rate=24000
out=Path(__file__).resolve().parents[1]/'public/intro/sfx'
for name,duration in [('curtain',2.6),('logo',2.2)]:
 samples=[];smooth=0
 for i in range(int(rate*duration)):
  t=i/rate;n=random.uniform(-1,1);smooth=.88*smooth+.12*n
  if name=='curtain':
   env=math.sin(math.pi*t/duration)**1.4
   v=env*(smooth*.9+math.sin(2*math.pi*(70*t+45*t*t))*.045)*(0.75+0.25*math.sin(t*26))
  else:
   v=math.exp(-t*10)*(math.sin(2*math.pi*(65*t+18*(1-math.exp(-t*8))))*.4+n*.2)
   for f in [523.25,783.99,1046.5,1568]:v+=math.sin(2*math.pi*f*t)*math.exp(-t*2.6)*min(1,t*60)*.065
  samples.append(struct.pack('<h',int(max(-1,min(1,v))*32767)))
 with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
  with wave.open(tmp.name,'wb') as w:w.setparams((1,2,rate,0,'NONE','not compressed'));w.writeframes(b''.join(samples))
  subprocess.run(['ffmpeg','-v','error','-y','-i',tmp.name,'-codec:a','libmp3lame','-b:a','64k',str(out/(name+'.mp3'))],check=True)
