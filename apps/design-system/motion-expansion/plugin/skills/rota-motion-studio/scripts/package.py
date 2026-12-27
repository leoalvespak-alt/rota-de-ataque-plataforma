"""Build and check a portable Rota Motion Studio ZIP."""
import argparse
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
EXCLUDED = {"node_modules", "__pycache__", "work", "library-evidence"}


def collect():
    roots = [ROOT]
    while roots:
        current = roots.pop()
        for item in current.iterdir():
            if item.name.startswith((".", "library-evidence-", "cut-caption-audit")) or item.is_symlink() or item.name in EXCLUDED:
                continue
            if hasattr(item, "is_junction") and item.is_junction():
                continue
            if item.is_dir():
                roots.append(item)
            elif item.is_file():
                if "evidence" in item.relative_to(ROOT).parts and re.fullmatch(
                    r"(frame-\d+|key-[\d.]+)\.png", item.name
                ):
                    continue
                yield item.relative_to(ROOT)


def package(destination, plugin=False):
    paths = set(collect())
    catalog = json.loads((ROOT / "library/catalog.json").read_text(encoding="utf-8"))
    source_paths = {Path(path) for item in catalog["items"]
                    for path in [item["source"]["file"], item["previewFile"], item["renderFile"], *item.get("dependencies", [])]}
    # Keep pinned indexes, notices, and the resources referenced by the published
    # catalog. Pending sources are fetched by the batch importer when requested.
    keep_names = {"README.md", "LICENSE", "NOTICE", "SOURCE.json", "revisions.json",
                  "tree-index.json", "catalog.json", "registry.json", "catalog-index.json",
                  "download-report.json", "SCENES.md", "USAGE.md"}
    paths = {path for path in paths
             if not (path.parts[:2] == ("library", "native-runtime") and path.suffix == ".js")
             and (path.parts[:2] != ("library", "sources") or path in source_paths
                  or path.name in keep_names
                  or (path.parts[:4] == ("library", "sources", "ai-video-library", "assets")
                      and path.suffix.lower() in {".png", ".svg", ".webp", ".jpg"}))}

    required = {"SKILL.md", "README.md", "LICENSE", "THIRD-PARTY-NOTICES.md",
                "RELATORIO.md", "package.json", "package-lock.json",
                "engines/remotion/package-lock.json", "plugin.json", "library/catalog.json",
                "library/catalog-data.js", "library/index.html", "library/typewriter.js",
                "scripts/library.mjs", "scripts/import-library.py", "engines/remotion/library.jsx",
                "library/templates.json", "library/template-scene.js", "library/native-scene.js",
                "library/import-report.json", "scripts/fetch-library-batch.py", "scripts/import-acervo.py",
                "scripts/import-hm-kits.py", "scripts/check-native-previews.mjs", "scripts/publish-library.py"}
    required.update(f"examples/rendered/{name}.mp4" for name in
                    ("tide", "dial", "wave", "audit", "remotion-smoke"))
    missing = {path for path in required if Path(path) not in paths}
    if missing:
        raise ValueError("Arquivos ausentes: " + ", ".join(sorted(missing)))
    missing_catalog = {path for path in source_paths if path not in paths
                       and path.parts[:2] != ("library", "native-runtime")}
    if missing_catalog:
        raise ValueError("Arquivos do catálogo ausentes: " + ", ".join(map(str,sorted(missing_catalog))))
    for directory in (ROOT, ROOT / "engines/remotion"):
        config = json.loads((directory / "package.json").read_text(encoding="utf-8"))
        lock = json.loads((directory / "package-lock.json").read_text(encoding="utf-8"))
        packages = lock["packages"]
        if packages[""].get("dependencies") != config.get("dependencies"):
            raise ValueError(f"Lockfile fora de sincronia em {directory}.")
        for name, package_info in packages.items():
            if name and (not name.startswith("node_modules/") or package_info.get("link")
                         or str(package_info.get("resolved", "")).startswith("file:")):
                raise ValueError(f"Lockfile contém caminho local ou link: {name}")
    for source in sorted(path for path in paths if path.suffix == ".md"):
        if source.parts[:2] == ("library", "sources"):
            continue  # Upstream README links refer to upstream repositories, which are pinned separately.
        content = (ROOT / source).read_text(encoding="utf-8-sig")
        for link in re.findall(r"\]\(([^ )]+)\)", content):
            target = link.split("#", 1)[0]
            if not target or re.match(r"^[a-z]+:", target):
                continue
            resolved = (ROOT / source.parent / target).resolve().relative_to(ROOT)
            if resolved not in paths and not any(resolved in path.parents for path in paths):
                raise ValueError(f"Link sem destino no pacote: {source} → {target}")
    with zipfile.ZipFile(destination, "x", zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        if plugin:
            manifest = json.loads((ROOT / "plugin.json").read_text(encoding="utf-8"))
            interface = manifest["extensions"]["com.openai"]["interface"]
            codex = {"name": manifest["name"], "version": manifest["version"],
                     "description": manifest["description"], "author": manifest["author"],
                     "skills": "./skills", "interface": interface}
            archive.write(ROOT / "plugin.json", "plugin.json")
            archive.writestr(".codex-plugin/plugin.json", json.dumps(codex, ensure_ascii=False, indent=2))
        for path in sorted(paths):
            prefix = Path("skills") / ROOT.name if plugin else Path(ROOT.name)
            archive.write(ROOT / path, (prefix / path).as_posix())
    with zipfile.ZipFile(destination) as archive:
        if archive.testzip():
            raise ValueError("Falha na validação CRC do ZIP.")
        print(f"{destination} | {len(archive.namelist())} arquivos | CRC OK")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    cli.add_argument("output", type=Path, nargs="?",
                     default=ROOT.parent / f"{ROOT.name}-{version}.zip")
    cli.add_argument("--plugin", action="store_true", help="Inclui os manifestos do plugin e a skill canônica em skills/.")
    try:
        args = cli.parse_args()
        package(args.output, args.plugin)
    except (ValueError, OSError) as exc:
        cli.exit(2, f"{exc}\n")
