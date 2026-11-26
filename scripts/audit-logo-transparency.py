"""Read-only check of alpha transparency in each shipped logo viewport."""
from pathlib import Path
from PIL import Image
import json
root=Path(__file__).resolve().parents[1]
manifest=json.loads((root/'src/logo-atlas.json').read_text())
report=[]
def check(name,im):
 assert 'A' in im.getbands(),name
 hist=im.getchannel('A').histogram();clear=hist[0]/(im.width*im.height)
 assert clear>.025,(name,'no meaningful fully transparent area',clear)
 assert sum(hist[128:])>0,(name,'missing visible artwork')
 report.append({'logo':name,'fullyTransparentPercent':round(clear*100,2)})
for name,item in manifest.items():
 im=Image.open(root/'public/round-logos'/f"{item['atlas']}.webp").convert('RGBA')
 x,y,w,h=item['box'];check(name,im.crop((x,y,x+w,y+h)))
for theme in json.loads((root/'src/themes.json').read_text()):
 im=Image.open(root/'public/themes'/f"atlas{theme['atlas']}.webp").convert('RGBA');w,h=im.size
 col=theme['cell']%2;row=theme['cell']//2
 check(theme['name'],im.crop((col*w//2,row*h//4,(col+1)*w//2,(row+1)*h//4)))
for name in ['brand/mortplash-logo-v2.webp','brand/mortplash-logo-v1.webp','brand/mortplash-blink.webp','intro/productions.webp']:
 check(name,Image.open(root/'public'/name))
print(json.dumps({'passed':len(report),'logos':report},ensure_ascii=False,indent=2))
