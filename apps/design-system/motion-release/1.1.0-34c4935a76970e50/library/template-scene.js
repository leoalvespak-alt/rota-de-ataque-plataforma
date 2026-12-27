/* Original Rota compositions, shared by the gallery and production renderer. */
window.RotaTemplate = (() => {
  function el(parent, tag, cls, text) {
    const node = document.createElement(tag);
    node.className = cls;
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  }
  function create(host, item, p) {
    const tl = gsap.timeline({paused:true});
    host.classList.add("rota-film", "film-look-" + item.style);
    for (const [key,value] of [["bg",p.background],["fg",p.foreground],["accent",p.accent]]) host.style.setProperty("--"+key,value);
    const media = host.querySelector(".footage");
    const cutout = p.subjectMedia ? el(host,"img","film-cutout") : null;
    if (cutout) cutout.src = p.subjectMedia;
    const header=el(host,"div","film-header");
    el(header,"span","film-mark","ROTA DE ATAQUE");
    el(header,"span","film-proposal",item.proposal.toUpperCase());
    const demo=el(host,"div","film-demo",p.demo);
    const captions=el(host,"div","film-captions");
    const meter=el(host,"div","film-progress");
    const bar=el(meter,"i","");
    tl.fromTo(bar,{scaleX:0},{scaleX:1,duration:p.duration,ease:"none"},0);
    const enter=(node,t,d=.35,y=45)=>tl.fromTo(node,{opacity:0,y},{opacity:1,y:0,duration:d,ease:"power3.out"},t);
    let start=0;
    item.scenes.forEach((s,i)=>{
      const end=i===item.scenes.length-1 ? p.duration : Math.round((start+p.duration*s.duration/item.duration)*30)/30;
      const length=end-start;
      const pane=el(host,"section","film-pane layout-"+s.layout);
      const panel=el(pane,"div","film-panel");
      const title=()=>el(panel,"h1","film-title",p[s.title]);
      const desc=()=>el(panel,"p","film-body",p[s.body]);
      const tag=()=>el(panel,"span","film-tag",s.label.toUpperCase());
      const addImage=(container,src,cls)=> { if(src) {const img=el(container,"img",cls); img.src=src; return img;} return null; };
      tl.set(pane,{opacity:1},start);
      tl.set(pane,{opacity:0},end);
      if(media) {
        const shown=["broadcast","presenter","archive","screen","screen-light"].includes(s.layout);
        const documentary=s.layout.includes("document")||s.layout==="table";
        tl.set(media,{opacity:shown?1:documentary?0:.18, zIndex:0,
          clipPath:["broadcast","presenter"].includes(s.layout)?"inset(34% 13% 26% 9% round 16px)":s.layout.startsWith("screen")?"inset(34% 12% 25% 9% round 20px)":shown?"inset(27% 9% 24% 9% round 8px)":"inset(0)"},start);
      }
      if(cutout) tl.set(cutout,{opacity:["presenter","broadcast"].includes(s.layout)?1:0},start);
      if(s.layout==="broadcast"||s.layout==="presenter"){
        tag(); const h=title(); desc();
        const stand=el(pane,"div","film-speaker");
        if(!media&&!cutout){el(stand,"div","speaker-head");el(stand,"div","speaker-body");el(stand,"span","","GRAVAÇÃO DO APRESENTADOR");}
        enter(h,start+.05,.38,32);
        tl.fromTo(stand,{scale:.96},{scale:1.04,duration:length,ease:"none"},start);
      } else if(s.layout==="document"||s.layout==="document-dark"){
        tag(); const paper=el(panel,"div","film-paper");
        const image=addImage(paper,p.documentMedia,"film-doc-image");
        if(!image){
          el(paper,"div","paper-top","DOCUMENTO DE EXEMPLO  ·  PÁGINA 02");
          for(let j=0;j<3;j++) el(paper,"i","paper-line");
          el(paper,"h2","",p[s.title]);
          const highlight=el(paper,"div","paper-highlight",p[s.body]);
          tl.fromTo(highlight,{backgroundSize:"0% 100%"},{backgroundSize:"100% 100%",duration:.55,ease:"power2.out"},start+.65);
          for(let j=0;j<3;j++) el(paper,"i","paper-line");
        }
        const frame=el(panel,"div","film-focus",p[s.body]);
        tl.fromTo(paper,{scale:.87,rotation:-2,y:55},{scale:1.07,rotation:0,y:-22,duration:length*.75,ease:"power2.out"},start);
        enter(frame,start+.7,.4,25);
      } else if(s.layout==="split"){
        tag(); const split=el(panel,"div","film-split");
        [p[s.title],p[s.body]].forEach((txt,j)=>{const part=el(split,"article","split-cell");el(part,"span","","0"+(j+1));el(part,"strong","",txt);enter(part,start+.1+j*.22,.45,j?60:-60);});
        el(split,"b","split-vs","×");
      } else if(["bars","dashboard","numbers"].includes(s.layout)){
        tag(); const h=title(); desc(); enter(h,start+.08);
        const grid=el(panel,"div",s.layout==="numbers"?"film-metric-grid":"film-chart");
        [p.firstValue,p.secondValue,p.thirdValue].forEach((v,j)=>{
          const cell=el(grid,"div","film-data");
          el(cell,"span","",["A","B","C"][j]);
          el(cell,"strong","",String(v));
          const fill=el(cell,"i",""); fill.style.setProperty("--amount",v+"%");
          tl.fromTo(fill,{scaleX:0},{scaleX:1,duration:.55,ease:"power3.out"},start+.25+j*.13);
          enter(cell,start+.15+j*.12,.3,22);
        });
      } else if(s.layout==="table"){
        tag(); title(); desc(); const table=el(panel,"div","film-table");
        for (const [label,a,b] of [["VAGAS",p.firstValue,p.secondValue],["ETAPAS","02","03"],["NÍVEL","A","B"]]){
          const row=el(table,"div","");el(row,"span","",label);el(row,"b","",a);el(row,"b","",b);enter(row,start+.2+table.children.length*.15,.35,20);
        }
      } else if(s.layout==="screen"||s.layout==="screen-light"){
        tag(); title(); const device=el(panel,"div","film-device");
        const video = host.querySelector(".template-screen-video");
        const image = p.screenMedia && !/\.(mp4|mov|webm)$/i.test(p.screenMedia) ? addImage(device,p.screenMedia,"device-shot") : null;
        if(video) {
          tl.set(video,{opacity:1},start);tl.set(video,{opacity:0},end);
        } else if(!image) {
          el(device,"div","device-nav","PAINEL • TRILHAS");
          el(device,"h2","","Missão de hoje");
          for (const [label,v] of [["Questões",p.firstValue],["Revisão",p.secondValue],["Progresso",p.thirdValue]]) {
            const row=el(device,"div","device-row");el(row,"span","",label);const fill=el(row,"i","");fill.style.width=v+"%";
            tl.fromTo(fill,{scaleX:0},{scaleX:1,duration:.5},start+.4);
          }
          el(device,"div","device-cta","CONTINUAR");
        }
        desc();tl.fromTo(device,{scale:.85,y:100},{scale:1,y:0,duration:.65,ease:"power3.out"},start+.1);
      } else if(s.layout==="archive"){
        tag(); title(); const photo=el(panel,"div","film-archive");
        if(!addImage(photo,p.detailMedia,"archive-image")&&!media){el(photo,"div","archive-lines");el(photo,"b","","IMAGEM DE APOIO");}
        desc();tl.fromTo(photo,{scale:.96},{scale:1.04,duration:length,ease:"none"},start);
      } else if(s.layout==="steps"||s.layout==="timeline"){
        tag(); title(); const list=el(panel,"ol","film-steps");
        const words=p[s.body].split(/\s*•\s*|\s*;\s*|\s*,\s*/).filter(Boolean);
        const entries=words.length>1?words.slice(0,3):p[s.title].split(/\s*•\s*/).length>1?p[s.title].split(/\s*•\s*/):[p[s.body],"Próximo ponto","Conclusão"];
        entries.forEach((txt,j)=> {const li=el(list,"li","");el(li,"b","","0"+(j+1));el(li,"span","",txt);enter(li,start+.2+j*.2,.35,22);});
      } else if(s.layout==="quote"){
        tag();el(panel,"div","quote-mark","“");title();desc(); const strip=el(panel,"div","quote-line");tl.fromTo(strip,{scaleX:0},{scaleX:1,duration:.5},start+.4);
      } else if(s.layout==="closing"){
        el(panel,"div","closing-mark","ROTA"); const h=title();desc();el(panel,"div","closing-rule");enter(h,start+.15,.42);
      } else {
        tag();const h=title();const rule=el(panel,"div","film-rule");desc();
        enter(h,start+.08,.38,60);tl.fromTo(rule,{scaleX:0},{scaleX:1,duration:.5,ease:"power3.inOut"},start+.3);
      }
      if(i>0){
        const wipe=el(pane,"div","film-wipe");
        tl.fromTo(wipe,{xPercent:0},{xPercent:115,duration:Math.min(.38,length*.2),ease:"power3.inOut"},start);
      }
      if(!p.words && !p.media && !p.narration){
        const caption=el(captions,"span","demo-caption",p[s.caption]);
        tl.set(caption,{opacity:1},start+.18);tl.set(caption,{opacity:0},end);
      }
      start=end;
    });
    if(p.words){
      for(const w of p.words){
        const span=el(captions,"span","demo-caption word-caption",w.text);
        tl.set(span,{opacity:1},w.start);tl.set(span,{opacity:0},w.end);
      }
    }
    if(tl.duration()<p.duration)tl.to({},{duration:p.duration-tl.duration()},tl.duration());
    return tl;
  }
  return {create};
})();
