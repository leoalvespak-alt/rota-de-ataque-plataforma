"""Check local prerequisites for audit or rendering."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def version(program, option):
    executable = shutil.which(program)
    if not executable:
        return None
    result = subprocess.run([executable, option], capture_output=True, text=True,
                            encoding="utf-8", errors="replace", timeout=15, check=False)
    if result.returncode or not result.stdout.splitlines():
        return None
    return result.stdout.splitlines()[0]


def doctor(engine):
    tools = {name: version(name, "-version") for name in ("ffmpeg", "ffprobe")}
    errors = [f"{name} ausente ou fora do PATH." for name, result in tools.items() if not result]
    if sys.version_info < (3, 10):
        errors.append("Python 3.10 ou posterior é necessário.")
    if engine != "audit":
        tools["node"] = version("node", "--version")
        numbers = re.match(r"v(\d+)\.(\d+)\.(\d+)", tools["node"] or "")
        if not numbers or tuple(map(int, numbers.groups())) < (22, 19, 0):
            errors.append("Node 22.19.0 ou posterior é necessário.")
        folder = ROOT if engine == "hyperframes" else ROOT / "engines/remotion"
        dependencies = json.loads((folder / "package.json").read_text(encoding="utf-8"))
        runtime = Path(os.environ.get("ROTA_MOTION_RUNTIME", folder))
        for name, expected in dependencies["dependencies"].items():
            metadata = runtime / "node_modules" / name / "package.json"
            try:
                installed = json.loads(metadata.read_text(encoding="utf-8"))["version"]
            except FileNotFoundError:
                installed = "ausente"
            if installed != expected:
                errors.append(f"{name} {installed}, versão esperada {expected}. Confira {runtime}.")
    return {"engine": engine, "tools": tools, "errors": errors}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("engine", choices=("audit", "hyperframes", "remotion"), default="audit", nargs="?")
    report = doctor(cli.parse_args().engine)
    print(json.dumps(report, ensure_ascii=False, indent=2))
    raise SystemExit(bool(report["errors"]))
