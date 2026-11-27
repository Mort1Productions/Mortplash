"""Create a prebuilt Cloudflare upload and a separate editable source bundle."""
from pathlib import Path
from io import BytesIO
import hashlib,json,re,zipfile
root=Path(__file__).resolve().parents[1]
website_output=root.parent/'Mortplash-Cloudflare.zip'
source_output=root.parent/'v1.1_Mortplash-Draft.zip'
limit=25_000_000
web=BytesIO()
with zipfile.ZipFile(web,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
 for p in sorted((root/'dist/client').rglob('*')):
  if p.is_file():archive.write(p,p.relative_to(root/'dist/client').as_posix())
website=web.getvalue()
assert len(website)<limit, 'The entire Cloudflare ZIP must be below 25 MB.'
with zipfile.ZipFile(BytesIO(website)) as archive:
 assert archive.testzip() is None
 names=set(archive.namelist())
 required={'intro/sfx/curtain.mp3','intro/sfx/logo.mp3','intro/royal-stage.webp','intro/productions.webp','themes/atlas0.webp','themes/atlas1.webp','themes/atlas2.webp','favicon.ico','favicon-32.png','apple-touch-icon.png','index.html','host/index.html','screen/index.html','avatars/mort1-faces.png','brand/mortplash-logo-v2.webp','brand/mortplash-blink.webp','backgrounds/lounge.webp','backgrounds/quiz.webp','backgrounds/stage.webp','round-logos/minis.webp','round-logos/rounds.webp','round-logos/results.webp','music/question-mark-writing.mp3','music/question-mark-results.mp3','music/mortplash-lobby.mp3','music/mortplash-intro.mp3','music/brass-winner.mp3','fonts/MortCondensed.woff'}
 assert required<=names,required-names
 assert not any(n.startswith(('/', '../')) or '/../' in n for n in names)
 assert not any(re.search(r'(^|/)(package(-lock)?\.json|wrangler[^/]*|node_modules|src)(/|$)',n) for n in names)
 assert not any(n.endswith(('.sql','.zip','.tsx','.ts','.py','.mjs','.map','.wav','.gif')) for n in names)
 for info in archive.infolist():assert info.file_size<limit,info.filename
 references=set()
 for name in names:
  if not name.endswith(('.js','.css','.html')):continue
  text=archive.read(name).decode()
  assert not re.search(r'sb_secret_[A-Za-z0-9_-]{20,}',text),name
  assert 'SIMON' not in text,name
  if name.startswith('assets/index-') and name.endswith('.js'):assert '127.0.0.1' not in text,name
  # Public asset strings survive compilation; verify each local referenced file.
  references.update(re.findall(r'''["'`(](/(?:intro|assets|avatars|brand|music|fonts|backgrounds|round-logos)/[^"'`)\s]+)''',text))
  if name.endswith('.html'):
   for ref in re.findall(r'(?:src|href)="(/[^"?#]+)"',text):
    if ref!='/':references.add(ref)
  if name.endswith('.js'):
   for ref in re.findall(r'''(?:from\s*|import\s*\(?\s*)["'`](\./[^"'`]+)["'`]''',text):assert (Path(name).parent/ref).as_posix().replace('/./','/') in names
 for ref in references:assert ref.lstrip('/') in names,'Missing asset '+ref
 website_stats={'version':json.loads((root/'package.json').read_text())['version'],'zipBytes':len(website),'uncompressedBytes':sum(i.file_size for i in archive.infolist()),'files':len(names),'assetReferencesChecked':len(references),'sha256':hashlib.sha256(website).hexdigest(),'under25MB':True,'containsTypeScript':False,'requiresCloudflareBuild':False,'deployment':'backend studio, cleanup and word catalog installed; Cloudflare website awaits manual upload'}
website_output.write_bytes(website)
source_files=set()
for directory in ['src','public','scripts','backend']:
 source_files.update(p for p in (root/directory).rglob('*') if p.is_file() and '__pycache__' not in p.parts)
for name in ['design/logo-transparency.md','README.md','VERIFICATION.md','package.json','package-lock.json','index.html','tsconfig.json','vite.config.ts']:
 source_files.add(root/name)
with zipfile.ZipFile(source_output,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as archive:
 archive.write(root/'README.md','README.md');archive.write(root/'VERIFICATION.md','VERIFICATION.md')
 archive.writestr('Cloudflare-upload.zip',website)
 archive.writestr('ARCHIVE-CHECK.json',json.dumps(website_stats,indent=2)+'\n')
 for name in ['theme-rotation-update.sql','theme-spin-update.sql','flow-repair-update.sql','lobby-theme-update.sql','themes-update.sql','editor-update.sql','word-catalog-update.sql','controller-update.sql','controller-cron.sql','studio-update.sql','test-studio-live.sql','remix-update.sql','test-remix-live.sql','party-update.sql','question-flow-update.sql','mort-names-update.sql','matchup-update.sql']:
  archive.write(root/'backend'/name,'supabase/'+('test-remix.sql' if name=='test-remix-live.sql' else 'test-studio.sql' if name=='test-studio-live.sql' else name))
 # Fresh-install baseline and all additive releases remain in source/backend.
 for p in sorted(source_files):archive.write(p,'source/'+p.relative_to(root).as_posix())
with zipfile.ZipFile(source_output) as archive:
 assert archive.testzip() is None
 assert not any('/node_modules/' in n or '/qa/' in n for n in archive.namelist())
 assert archive.read('Cloudflare-upload.zip')==website
 for name in ['source/backend/remix-core.sql','source/backend/remix-state.sql','source/backend/remix-actions.sql','source/backend/remix-vote.sql','source/scripts/prepare-remix.py','source/scripts/test-remix.mjs','source/scripts/test-remix-browser.mjs','source/scripts/test-remix-layout.mjs','source/src/shared-mini.tsx','source/src/word-box.tsx','source/src/round-title.tsx']:assert name in archive.namelist(),name
(root/'ARCHIVE-CHECK.json').write_text(json.dumps(website_stats,indent=2)+'\n')
print(json.dumps({'cloudflare':website_stats,'sourceZipBytes':source_output.stat().st_size,'innerZipIdentical':True,'paths':[str(website_output),str(source_output)]},indent=2))
