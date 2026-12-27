import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen
import time
root=Path(__file__).resolve().parents[1]/'library'
p=root/'sources'
r=json.loads((p/'revisions.json').read_text(encoding='utf-8'))
index_paths={'ai-video-library':['catalog.json','README.md','LICENSE'], 'hyperframes':['registry/registry.json','docs/public/catalog-index.json','README.md','LICENSE'], 'hyper-motion':['catalog.json','kit/source/lib/components/catalog.json','kit/source/lib/components/SOURCE.json','README.md','LICENSE']}
for key,paths in index_paths.items():
 for path in paths:
  target=p/key/path; target.parent.mkdir(parents=True,exist_ok=True)
  if not target.exists():
   target.write_bytes(urlopen(Request('https://raw.githubusercontent.com/'+r[key]['repository']+'/'+r[key]['revision']+'/'+path,headers={'User-Agent':'Rota-Motion-Studio'}),timeout=45).read())
 tree=p/key/'tree-index.json'
 if not tree.exists():
  tree.write_bytes(urlopen(Request('https://api.github.com/repos/'+r[key]['repository']+'/git/trees/'+r[key]['revision']+'?recursive=1',headers={'User-Agent':'Rota-Motion-Studio'}),timeout=45).read())
avl=json.loads((p/'ai-video-library/catalog.json').read_text(encoding='utf-8'))
trees={k:{x['path']:x for x in json.loads((p/k/'tree-index.json').read_text(encoding='utf-8'))['tree'] if x['type']=='blob'} for k in ('ai-video-library','hyperframes','hyper-motion')}
jobs=set()
for section in ('captions','animations','themes','backgrounds','assets','sfx'):
 for item in avl['sections'][section]:
  if item.get('path') in trees['ai-video-library']: jobs.add(('ai-video-library',item['path']))
for path in trees['ai-video-library']:
 if path.startswith('themes/styles/') and ((path.endswith(('.js','.css','/THEME.md','/meta.json','/manifest.json')) and not path.endswith('.bundle.js')) or ('/assets/' in path and path.endswith(('.webp','.png','.jpg','.svg')))):
  jobs.add(('ai-video-library',path))
 # Component manifests give original edit instructions
 if path.startswith('animations/components/') and path.endswith('/manifest.json'): jobs.add(('ai-video-library',path))
# Registry HTML and metadata; avoid any audio or video binaries.
for item in json.loads((p/'hyperframes/registry/registry.json').read_text(encoding='utf-8'))['items']:
 name=item['name']; typ=item['type'].split(':')[1]
 prefix='registry/'+typ+'s/'+name+'/'
 for path in (prefix+'registry-item.json',prefix+name+'.html',prefix+'demo.html',prefix+'index.html'):
  if path in trees['hyperframes']: jobs.add(('hyperframes',path))
# Two standalone packs have explicitly documented open provenance.
for item in json.loads((p/'hyper-motion/catalog.json').read_text(encoding='utf-8'))['items']:
 if item['name'] in ('thinking-orbs','spatial-type','camera','finish','page-turn','lens-wall'):
  for path in item['files']:
   full='components/'+item['name']+'/'+path
   if full in trees['hyper-motion']: jobs.add(('hyper-motion',full))
for name in ['metadata.cjs','catalog.json','samples.json','cards.json']:
 path='kit/source/lib/components/'+name
 if path in trees['hyper-motion']: jobs.add(('hyper-motion',path))
def get(job):
 k,f=job; q=p/k/f
 if q.exists(): return None
 q.parent.mkdir(parents=True,exist_ok=True)
 for n in range(3):
  try:
   url='https://raw.githubusercontent.com/'+r[k]['repository']+'/'+r[k]['revision']+'/'+f
   b=urlopen(Request(url,headers={'User-Agent':'Rota-Motion-Studio'}),timeout=35).read()
   q.write_bytes(b); return None
  except Exception as e: err=str(e); time.sleep(.3*(n+1))
 return {'source':k,'path':f,'error':err}
print('Downloading',len(jobs),'indexed files',flush=True)
errors=[]
with ThreadPoolExecutor(24) as pool:
 for i,e in enumerate(pool.map(get,sorted(jobs)),1):
  if e: errors.append(e)
  if i%100==0: print(i,'/',len(jobs),'errors',len(errors),flush=True)
(p/'download-report.json').write_text(json.dumps({'jobs':len(jobs),'errors':errors,'files':{k:sorted(f for src,f in jobs if src==k) for k in trees}},indent=2),encoding='utf-8')
for key in trees:
 r[key]['files']=sorted(set(r[key].get('files',[])) | set(index_paths[key]) | {f for src,f in jobs if src==key and (p/key/f).is_file()})
(p/'revisions.json').write_text(json.dumps(r,indent=2)+"\n",encoding='utf-8')
print('finished',len(errors))
