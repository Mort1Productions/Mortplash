"""Measure the visible artwork without modifying raster assets."""
from pathlib import Path
from PIL import Image
import json
root=Path(__file__).resolve().parents[1]
def visible_box(im,box):
 x,y,w,h=box
 tile=im.crop((x,y,x+w,y+h));bounds=tile.getchannel('A').point(lambda a:255 if a>=24 else 0).getbbox()
 if not bounds:return box
 a,b,c,d=bounds;pad=max(2,round(min(c-a,d-b)*.025))
 a=max(0,a-pad);b=max(0,b-pad);c=min(w,c+pad);d=min(h,d+pad)
 return [x+a,y+b,c-a,d-b]
out={'themes':{},'rounds':{}}
for theme in json.loads((root/'src/themes.json').read_text()):
 im=Image.open(root/f"public/themes/atlas{theme['atlas']}.webp");w,h=im.size
 x=round(theme['cell']%2*w/2);y=round(theme['cell']//2*h/4)
 box=[x,y,round((theme['cell']%2+1)*w/2)-x,round((theme['cell']//2+1)*h/4)-y]
 out['themes'][theme['id']]={'box':visible_box(im,box),'width':w,'height':h}
for key,item in json.loads((root/'src/logo-atlas.json').read_text()).items():
 im=Image.open(root/f"public/round-logos/{item['atlas']}.webp")
 out['rounds'][key]=visible_box(im,item['box'])
(root/'src/logo-bounds.json').write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
print(f"Measured {len(out['themes'])} theme logos and {len(out['rounds'])} round logos.")
