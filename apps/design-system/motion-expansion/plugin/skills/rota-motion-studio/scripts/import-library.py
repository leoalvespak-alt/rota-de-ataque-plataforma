"""Refresh the indexed source catalog, validate previews, and publish the gallery."""
import argparse
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]

def run(*args):
    subprocess.run(args, cwd=ROOT, check=True)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--offline", action="store_true", help="Reutiliza arquivos de origem já baixados")
    args = parser.parse_args()
    if not args.offline:
        run(sys.executable, "scripts/fetch-library-batch.py")
    run(sys.executable, "scripts/make-templates.py")
    run(sys.executable, "scripts/import-acervo.py")
    run(sys.executable, "scripts/import-hm-kits.py")
    run("node", "scripts/check-native-previews.mjs")
    run(sys.executable, "scripts/publish-library.py")
    run("node", "scripts/library.mjs", "build")
    run("node", "scripts/library.mjs", "check-catalog")
