"""Audita objetos Git e licenças fixadas sem baixar mídia. Exige resultado de prévia local."""
import hashlib
import json
import re
import sys
from pathlib import Path, PurePosixPath
from urllib.request import Request, urlopen

APP = Path(__file__).resolve().parents[1]
BASE = APP / 'motion-release'
RELEASE_ID = json.loads((BASE / 'current.json').read_text(encoding='utf8'))['releaseId']
RELEASE = BASE / RELEASE_ID
CATALOG = json.loads((RELEASE / 'library/catalog.json').read_text(encoding='utf8'))
POLICIES = {
    'Aaryan6/ai-video-library': ('ai-video-library', 'MIT', 'README.md', 'covers the original code'),
    'heygen-com/hyperframes': ('hyperframes', 'Apache-2.0', 'LICENSE', 'Apache License'),
    'breslavsky/hyper-motion': ('hyper-motion', 'MIT', 'LICENSE', 'MIT License'),
    'reactvideoeditor/remotion-templates': ('remotion-templates', 'MIT', 'README.md', 'All templates in this repository are available under the MIT License'),
}

def fetch(url):
    with urlopen(Request(url, headers={'User-Agent': 'rota-motion-audit'}), timeout=40) as response:
        return response.read()

def blob_hash(data):
    return hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()

