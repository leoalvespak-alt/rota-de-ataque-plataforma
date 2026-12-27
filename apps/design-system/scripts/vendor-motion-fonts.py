"""Obtém somente fontes com licença OFL verificada, fixadas por revisão e hash."""
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent / 'motion-preview' / 'vendor' / 'ai-fonts'
REPO = 'Aaryan6/ai-video-library'
REV = 'e433443b2a048e624c53441867b5652064d5c8d0'
FAMILIES = {
    'Jersey10.ttf': 'jersey10', 'JetBrainsMono-500.woff2': 'jetbrainsmono',
    'anton-regular.woff2': 'anton', 'bowlby-one.woff2': 'bowlbyone',
    'comic-neue-700-italic.woff2': 'comicneue', 'courier-prime-latin-700-normal.woff2': 'courierprime',
    'geist-latin-var.woff2': 'geist', 'instrument-serif-italic.woff2': 'instrumentserif',
    'inter-latin-600-italic.woff2': 'inter', 'inter-latin-700-italic.woff2': 'inter',
    'inter-latin-var.woff2': 'inter', 'inter-tight-latin-var.woff2': 'intertight',
    'libre-caslon-condensed-700.woff2': 'librecasloncondensed', 'oswald-700.woff2': 'oswald',
    'permanent-marker-latin-400.woff2': 'permanentmarker', 'playfair-display-latin-var.woff2': 'playfairdisplay',
    'poppins-latin-600-normal.woff2': 'poppins', 'poppins-latin-800-normal.woff2': 'poppins',
    'poppins-medium.ttf': 'poppins', 'schibsted-grotesk-latin-var.woff2': 'schibstedgrotesk',
}

def get(url):
    with urlopen(Request(url, headers={'User-Agent': 'rota-motion-audit'}), timeout=30) as response:
        return response.read()

def main():
    tree = json.loads(get(f'https://api.github.com/repos/{REPO}/git/trees/{REV}?recursive=1'))
    blobs = {entry['path']: entry['sha'] for entry in tree['tree'] if entry['type'] == 'blob'}
    google_rev = json.loads(get('https://api.github.com/repos/google/fonts/commits/main'))['sha']
    ROOT.mkdir(parents=True, exist_ok=True)
    records = []
    for name, family in FAMILIES.items():
        apache = family == 'permanentmarker'
        license_path = f'apache/{family}/LICENSE.txt' if apache else f'ofl/{family}/OFL.txt'
        license_url = f'https://raw.githubusercontent.com/google/fonts/{google_rev}/{license_path}'
        license_data = get(license_url)
        if (b'Apache License' if apache else b'SIL OPEN FONT LICENSE') not in license_data:
            raise ValueError(f'Licenca inesperada: {family}')
        path = f'assets/fonts/{name}'
        data = get(f'https://raw.githubusercontent.com/{REPO}/{REV}/{path}')
        blob = hashlib.sha1(b'blob ' + str(len(data)).encode() + b'\0' + data).hexdigest()
        if blob != blobs[path]:
            raise ValueError(f'Hash Git divergente: {name}')
        (ROOT / name).write_bytes(data)
        license_file = f'{family}-LICENSE.txt' if apache else f'{family}-OFL.txt'
        (ROOT / license_file).write_bytes(license_data)
        records.append({'file': name, 'source': f'https://github.com/{REPO}/blob/{REV}/{path}',
                        'gitBlob': blob, 'sha256': hashlib.sha256(data).hexdigest(),
                        'license': 'Apache-2.0' if apache else 'OFL-1.1', 'licenseUrl': license_url, 'licenseFile': license_file})
    (ROOT / 'manifest.json').write_text(json.dumps(records, indent=2) + '\n', encoding='utf8')

if __name__ == '__main__':
    main()
