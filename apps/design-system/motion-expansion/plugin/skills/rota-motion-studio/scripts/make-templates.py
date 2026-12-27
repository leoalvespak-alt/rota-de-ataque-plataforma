"""Canonical authored template scenes and editable fields."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LIB = ROOT / "library"
def string(label, default, max_length=120):
    return dict(type="string", label=label, default=default, maxLength=max_length)
def media(label, accept=None):
    rule=dict(type="media", label=label, default="")
    if accept:rule["accept"]=accept
    return rule

# Each recipe is an entire film. Titles, body and spoken-line demo captions are separate fields.
RECIPES = [
("urgente-plantao","Plantão de concurso","Notícia urgente","Plantão","dark",[
 ("broadcast","Plantão","EDITAL PUBLICADO","Concurso Alfa • publicação de exemplo","Saiu o edital do concurso Alfa."),
 ("numbers","Dados essenciais","120 VAGAS","R$ 8.400 • nível superior","Confira as vagas e a remuneração."),
 ("ticker","Prazo","INSCRIÇÕES","12 a 28 de março • datas fictícias","Anote o período de inscrição."),
 ("closing","Encerramento","LEIA O EDITAL","Salve para consultar depois.","Confira o documento completo.")]),
("urgente-mancha","Edição extra","Notícia urgente","Editorial","paper",[
 ("headline","Manchete","ACABA DE SAIR","Edição extra • Concurso Beta","O edital de exemplo acabou de sair."),
 ("document","Prova documental","PUBLICAÇÃO OFICIAL","Abertura de concurso • trecho ilustrativo","Veja onde começa o documento."),
 ("split","Resumo","80 VAGAS","2 ETAPAS","Anote os dois dados principais."),
 ("closing","Encerramento","CONFIRA OS PRAZOS","Salve esta notícia.","Confira os prazos completos.")]),
("edital-lupa","Edital sob a lupa","Análise de edital","Investigação","paper",[
 ("headline","Gancho","ATENÇÃO AO ITEM 4","Requisito de exemplo","Este item merece atenção."),
 ("document","Documento grifado","4.2 REQUISITOS","Escolaridade • documentação • prazo","Leia o requisito com cuidado."),
 ("quote","Leitura do trecho","COMPROVAÇÃO NA POSSE","Trecho inventado para demonstração","Observe o momento da comprovação."),
 ("closing","Encerramento","MARQUE O TRECHO","Volte ao edital original.","Verifique no edital oficial.")]),
("edital-dossie","Dossiê do edital","Análise de edital","Dossiê","dark",[
 ("archive","Contexto","O QUE MUDOU?","Edição ilustrativa • versão 02","Vamos conferir a mudança."),
 ("document-dark","Recorte e zoom","ITEM 7.1","Provas e etapas • exemplo fictício","O documento traz esta condição."),
 ("steps","Implicações","LEIA • COMPARE • ANOTE","Três passos para revisar o trecho.","Separe os pontos que afetam sua prova."),
 ("closing","Encerramento","GUARDE A FONTE","Consulte a versão oficial.","Guarde a fonte e a data.")]),
("comparativo-duelo","Dois concursos, lado a lado","Comparação","Duelo","dark",[
 ("split","Abertura","CONCURSO ALFA","CONCURSO BETA","Qual deles se encaixa no seu objetivo?"),
 ("numbers","Vagas","120 × 80","Vagas ilustrativas","Compare o número de vagas."),
 ("bars","Remuneração","R$ 8.400 × R$ 6.200","Valores fictícios","Observe também a remuneração."),
 ("closing","Encerramento","COMPARE OS EDITAIS","Escolha com base nos requisitos.","A decisão depende dos requisitos.")]),
("comparativo-ficha","Ficha comparativa","Comparação","Ficha","paper",[
 ("headline","Gancho","QUAL É SUA ROTA?","Duas seleções fictícias","Vamos comparar as duas opções."),
 ("table","Ficha de critérios","ALFA × BETA","Escolaridade e etapas","Veja os critérios lado a lado."),
 ("split","Critério decisivo","2 ETAPAS","3 ETAPAS","Considere sua disponibilidade."),
 ("closing","Encerramento","DEFINA A PRIORIDADE","Leia ambos os documentos.","Defina sua prioridade com os editais.")]),
("apresentador-painel","Apresentador com painel de dados","Apresentador e gráficos","Painel","dark",[
 ("presenter","Título atrás do apresentador","120 VAGAS","Concurso de exemplo","Vamos entender estes números."),
 ("bars","Gráfico de barras","DISTRIBUIÇÃO","Dados simulados por área","Esta é a distribuição ilustrativa."),
 ("numbers","Número em foco","R$ 8.400","Remuneração de exemplo","Confira o valor ilustrativo."),
 ("closing","Encerramento","CONFIRA OS DADOS","Salve o vídeo.","Confira os dados na fonte.")]),
("apresentador-estudio","Estúdio analítico","Apresentador e gráficos","Estúdio","paper",[
 ("presenter","Introdução","ENTENDA OS DADOS","Painel editorial","Hoje vamos ler os dados."),
 ("dashboard","Painel de indicadores","3 INDICADORES","Exemplo de análise","Estes são os três indicadores."),
 ("quote","Síntese","FOCO NO REQUISITO","Uma conclusão ilustrativa","O requisito orienta a decisão."),
 ("closing","Encerramento","REVISE SUA ESTRATÉGIA","Guarde esta análise.","Revise sua estratégia com os dados.")]),
("doc-cronologia","Cronologia de uma seleção","Mini-documentário","Arquivo","dark",[
 ("archive","Abertura","ANTES DO EDITAL","Linha do tempo de exemplo","Toda seleção tem uma história."),
 ("timeline","Cronologia","DA AUTORIZAÇÃO À PROVA","Marcos fictícios: autorização, edital, prova","Veja os marcos da sequência."),
 ("document-dark","Documento","O MARCO PRINCIPAL","Trecho ilustrativo de publicação","A publicação define os próximos passos."),
 ("closing","Encerramento","ACOMPANHE OS MARCOS","Guarde a cronologia.","Acompanhe os marcos oficiais.")]),
("doc-reportagem","Reportagem curta","Mini-documentário","Reportagem","paper",[
 ("headline","Abertura","A JORNADA DA VAGA","Reportagem fictícia","O caminho começa com uma oportunidade."),
 ("archive","Contexto visual","O CONTEXTO","Imagem ou gravação de apoio","O contexto ajuda a entender o processo."),
 ("timeline","Desdobramento","TRÊS MOMENTOS","Planejamento • seleção • resultado","Há três momentos importantes."),
 ("closing","Encerramento","O PRÓXIMO PASSO","Consulte as fontes.","Acompanhe o próximo passo.")]),
("plataforma-tour","Tour guiado da plataforma","Demonstração de plataforma","Tour","dark",[
 ("headline","Gancho","SEU ESTUDO EM UM LUGAR","Interface fictícia de demonstração","Veja como organizar os estudos."),
 ("screen","Visão geral","PAINEL DE ESTUDOS","Substitua pela gravação da plataforma","Comece pelo painel."),
 ("steps","Demonstração guiada","ESCOLHA • PRATIQUE • REVISE","Exemplo de percurso","Escolha, pratique e revise."),
 ("closing","Encerramento","COMECE A MISSÃO","Acesse a plataforma.","Comece sua próxima missão.")]),
("plataforma-fluxo","Fluxo de estudo em movimento","Demonstração de plataforma","Fluxo","paper",[
 ("split","Antes e depois","ESTUDO SOLTO","ROTINA GUIADA","Veja a diferença de organização."),
 ("screen-light","Tela em destaque","ABRA SUA TRILHA","Tela fictícia, substitua pela captura real","Abra a trilha de estudo."),
 ("dashboard","Resultado do fluxo","PROGRESSO VISÍVEL","Indicadores fictícios","Acompanhe seu avanço."),
 ("closing","Encerramento","EXPERIMENTE A TRILHA","Acesse a plataforma.","Experimente a trilha.")])
]

def templates():
    items=[]
    for slug,name,fmt,proposal,style,recipe in RECIPES:
        params={
            "duration":dict(type="number",label="Duração total (s)", default=10, min=8, max=60),
            "accent":dict(type="color",label="Destaque",default="#c1121f"),
            "background":dict(type="color",label="Fundo",default="#171717" if style=="dark" else "#ece9e1"),
            "foreground":dict(type="color",label="Texto",default="#f5f2ea" if style=="dark" else "#151515"),
            "demo":string("Identificação","DEMONSTRAÇÃO • DADOS FICTÍCIOS",70),
            "media":media("Gravação principal ou imagem"),
            "subjectMedia":media("Recorte do apresentador (PNG/WebP transparente)","image"),
            "documentMedia":media("Imagem do documento","image"),
            "screenMedia":media("Imagem ou gravação da plataforma"),
            "detailMedia":media("Imagem de apoio","image"),
            "narration":dict(type="audio",label="Narração local (WAV/MP3/M4A)",default=""),
            "wordsFile":dict(type="words",label="palavras-final.json (da edição final)",default=""),
            "firstValue":dict(type="number",label="Indicador 1",default=72,min=0,max=100),
            "secondValue":dict(type="number",label="Indicador 2",default=49,min=0,max=100),
            "thirdValue":dict(type="number",label="Indicador 3",default=84,min=0,max=100),
        }
        scenes=[]
        for i,(layout,label,title,body,caption) in enumerate(recipe,1):
            seconds=(2,3,3,2)[i-1]
            scenes.append(dict(id=f"cena-{i}",layout=layout,label=label,duration=seconds,
                               title=f"title{i}",body=f"body{i}",caption=f"caption{i}",
                               transition=("corte seco" if i==1 else "grifo e abertura" if "document" in layout else "cortina editorial" if layout=="closing" else "corte com deslocamento")))
            params[f"title{i}"]=string(f"Cena {i} • título",title,65)
            params[f"body{i}"]=string(f"Cena {i} • texto/dados",body,150)
            params[f"caption{i}"]=string(f"Cena {i} • legenda de demonstração",caption,110)
        items.append(dict(id="rota-template-"+slug,name=name,category="Templates completos",kind="template",
            renderer="hyperframes",aspects=["9:16"],duration=10,format=fmt,proposal=proposal,style=style,scenes=scenes,
            description=f"{fmt}. {proposal}, quatro cenas editáveis com abertura, desenvolvimento e fechamento.",
            tags=[fmt,proposal,"template","reels","roteiro","legendas"]+[x[0] for x in recipe],
            source=dict(label="Rota Motion Studio",repository="local",revision="1.4.0",license="MIT",file="library/templates.json",upstreamPath="library/templates.json"),
            renderFile="library/template-scene.js",previewFile="library/preview.html",
            dependencies=["library/template-scene.css","library/scene.js","library/scene.css","library/brand/Rajdhani-Bold.ttf","library/brand/IBMPlexSans.ttf"],parameters=params))
    return items

if __name__=="__main__":
    (LIB/"templates.json").write_text(json.dumps(templates(),ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
