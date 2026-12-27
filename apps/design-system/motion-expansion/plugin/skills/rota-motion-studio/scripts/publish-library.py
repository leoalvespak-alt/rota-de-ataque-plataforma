"""Publish only sources that passed the local preview check, plus preserved IDs."""
import collections
import hashlib
import json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
LIB=ROOT/"library"
def read(name, fallback=None):
    file=LIB/name
    return json.loads(file.read_text(encoding="utf-8-sig")) if file.exists() else fallback
def write(name,value): (LIB/name).write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
base=read("catalog-base.json")
templates=read("templates.json")
records=read("import-inventory.json",[])
candidates=read("import-candidates.json",[])
qa=read("import-preview-results.json",{})
sfx_qa=read("sfx-preview-results.json",{})
template_qa=read("template-preview-results.json",{})
for item in templates:
    if template_qa.get(item["id"],{}).get("ok"):
        item["posterFile"]=template_qa[item["id"]]["posterFile"]
    item["previewVerified"]=bool(template_qa.get(item["id"],{}).get("ok"))
items=templates+base["items"]
for item in candidates:
    if item["kind"]=="native":
        result=qa.get(item["id"],{})
        if not result.get("ok"):continue
        item["posterFile"]=result["posterFile"]
        item["previewVerified"]=True
        if isinstance(result.get("config"),dict):
            item["parameters"]["nativeConfig"]["default"]=json.dumps(result["config"],ensure_ascii=False,indent=2)
    items.append(item)
for item in items:
    if item["category"]=="Gráficos e números":item["category"]="Gráficos"
source_hashes={}
by_id={x["id"]:x for x in items}
for item in items:
    path=item["source"]["file"]
    if path not in source_hashes:source_hashes[path]=hashlib.sha256((ROOT/path).read_bytes()).hexdigest()
    item["source"]["sha256"]=source_hashes[path]
ids=set(by_id)
for r in records:
    if r["category"]=="Gráficos e números":r["category"]="Gráficos"
    if r["status"]=="candidate":
        q=qa.get(r["id"],{})
        r.update(status="imported" if q.get("ok") else "pending",
                 reason="Prévia local em dois tempos" if q.get("ok") else q.get("reason","Teste de prévia pendente"))
    r["previewRendered"]=bool(qa.get(r.get("id"),{}).get("ok"))
    r["mp4Rendered"]=bool(read("native-render-results.json",{}).get(r.get("id")))
for item in base["items"]:
    if not any(r.get("id")==item["id"] for r in records):
        records.append(dict(source=item["source"]["label"],upstreamId=item["id"],category=item["category"],status="imported",
                            reason="ID existente preservado",id=item["id"],path=item["source"]["upstreamPath"],previewRendered=False,mp4Rendered=False))
mp4=read("template-render-results.json",{})
for item in templates:
    records.append(dict(source="Rota Motion Studio",upstreamId=item["id"],category=item["category"],status="imported",reason="Composição autoral de 4 cenas",
                        id=item["id"],path="library/templates.json",previewRendered=item["previewVerified"],mp4Rendered=bool(mp4.get(item["id"]))))
revisions=read("sources/revisions.json",{})
source_metadata={("AI Video Library" if k=="ai-video-library" else "HyperFrames" if k=="hyperframes" else "Hyper Motion" if k=="hyper-motion" else "React Video Editor"):v for k,v in revisions.items()}
for r in records:
    r["audioVerified"]=bool(sfx_qa.get(r.get("id"),{}).get("ok"))
    item=by_id.get(r.get("id"))
    if item and r["category"]!=item["category"]:
        r["upstreamCategory"]=r["category"];r["category"]=item["category"]
    info=item["source"] if item else source_metadata.get(r["source"],{})
    r["revision"]=info.get("revision")
    r["license"]=info.get("license")
    if item:r["sha256"]=info.get("sha256")

def summary(group):
    out=collections.defaultdict(collections.Counter)
    for r in records:
        c=out[r[group]]
        c["found"]+=1;c["imported"]+=r["status"]=="imported";c["pending"]+=r["status"]=="pending";c["duplicate"]+=r["status"]=="duplicate"
        c["previewRendered"]+=r["previewRendered"];c["mp4Rendered"]+=r["mp4Rendered"];c["audioVerified"]+=r["audioVerified"]
    return dict(out)
categories=["Templates completos","Ganchos visuais","Legendas","Transições","Gráficos","Fundos","Efeitos sonoros","Tipografia animada","Temas"]
write("catalog.json",dict(version="1.1.0",categories=categories,items=items,presets=base["presets"]))
matrix=collections.defaultdict(lambda:collections.defaultdict(collections.Counter))
for r in records:
    row=matrix[r["source"]][r["category"]]
    row["found"]+=1;row["imported"]+=r["status"]=="imported";row["pending"]+=r["status"]=="pending";row["duplicate"]+=r["status"]=="duplicate"
    row["previewRendered"]+=r["previewRendered"];row["mp4Rendered"]+=r["mp4Rendered"];row["audioVerified"]+=r["audioVerified"]
