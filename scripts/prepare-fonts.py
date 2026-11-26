from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
import shutil
root=Path(__file__).resolve().parents[1];dest=root/'public/fonts';dest.mkdir(exist_ok=True)
pairs=[('MortCondensed','lmsansdemicond10-regular'),('MortMono','lmmonolt10-bold'),('MortBookman','lmromandemi10-regular'),('MortGothic','lmsansquot8-bold'),('MortSlab','lmroman10-bold'),('MortScript','lmroman10-bolditalic'),('MortRoman','lmromancaps10-regular'),('MortFashion','lmromandunh10-oblique')]
for p in dest.glob('*.woff'):p.unlink()
for family,name in pairs:
 f=TTFont('/usr/share/texmf/fonts/opentype/public/lm/'+name+'.otf');opts=subset.Options();s=subset.Subsetter(options=opts);s.populate(unicodes=list(range(32,256))+[0x2019,0x2014,0x2026,0x201c,0x201d]);s.subset(f)
 for rec in f['name'].names:
  if rec.nameID in [1,3,4,6,16,17]:
   text=family if rec.nameID!=17 else 'Regular';rec.string=text.encode(rec.getEncoding())
 f.flavor='woff';f.save(dest/(family+'.woff'))
shutil.copy('/usr/share/texmf/doc/fonts/lm/GUST-FONT-LICENSE.TXT',dest/'GUST-FONT-LICENSE.txt')
(dest/'FONT-NOTICES.txt').write_text('Mortplash display fonts are renamed, Latin-subset WOFF derivatives of Latin Modern by Boguslaw Jackowski and Janusz M. Nowacki, based on Computer Modern by Donald E. Knuth. Copyright 2003–2021 B. Jackowski and J.M. Nowacki. Distributed under the GUST Font License. Original fonts: https://www.gust.org.pl/projects/e-foundry/latin-modern\n'+ '\n'.join(f'{family}: {name}.otf' for family,name in pairs)+'\n')
p=root/'src/remix-styles.css';s=p.read_text()
for old,(family,_) in zip(['NimbusSansNarrow-Bold','NimbusMonoPS-Bold','URWBookman-Demi','URWGothic-Demi','C059-Bold','Z003-MediumItalic','NimbusRoman-Bold','P052-BoldItalic'],pairs):s=s.replace(old+'.woff',family+'.woff')
p.write_text(s)
