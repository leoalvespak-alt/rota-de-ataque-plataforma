"""Validate a film manifest and the evidence ledger."""
import argparse
from itertools import combinations
import json
import math
from pathlib import Path

MODES = "social editorial publicidade produto educacao cinema tipografia interface edicao auditoria".split()


def number(value):
    return isinstance(value, (int, float)) and type(value) is not bool and math.isfinite(value)


def filled(value):
    return isinstance(value, str) and bool(value.strip())


def check_framing(plan, duration):
    """Check declared keyframe geometry in source pixels."""
    errors = []
    width, height = plan["width"], plan["height"]
    left, top, right, bottom = plan.get("safeInsets", [0, 0, 0, 0])
    if (not all(number(value) and value >= 0 for value in (left, top, right, bottom))
            or left + right >= width or top + bottom >= height):
        return ["safeInsets inválidas."]
    for sample in plan.get("framingChecks", []):
        time = sample["time"]
        if not number(time) or not 0 <= time < duration:
            errors.append(f"Quadro de enquadramento fora do vídeo: {time}")
        boxes = []
        for box in sample["boxes"]:
            x, y, w, h = box["rect"]
            if not all(map(number, (x, y, w, h))) or w <= 0 or h <= 0:
                errors.append(f"Retângulo inválido em {time}: {box['id']}")
                continue
            if box.get("safe", True) and (x < left or y < top or x + w > width - right
                                          or y + h > height - bottom):
                errors.append(f"Elemento fora da margem em {time}: {box['id']}")
            boxes.append((box["id"], box.get("collisionGroup"), (x, y, x + w, y + h)))
        for (a, group_a, ra), (b, group_b, rb) in combinations(boxes, 2):
            if (group_a and group_a == group_b and max(ra[0], rb[0]) < min(ra[2], rb[2])
                    and max(ra[1], rb[1]) < min(ra[3], rb[3])):
                errors.append(f"Sobreposição em {time}: {a} / {b}")
    return errors


def check(plan):
    errors = []
    if not filled(plan.get("title")) or plan.get("mode") not in MODES:
        errors.append("Informe title e mode válidos.")
    if plan.get("flow") not in {"autonomo", "dirigido"}:
        errors.append("Informe flow.")
    for key in ("width", "height"):
        value = plan.get(key)
        if type(value) is not int or value <= 0 or value % 2:
            errors.append(f"{key} precisa ser um inteiro positivo par.")
    fps = plan.get("fps")
    duration = plan.get("duration")
    if not number(fps) or fps <= 0 or not number(duration) or duration <= 0:
        return errors + ["FPS e duração precisam ser positivos e finitos."]
    if abs(duration * fps - round(duration * fps)) > 1e-5:
        errors.append("Duração precisa corresponder a um número inteiro de frames.")
    ids = set()
    cursor = 0
    for scene in plan.get("scenes", []):
        name = scene.get("id")
        if not filled(name) or name in ids or not filled(scene.get("intent")):
            errors.append(f"Cena {name}: ID duplicado/ausente ou intenção ausente.")
        ids.add(name)
        start, end = scene.get("start"), scene.get("end")
        if not number(start) or not number(end) or end <= start or abs(start - cursor) > 1e-6:
            errors.append(f"Cena {name}: intervalo inválido ou descontínuo.")
        else:
            if any(abs(t * fps - round(t * fps)) > 1e-5 for t in (start, end)):
                errors.append(f"Cena {name}: limite fora da grade de frames.")
            cursor = end
    if abs(cursor - duration) > 1e-6:
        errors.append("Cenas precisam cobrir a duração.")
    for asset in plan.get("assets", []):
        if any(not filled(asset.get(key)) for key in ("path", "source", "rights")):
            errors.append("Asset sem caminho, fonte ou direitos.")
    if "brief" in plan and not isinstance(plan["brief"], dict):
        errors.append("Formato inválido de brief.")
    if "references" in plan and not isinstance(plan["references"], list):
        errors.append("Formato inválido de references.")
    if plan.get("flow") == "dirigido" and "approvals" in plan:
        stages = {"conceito", "storyboard", "previa"}
        for approval in plan["approvals"]:
            if (approval.get("stage") not in stages
                    or any(not filled(approval.get(key)) for key in ("version", "decision", "evidence"))):
                errors.append("Aprovação dirigida sem etapa, versão, decisão ou evidência válida.")
    return errors or check_framing(plan, duration)


def gate(plan, ledger):
    errors = check(plan)
    if errors:
        return errors
    visual = ledger.get("visual", {})
    evidence = visual.get("evidence")
    if (not filled(visual.get("reviewer")) or not isinstance(evidence, list)
            or not evidence or not all(map(filled, evidence))):
        errors.append("Revisão visual precisa de autor e evidência.")
    if visual.get("independent") is not True and not filled(visual.get("independent_unavailable")):
        errors.append("Registre parecer independente ou sua indisponibilidade.")
    if plan["flow"] == "dirigido":
        decisions = {item["stage"]: item["decision"] for item in plan.get("approvals", [])}
        if any(decisions.get(stage) != "aprovado" for stage in ("conceito", "storyboard", "previa")):
            errors.append("O fluxo dirigido exige as três aprovações registradas.")
    scenes = {scene["id"]: scene for scene in plan["scenes"]}
    for finding in ledger.get("findings", []):
        scene = scenes.get(finding.get("scene"), {})
        time = finding.get("time")
        if not scene or not number(time) or not scene["start"] <= time < scene["end"]:
            errors.append(f"Achado fora da cena: {finding.get('scene')} @ {time}")
        severity = finding.get("severity")
        status = finding.get("status")
        if severity not in {"impeditivo", "material", "polimento"} or status not in {"open", "fixed"}:
            errors.append(f"Classificação inválida em {time}")
        if any(not filled(finding.get(key)) for key in ("evidence", "cause")):
            errors.append(f"Achado sem causa ou evidência em {time}")
        if status == "fixed" and any(not filled(finding.get(key)) for key in ("change", "retest")):
            errors.append(f"Correção sem mudança ou reteste em {time}")
        if severity in {"impeditivo", "material"} and status != "fixed":
            errors.append(f"Achado bloqueante ainda aberto em {time}")
    return errors


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("command", choices=("check", "gate"))
    cli.add_argument("plan", type=Path)
    cli.add_argument("ledger", type=Path, nargs="?")
    args = cli.parse_args()
    if args.command == "gate" and not args.ledger:
        cli.error("gate exige o JSON do ledger")
    try:
        plan = json.loads(args.plan.read_text(encoding="utf-8-sig"))
        errors = (gate(plan, json.loads(args.ledger.read_text(encoding="utf-8-sig")))
                  if args.command == "gate" else check(plan))
    except (ValueError, OSError, TypeError, AttributeError, KeyError) as exc:
        cli.exit(2, f"JSON ou estrutura inválida: {exc}\n")
    print("\n".join(errors) if errors else "Contrato e evidências declaradas válidos.")
    return bool(errors)


if __name__ == "__main__":
    raise SystemExit(main())
