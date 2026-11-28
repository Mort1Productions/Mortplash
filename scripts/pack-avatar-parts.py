"""Extract the approved atlas cells and encode small transparent WebP assets.
No illustration is redrawn; source artwork remains unchanged.
"""
from pathlib import Path
from PIL import Image
import json
import numpy as np
from scipy import ndimage
root=Path(__file__).resolve().parents[1]
source=root/'scripts/artwork/avatar-parts-source.png'
im=Image.open(source).convert('RGBA')
out=root/'public/avatars/parts-v2';out.mkdir(parents=True,exist_ok=True)
rows={'head':(0,249),'eyes':(265,393),'nose':(400,540),'mouth':(548,686),'hair':(688,887)}
manifest={}
cuts=[0,250,473,696,918,1140,1362,1584,1774]
for kind,(top,bottom) in rows.items():
 for i in range(8):
  cell=im.crop((cuts[i],top,cuts[i+1],bottom))
  mask=np.asarray(cell.getchannel('A'))>160
  labels,count=ndimage.label(mask)
  sizes=np.bincount(labels.ravel());sizes[0]=0
  keep=4 if kind=='eyes' else 2 if kind=='hair' and i==6 else 1
  chosen=[int(k) for k in np.argsort(sizes)[-keep:] if sizes[k]>120]
  main=np.isin(labels,chosen);ys,xs=np.where(main)
  bbox=(max(0,int(xs.min())-1),max(0,int(ys.min())-1),min(cell.width,int(xs.max())+2),min(cell.height,int(ys.max())+2)) if len(xs) else None
  if bbox:cell=cell.crop(bbox)
  cell.thumbnail((256,256),Image.Resampling.LANCZOS)
  path=out/f'{kind}-{i}.webp';cell.save(path,'WEBP',quality=86,method=6)
  manifest[f'{kind}-{i}']={'width':cell.width,'height':cell.height,'bytes':path.stat().st_size}
(out/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('40 transparent assets:',sum(x['bytes'] for x in manifest.values()),'bytes')
