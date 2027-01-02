"""The list Holodeck checks a set against. python manifest.py <folder of the set>"""
import hashlib
import json
import os
import sys

folder = sys.argv[1].rstrip('/')
files = [{'file': f, 'bytes': os.path.getsize(f'{folder}/{f}'), 'sha256': hashlib.sha256(open(f'{folder}/{f}', 'rb').read()).hexdigest()} for f in sorted(os.listdir(folder)) if f.endswith('.glb')]
open(f'{folder}/manifest.json', 'w').write(json.dumps({'version': 1, 'sets': {os.path.basename(folder): files}}, indent=2) + '\n')
print(len(files), 'files', sum(f['bytes'] for f in files), 'bytes')