def main():
    if len(sys.argv) != 2:
        raise SystemExit('Informe preview-file-results.json gerado pelo teste local.')
    preview = json.loads(Path(sys.argv[1]).read_text(encoding='utf8'))
    if preview['releaseId'] != RELEASE_ID:
        raise ValueError('A evidencia pertence a outra release.')
    previews = {r['id']: r for r in preview['results']}
    trees, evidence, slugs = {}, {}, {}
    notices = APP / 'scripts/motion-preview/vendor/notices'
    for item in CATALOG['items']:
        source = item['source']
        repo, rev = source['repository'], source['revision']
        if repo == 'local' or repo in trees:
            continue
        slug, license_name, notice, marker = POLICIES[repo]
        tree = json.loads(fetch(f'https://api.github.com/repos/{repo}/git/trees/{rev}?recursive=1'))
        if tree.get('truncated'):
            raise ValueError(f'Arvore incompleta: {repo}')
        trees[repo] = {x['path']: x['sha'] for x in tree['tree'] if x['type'] == 'blob'}
        slugs[slug] = repo
        url = f'https://raw.githubusercontent.com/{repo}/{rev}/{notice}'
        notice_data = fetch(url)
        if marker.lower() not in notice_data.decode('utf8').lower() or blob_hash(notice_data) != trees[repo].get(notice):
            raise ValueError(f'Aviso divergente: {repo}')
        evidence[repo] = {'revision': rev, 'license': license_name, 'noticeUrl': url,
                          'noticeSha256': hashlib.sha256(notice_data).hexdigest()}
        folder = notices / slug
        folder.mkdir(parents=True, exist_ok=True)
        (folder / notice).write_bytes(notice_data)
        if notice != 'LICENSE' and 'LICENSE' in trees[repo]:
            license_data = fetch(f'https://raw.githubusercontent.com/{repo}/{rev}/LICENSE')
            if blob_hash(license_data) != trees[repo]['LICENSE']:
                raise ValueError(f'Licenca divergente: {repo}')
            (folder / 'LICENSE').write_bytes(license_data)
        if repo == 'heygen-com/hyperframes':
            credits = fetch(f'https://raw.githubusercontent.com/{repo}/{rev}/CREDITS.md')
            if blob_hash(credits) != trees[repo].get('CREDITS.md'):
                raise ValueError('Creditos divergentes.')
            evidence[repo]['creditsUrl'] = f'https://github.com/{repo}/blob/{rev}/CREDITS.md'
            (folder / 'CREDITS.md').write_bytes(credits)
    records = []
    cache = {}
    for item in CATALOG['items']:
        source = item['source']
        repo, rev = source['repository'], source['revision']
        checks = []
        for path in set([source['file'], item['renderFile'], item['previewFile'], *item.get('dependencies', [])]):
            if not path:
                continue
            parts = PurePosixPath(path).parts
            if len(parts) < 4 or parts[:2] != ('library', 'sources'):
                continue
            slug = parts[2]
            other = slugs.get(slug)
            # Os HTML rota-* sao adaptacoes locais; a origem original e verificada separadamente.
            if not other or PurePosixPath(path).name.startswith('rota-'):
                continue
            if path not in cache:
                data = (RELEASE / path).read_bytes()
                upstream_path = '/'.join(parts[3:])
                cache[path] = blob_hash(data) == trees[other].get(upstream_path)
            checks.append(cache[path])
        local_ok = hashlib.sha256((RELEASE / source['file']).read_bytes()).hexdigest() == source['sha256']
        git_ok = all(checks) and local_ok and (repo == 'local' or source['upstreamPath'] in trees[repo])
        preview_ok = item['renderer'] == 'ffmpeg' or bool(previews.get(item['id'], {}).get('passed'))
        reason = 'Licenca MIT do acervo original Rota; fontes com avisos separados.'
        rights = True
        if repo == 'Aaryan6/ai-video-library':
            reason = 'README e LICENSE fixados cobrem codigo, temas, SFX sintetizados e assets gerados; fontes de terceiros com avisos separados.'
            if item['renderer'] != 'ffmpeg' and b'data:' in (RELEASE / source['file']).read_bytes():
                rights = False
                reason += ' Conteudo incorporado aguarda revisao de origem.'
        elif repo == 'heygen-com/hyperframes':
            reason = 'Apache-2.0 cobre o codigo; referencias e componentes externos exigem revisao individual.'
            text = (RELEASE / source['file']).read_text(encoding='utf8', errors='ignore')
            urls = re.findall(r'https?://[^\s"\x27<>`]+', text)
            external = [u for u in urls if not any(x in u for x in ('w3.org', 'cdn.jsdelivr.net/npm/gsap@3.14.2/dist/'))]
            rights = not external and 'data:' not in text
            if rights:
                reason = 'Codigo do registro sob Apache-2.0; sem referencia externa adicional no arquivo de origem. Preservar CREDITS.'
        elif repo == 'breslavsky/hyper-motion':
            rights = False
            reason = 'MIT cobre codigo proprio; SOURCE.json e componentes vendorizados exigem revisao de avisos por dependencia.'
        elif repo == 'reactvideoeditor/remotion-templates':
            rights = False
            reason = 'README declara MIT; execucao Remotion no servico aguarda confirmacao da licenca aplicavel.'
        if not git_ok:
            rights = False
            reason += ' Arquivo ou dependencia diverge da origem fixada.'
        if rights and not preview_ok:
            reason += ' Previa automatica falhou ou nao foi verificada.'
        records.append({'id': item['id'], 'source': repo, 'revision': rev, 'category': item['category'],
            'sourceUrl': 'local:rota-motion-studio@1.4.0' if repo == 'local' else f'https://github.com/{repo}/blob/{rev}/{source["upstreamPath"]}',
            'sourceSha256': source['sha256'], 'license': source['license'], 'gitVerified': git_ok,
            'previewAutomated': preview_ok if item['renderer'] != 'ffmpeg' else None,
            'decision': 'allow' if rights and git_ok and preview_ok else 'pending', 'reason': reason})
    report = {'releaseId': RELEASE_ID, 'catalogVersion': CATALOG['version'],
              'catalogSha256': hashlib.sha256((RELEASE / 'library/catalog.json').read_bytes()).hexdigest(),
              'method': 'Git blobs fixados, avisos de origem e teste Chromium file://; revisao visual por amostra',
              'evidence': evidence, 'items': records}
    (APP / 'motion-publication-audit.json').write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print('Itens:', len(records), 'Liberados:', sum(r['decision'] == 'allow' for r in records))

if __name__ == '__main__':
    main()
