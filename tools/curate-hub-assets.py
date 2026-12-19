"""Local-only, bounded CC0 asset acquisition for the arrival hub and cinema.

No Blender/Unreal dependency. Produces self-contained 1k GLBs and provenance
receipts for private review; never publishes or grants catalog admission.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import tempfile
from urllib.parse import urlparse
from urllib.request import Request, urlopen

USER_AGENT = 'KindUniverseAssetIntake/1.0 (https://github.com/silasfelinus/holodeck; private room curation)'
LICENSE = 'https://polyhaven.com/license'
ASSETS = {
    'fern_02': 'Entry atrium planting',
    'potted_plant_02': 'Cinema lounge planting',
    'painted_wooden_bench': 'Arrival hub seating',
    'planter_pot_clay': 'Atrium and cinema furnishings',
}
LIMIT = 20 * 1024 * 1024


def fetch(url, host, limit):
    parsed = urlparse(url)
    if parsed.scheme != 'https' or parsed.netloc != host:
        raise ValueError('Unexpected source URL')
    with urlopen(Request(url, headers={'User-Agent': USER_AGENT}), timeout=30) as response:
        final = urlparse(response.geturl())
        if final.scheme != 'https' or final.netloc != host:
            raise ValueError('Unexpected redirected source')
        data = response.read(limit + 1)
    if len(data) > limit:
        raise ValueError('Source exceeds byte budget')
    return data


def fetch_file(meta):
    size = meta['size']
    if not isinstance(size, int) or not 0 < size <= LIMIT:
        raise ValueError('Invalid advertised file size')
    data = fetch(meta['url'], 'dl.polyhaven.org', size)
    if len(data) != size or hashlib.md5(data).hexdigest() != meta['md5']:
        raise ValueError('Source digest or size mismatch')
    return data


def align(data, pad=b'\x00'):
    return data + pad * (-len(data) % 4)


def make_glb(model, files):
    # Poly Haven GLTFs have one geometry buffer and external image files.
    # Fail closed for other layouts, rather than guessing at dependencies.
    doc = json.loads(model)
    buffers = doc['buffers']
    if len(buffers) != 1 or buffers[0]['uri'] not in files:
        raise ValueError('Expected one verified external geometry buffer')
    binary = align(files[buffers[0]['uri']])
    if len(files[buffers[0]['uri']]) != buffers[0]['byteLength']:
        raise ValueError('Geometry buffer length mismatch')
    views = doc.setdefault('bufferViews', [])
    for image in doc.get('images', []):
        uri = image.pop('uri')
        data = files[uri]
        if data.startswith(b'\xff\xd8\xff'):
            mime = 'image/jpeg'
        elif data.startswith(b'\x89PNG\r\n\x1a\n'):
            mime = 'image/png'
        else:
            raise ValueError('Unsupported image bytes')
        image['bufferView'] = len(views)
        image['mimeType'] = mime
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data)})
        binary += align(data)
    doc['buffers'] = [{'byteLength': len(binary)}]
    payload = align(json.dumps(doc, separators=(',', ':')).encode(), b' ')
    result = struct.pack('<4sII', b'glTF', 2, 28 + len(payload) + len(binary))
    return result + struct.pack('<I4s', len(payload), b'JSON') + payload + struct.pack('<I4s', len(binary), b'BIN\x00') + binary


def acquire(asset, output):
    meta = json.loads(fetch(f'https://api.polyhaven.com/files/{asset}', 'api.polyhaven.com', LIMIT))
    model = meta['gltf']['1k']['gltf']
    includes = model['include']
    if len(includes) > 12 or model['size'] + sum(m['size'] for m in includes.values()) > LIMIT:
        raise ValueError('Asset exceeds acquisition budget')
    dependencies = {name: fetch_file(info) for name, info in includes.items()}
    glb = make_glb(fetch_file(model), dependencies)
    sha = hashlib.sha256(glb).hexdigest()
    receipt = {
        'asset': asset, 'purpose': ASSETS[asset], 'source': f'https://polyhaven.com/a/{asset}',
        'license': 'CC0-1.0', 'licenseEvidence': LICENSE, 'sourceProvider': 'Poly Haven',
        'resolution': '1k', 'sha256': sha, 'bytes': len(glb), 'catalogApproved': False,
        'sourceFiles': {model['url']: model['md5'], **{m['url']: m['md5'] for m in includes.values()}},
    }
    target = output / asset
    if target.exists():
        if target.is_symlink() or (target / 'model.glb').is_symlink() or (target / 'receipt.json').is_symlink():
            raise ValueError('Existing path is a symlink')
        if (target / 'model.glb').read_bytes() != glb or json.loads((target / 'receipt.json').read_text()) != receipt:
            raise ValueError('Existing candidate differs; choose a fresh output directory')
        return receipt
    with tempfile.TemporaryDirectory(dir=output) as staging:
        folder = Path(staging) / asset
        folder.mkdir()
        (folder / 'model.glb').write_bytes(glb)
        (folder / 'receipt.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')
        folder.rename(target)
    return receipt


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path, help='Private candidate storage outside Git')
    parser.add_argument('--asset', action='append', choices=ASSETS, help='Subset; default is the four curated assets')
    args = parser.parse_args()
    output = args.out.resolve()
    if any((parent / '.git').exists() for parent in (output, *output.parents)):
        raise ValueError('Candidate output must be outside a Git checkout')
    output.mkdir(parents=True, exist_ok=True)
    for asset in dict.fromkeys(args.asset or ASSETS):
        print(json.dumps(acquire(asset, output)), flush=True)


if __name__ == '__main__':
    main()
