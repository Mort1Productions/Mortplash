"""Generate local US-English pronunciation sprites from the reviewed SQL bank.
Requires libflite (CMU SLT), Python and ffmpeg; not part of the deploy build.
No network or personal data. Each clip includes trailing silence for clean playback.
"""
import ctypes as c, json, re, subprocess, tempfile,wave
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sql=(root/'backend/learn-800.sql').read_text()
words=re.findall(r"^\s*\(([5-9]),\d+,'[^']+','([^']+)',(?:null|'[^']+')\)[,]?$",sql,re.M)
assert len(words)==150,len(words)
f=c.CDLL('libflite.so.1',mode=c.RTLD_GLOBAL);f.flite_init()
v=c.CDLL('libflite_cmu_us_slt.so.1')
v.register_cmu_us_slt.argtypes=[c.c_char_p];v.register_cmu_us_slt.restype=c.c_void_p
voice=v.register_cmu_us_slt(None)
f.flite_text_to_speech.argtypes=[c.c_char_p,c.c_void_p,c.c_char_p];f.flite_text_to_speech.restype=c.c_float
metadata={}
out=root/'public/learn-audio';out.mkdir(exist_ok=True)
with tempfile.TemporaryDirectory() as tmp:
 tmp=Path(tmp)
 for level in range(5,10):
  combined=bytearray()
  for lev,en in words:
   if int(lev)!=level:continue
   text=en.replace('…','').strip()
   f.flite_text_to_speech(text.encode(),voice,str(tmp/'clip.wav').encode())
   with wave.open(str(tmp/'clip.wav'),'rb') as clip:
    assert clip.getframerate()==16000 and clip.getnchannels()==1
    audio=clip.readframes(clip.getnframes())
   start=len(combined)/32000
   combined.extend(audio+b'\x00'*9600)
   metadata[en]=[level,round(start,4),round(len(audio)/32000+.10,4)]
  with wave.open(str(tmp/'bank.wav'),'wb') as w:
   w.setparams((1,2,16000,0,'NONE','not compressed'));w.writeframes(combined)
  subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-i',str(tmp/'bank.wav'),'-codec:a','libmp3lame','-b:a','32k',str(out/f'level-{level}.mp3')],check=True)
(root/'src/learn-pronunciation.json').write_text(json.dumps(metadata,ensure_ascii=False,separators=(',',':'))+'\n')