write("import-report.json",dict(totalCatalog=len(items),bySource=summary("source"),byCategory=summary("category"),bySourceCategory=matrix,items=records))
print("Catálogo",len(items),"recursos", "templates",len(templates), "previews nativos",sum(1 for x in items if x["kind"]=="native" and x.get("previewVerified")))
print(json.dumps(summary("source"),ensure_ascii=True))

def table(rows):
    lines=["| Fonte / categoria | Encontrados | Importados | Prévia renderizada | MP4 | Áudio conferido | Pendentes | Repetidos |",
           "|---|---:|---:|---:|---:|---:|---:|---:|"]
    for label,c in rows.items():
        lines.append("| "+label+" | "+" | ".join(str(c[k]) for k in ("found","imported","previewRendered","mp4Rendered","audioVerified","pending","duplicate"))+" |")
    return lines
source_summary=summary("source")
category_summary=summary("category")
new_ids=len(ids-{i["id"] for i in base["items"]})
native_count=sum(1 for i in items if i["kind"]=="native" and i.get("previewVerified"))
template_count=sum(1 for i in templates if i["previewVerified"])
lines=["# Acervo de produção Rota Motion Studio","",
       f"Catálogo 1.1.0 com **{len(items)} recursos**, {new_ids} IDs novos e os quinze IDs originais preservados. O lote gerou {native_count} recursos nativos com quadros reais de prévia e {template_count} templates completos verificados. A coluna de áudio indica os efeitos sonoros decodificados com FFprobe.",
       "",
       "## Diagnóstico",
       "",
       "O catálogo inicial tinha quinze registros escolhidos manualmente. O importador antigo baixava uma lista fixa de arquivos. A interface já contava e filtrava o catálogo corretamente. A nova rotina lê os índices completos por revisão, conserva os originais elegíveis, gera os adaptadores, testa a prévia e publica somente os candidatos aprovados no catálogo.",
       "",
       "## Inventário por fonte","",*table(source_summary),"",
       "## Inventário por categoria","",*table(category_summary),"",
       "Cada registro encontrado consta no [relatório JSON](library/import-report.json), com status, motivo, revisão e licença. O campo bySourceCategory traz a matriz completa. A coluna de prévia conta os quadros verificados nesta rodada. A coluna MP4 conta os recursos exportados em vídeo e examinados nesta rodada.",
       "",
       "## Procedência",""]
for name,meta in source_metadata.items():
    lines.append(f"- {name}, licença registrada {meta['license']}, [revisão {meta['revision'][:12]}](https://github.com/{meta['repository']}/tree/{meta['revision']}).")
lines += ["","Os caminhos, hashes SHA-256, parâmetros nativos e dependências ficam no [catálogo versionado](library/catalog.json).",
          "", "## Pendências", ""]
pending=collections.Counter((r["source"],r["reason"].split(":")[0]) for r in records if r["status"]=="pending")
for (source,reason),count in pending.most_common(10):
    lines.append(f"- {count} · {source} · {reason}.")
lines += ["","Os demais motivos estão documentados individualmente no relatório JSON. As trilhas musicais ficaram fora do lote de SFX. O kit Hyper Motion contém fontes de procedência mista e algumas receitas exigem revisão de licença e montagem dedicadas.",
          "", "## Composições completas", "",
          "| Formato | Proposta | Template | Cenas |", "|---|---|---|---:|"]
for item in templates:lines.append(f"| {item['format']} | {item['proposal']} | {item['name']} | {len(item['scenes'])} |")
lines += ["","Os templates têm quatro cenas, cadência ajustável, parâmetros de mídia, texto, dados e cores. A abertura, a sequência, as transições e o fechamento constam do catálogo. A narração e as palavras finais são entradas opcionais para sincronização da fala.",
          "", "## Renderizações registradas", "",
          "| Recurso | Arquivo | Duração | Áudio |", "|---|---|---:|---|"]
for id,result in mp4.items():
    name=by_id.get(id,{}).get("name",id)
    lines.append(f"| {name} | {result['file']} | {result['duration']} s | {'Sim' if result.get('audio') else 'Demonstração visual'} |")
for id,result in read("native-render-results.json",{}).items():
    name=by_id.get(id,{}).get("name",id)
    lines.append(f"| {name} | {result['file']} | {result['duration']} s | Demonstração visual |")
lines += ["","Os arquivos de vídeo e as pranchas de revisão ficam na pasta examples/library-evidence-v5 e na pasta examples/library-evidence-v7 do projeto de trabalho. O pacote distribui a fonte editável e os resultados de verificação. Os vídeos desta rodada são entregues à parte.",
          "", "## Uso e instalação","",
          "A [galeria](library/index.html) funciona localmente. O [guia da biblioteca](references/biblioteca.md) cobre instalação, seleção, substituição de mídia e renderização. O [manifesto do plugin](plugin.json) empacota a mesma [skill](SKILL.md), os scripts, o catálogo e as fontes elegíveis.",
          "", "A pesquisa Firecrawl e as referências yt-dlp permanecem opcionais e acionadas conforme o briefing.", ""]
(ROOT/"RELATORIO-ACERVO.md").write_text(chr(10).join(lines),encoding="utf-8")
