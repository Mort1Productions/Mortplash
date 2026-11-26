"""Optimize approved artwork and describe sprite viewports without re-drawing it."""
from pathlib import Path
from PIL import Image
import json
root=Path(__file__).resolve().parents[1];images=root.parent/'generated_images'
(root/'public/backgrounds').mkdir(exist_ok=True)
(root/'public/round-logos').mkdir(exist_ok=True)
for scene,name in [('stage','exec-0f244c38-a576-4d73-82bc-e5e3eb916efb.png'),('quiz','exec-d51199b7-f28f-4b73-86aa-c8bab33a9d71.png'),('lounge','exec-c8aab415-3537-45a5-a8d7-fedbd85162ed.png')]:
 im=Image.open(images/name).convert('RGB');im.save(root/f'public/backgrounds/{scene}.webp','WEBP',quality=82,method=6)
im=Image.open(images/'exec-777b9c8f-9061-4687-bbc9-d1df8add3550.png').convert('RGBA');im.save(root/'public/brand/mortplash-logo-v2.webp','WEBP',quality=88,method=6)
manifest={}
for atlas,filename,kinds,breaks in [
 ('minis','exec-b81c35b1-e405-4402-8f2a-d66ab36958ab.png',['panser','cat','hand','milk','shorts'],[0,293,575,887,1145,1448]),
 ('rounds','exec-0f2e9aa0-aab5-4080-9262-08539466a7c6.png',['duel','all','rewrite','partners','smuggle','comeback','reverse','finale'],[0,194,388,580,776,970,1153,1346,1536]),
 ('results','exec-e297e74b-eef4-4ea5-94c6-2be769622b02.png',['bonus','max','time','winner','tie','champion'],[0,249,455,723,968,1176,1536])]:
 im=Image.open(images/filename).convert('RGBA');assert im.getchannel('A').getextrema()[0]==0
 # Format conversion only. Each original generated atlas remains spatially intact.
 if not (root/f'public/round-logos/{atlas}.webp').exists():im.save(root/f'public/round-logos/{atlas}.webp','WEBP',quality=88,method=6)
 w,h=im.size
 for row,kind in enumerate(kinds):
  for col,lang in enumerate(['nb','en']):
   # Equal-language logos reuse the same viewport so they stay exactly identical.
   actual_col=0 if kind in ['shorts','comeback'] else col
   column_breaks={
    'minis':[[0,290,572,885,1156,1448],[0,290,572,886,1156,1448]],
    'rounds':[[0,198,386,582,778,966,1169,1339,1536],[0,199,386,581,779,966,1169,1339,1536]],
    'results':[[0,256,459,720,978,1169,1536],[0,256,461,718,970,1169,1536]]
   }
   x0=actual_col*w//2;x1=(actual_col+1)*w//2;y0,y1=column_breaks[atlas][actual_col][row:row+2]
   # Inspect alpha bounds within the cell; only metadata is cropped, never pixels.
   box=im.getchannel('A').crop((x0,y0,x1,y1)).point(lambda a:255 if a>15 else 0).getbbox()
   assert box,(atlas,kind,lang)
   l,t,r,b=box;l=max(0,l-4);t=max(0,t-4);r=min(x1-x0,r+4);b=min(y1-y0,b+4)
   manifest[kind+':'+lang]={'atlas':atlas,'width':w,'height':h,'box':[x0+l,y0+t,r-l,b-t]}
(root/'src/logo-atlas.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Prepared approved studio artwork:',sum(p.stat().st_size for d in ['backgrounds','round-logos'] for p in (root/'public'/d).glob('*.webp')),'bytes')
