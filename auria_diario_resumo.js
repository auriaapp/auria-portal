// ════════════════════════════════════════════════════════════════════════
//  Resumo do Diário do Projeto para o Painel da Coordenação (item 10 do Diário).
//  Linha do tempo compacta + críticos em aberto + últimos dias com movimento.
//  Só LÊ, pelas mesmas RPCs do diario.html (diario_linha, diario_movimentos,
//  diario_tags, diario_pessoas): valem as regras de acesso de quem está logado.
//  Símbolos: auria_dia_simbolos.js. Regra mudou no diario.html? Conferir aqui.
// ════════════════════════════════════════════════════════════════════════
window.AuriaDiaResumo=(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const diaIso=v=>{ const d=new Date(v); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
  const hojeIso=()=>diaIso(new Date());
  const difD=(a,b)=>Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/864e5);
  const somaD=(d,n)=>new Date(Date.parse(d+'T12:00:00Z')+Math.round(n)*864e5).toISOString().slice(0,10);
  const curta=d=>d.slice(8)+'/'+d.slice(5,7), longa=d=>curta(d)+'/'+d.slice(0,4), plD=n=>n+' dia'+(n===1?'':'s'), plM=n=>n+(n>1?' marcos':' marco');
  const curto=n=>String(n||'').replace(/^\s*marco\s*[-–:]*\s*/i,'').trim()||n;
  const SIMB=window.DIA_SIMB||{_:['','<path d="M7 12h10"/>']};
  const MV={ent:'<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',sts:'<path d="M5 12l4 4 10-10"/>',dev:'<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',apt:'<path d="M12 21s-6-6.2-6-11a6 6 0 0 1 12 0c0 4.8-6 11-6 11z"/><circle cx="12" cy="10" r="2"/>',crn:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'};
  const JANELA=30;   // dias para trás: linha do tempo e "últimos dias"

  const css=`
  .drl{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin-bottom:14px}
  .drl .cab{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap}
  .drl .tt{display:inline-flex;align-items:center;gap:8px;font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--mut);font-weight:800}
  .drl .leg{display:flex;gap:4px 12px;flex-wrap:wrap;font-size:11px;color:var(--mut)}.drl .leg span.i{display:inline-flex;align-items:center;gap:5px}
  .drl .vz{font-size:12.5px;color:var(--mut)}
  .drz{--cz:#94A3B8;width:9px;height:9px;transform:rotate(45deg);display:inline-block;border:2px solid var(--cz);background:var(--cz);box-sizing:border-box;flex:none}
  .drz.prox{--cz:var(--accent)}.drz.ok{--cz:var(--ok)}.drz.atr{--cz:var(--err)}.drz.nv{--cz:var(--navy)}.drz.man{background:var(--panel)}
  .drs{display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;flex:none;box-sizing:border-box;border-radius:50%;background:var(--c,#64748B);color:#fff}
  .drs svg{width:11px;height:11px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
  .drs.bx{background:color-mix(in srgb,var(--c) 22%,var(--panel));color:var(--c)}
  .drs.mq{border:1.5px solid #94A3B8;border-radius:4px;background:var(--panel);color:var(--txt2)}
  .drs.mq.lib{color:var(--ok);border-color:var(--ok)}.drs.mq.dev{color:var(--err);border-color:var(--err)}
  .drt{display:inline-flex;width:20px;height:17.4px;flex:none;color:#fff;--f:#C0392B}
  .drt svg{width:100%;height:100%;overflow:visible}.drt .f{fill:var(--f);stroke:var(--f);stroke-width:2.5;stroke-linejoin:round}.drt .g{fill:none;stroke:currentColor;stroke-width:2.5;stroke-linecap:round}
  .drt.risco{--f:var(--panel);color:#D97706}.drt.risco .f{stroke:#D97706;stroke-width:1.8}.drt.bx{opacity:.4}
  .drl .leg .drt{width:13px;height:11.3px}.drl .leg .drs{width:13px;height:13px}.drl .leg .drs svg{width:8px;height:8px}
  .drg{position:relative;margin-top:6px}.drg>*{position:absolute}
  .drg .eixo{left:0;right:0;height:2px;background:var(--line)}
  .drg .tk{width:1px;height:10px;background:var(--line)}
  .drg .mes{font-size:10px;font-family:var(--mono);color:var(--mut);transform:translateX(-50%);white-space:nowrap}
  .drg .hoje{border-left:2px dashed var(--accent)}.drg .hoje span{position:absolute;top:-14px;left:4px;font-size:10px;font-weight:800;color:var(--warn);font-family:var(--mono)}
  .drg .drz{width:14px;height:14px;margin-left:-7px;z-index:3}.drg .drs{margin-left:-9px;z-index:3;box-shadow:0 0 0 1.5px var(--panel)}.drg .drt{margin-left:-10px;z-index:4}
  .drg [data-n]{cursor:pointer}
  .drg .bdg{min-width:14px;height:14px;border-radius:7px;background:var(--err);color:#fff;font-size:9px;font-weight:800;line-height:14px;text-align:center;padding:0 3px;box-sizing:border-box;margin-left:4px;pointer-events:none;z-index:4}
  body.dark .drg .bdg{color:#2A0B0B}
  .drg .tip{top:0;transform:translateX(-50%);background:#1E3A5F;color:#fff;border-radius:6px;padding:2px 8px;font-size:11px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;z-index:9;pointer-events:none;display:none}
  .drg .mais{font-size:11px;font-weight:700;color:var(--navy);background:var(--panel);border:1px solid var(--line);border-radius:999px;padding:1px 9px;z-index:5;cursor:pointer}
  .drp{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:8px}
  .drp .r{font-size:10px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut);width:70px;flex:none}
  .drp .pm{display:inline-flex;align-items:center;gap:6px;flex-wrap:wrap;border:1px solid var(--line);border-radius:8px;padding:3px 9px;font-size:12px;background:var(--panel);cursor:pointer;font-family:inherit;color:var(--txt);text-align:left}
  .drp .pm:hover,.dr-cr:hover,.drg .mais:hover{border-color:var(--accent)}.drp .pm b{color:var(--navy)}.drp .pm .q{font-family:var(--mono);font-size:11px;color:var(--mut)}
  .drx{--k:var(--mut);display:inline-flex;font-size:11px;font-weight:700;border-radius:999px;padding:1px 8px;white-space:nowrap;color:var(--k);background:color-mix(in srgb,var(--k) 9%,var(--panel));border:1px solid color-mix(in srgb,var(--k) 32%,var(--panel))}
  .drx.er{--k:var(--err)}.drx.am{--k:var(--warn)}.drx.ok{--k:var(--ok)}
  .dr-h{display:flex;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin-bottom:4px}.dr-h .cd-btn{margin-left:auto}
  .dr-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6px 20px}
  .dr-cols h4{margin:8px 0 6px;font-size:10.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:var(--mut)}
  .dr-cr{display:flex;align-items:flex-start;gap:8px;width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid color-mix(in srgb,var(--err) 28%,var(--panel));border-radius:8px;background:var(--panel);margin-bottom:6px;font:inherit;font-size:12.5px;line-height:1.4;color:var(--txt);text-align:left;cursor:pointer}
  .dr-cr .tx{min-width:0;overflow-wrap:anywhere}.dr-cr small{display:block;font-size:11px;color:var(--mut);margin-top:2px}.dr-cr small b{color:var(--err)}
  .dr .cd,.drl .cd{font-family:var(--mono);font-weight:800;color:var(--navy);font-size:.95em}
  .dr-d{display:grid;grid-template-columns:36px minmax(0,1fr);column-gap:12px;border-top:1px solid var(--line);padding:8px 0}
  .dr-cols h4+.dr-d{border-top:0;padding-top:2px}
  .dr-d .dt{font-family:var(--mono);line-height:1.15;text-align:right}.dr-d .dt b{display:block;font-size:15px;color:var(--navy)}.dr-d .dt span{font-size:9.5px;font-weight:700;color:var(--mut)}
  .dr-d ul{list-style:none;margin:0;padding:0}.dr-d li{display:flex;align-items:flex-start;gap:8px;font-size:12.5px;line-height:1.45;padding:2px 0;color:var(--txt2)}
  .dr-d li>span:last-child{min-width:0;overflow-wrap:anywhere}.dr-d li b{color:var(--navy)}.dr-d li.ab{cursor:pointer}.dr-d li.ab:hover b{text-decoration:underline}
  .dr-d .q{color:var(--mut)}.dr-mais{font-size:11.5px;color:var(--mut)}
  .dr-v{font-size:12.5px;color:var(--mut);padding:2px 0 6px}
  @media (max-width:900px){ .dr-cols{grid-template-columns:minmax(0,1fr)} }
  @media (max-width:760px){ .drl .leg{display:none} .drp .r{width:100%} .drp .pm{width:100%;min-height:40px} .drg .mais{padding:5px 11px} .dr-h .cd-btn{min-height:36px;display:inline-flex;align-items:center} }`;
  let posto=false; const estilo=()=>{ if(posto) return; posto=true; const s=document.createElement('style'); s.textContent=css; document.head.appendChild(s); };

  const abrir=(emp,q)=>{ const w=window.open('diario.html?emp='+encodeURIComponent(emp)+(q||''),'auria_diario'); try{ w&&w.focus(); }catch(_){} };

  // críticos em aberto por empreendimento (a bolinha do botão Diário)
  async function criticos(sb, ids){
    if(!ids.length) return {};
    const {data,error}=await sb.from('diario_item_auria').select('empreendimento_id').in('empreendimento_id',ids).eq('critico',true).neq('situacao','baixado').limit(1000);
    if(error) throw error; const n={}; (data||[]).forEach(x=>n[x.empreendimento_id]=(n[x.empreendimento_id]||0)+1); return n;
  }

  // o: { discCod(txt)→código, discNome(cod)→nome }
  async function carregar(sb, emp, o){
    const desde=somaD(hojeIso(),-JANELA), pega=async p=>{ const r=await p; if(r.error) throw r.error; return r.data; }, opc=p=>pega(p).catch(e=>{ console.warn('resumo do diário',e); return null; });
    const itens=(async()=>{ let l=[], de=0; for(;;){ const d=await pega(sb.from('diario_item_auria').select('id,codigo,titulo,tags,tipo,critico,situacao,prazo,criado_em,criado_nome,marco_data,marco_real,afeta,ic').eq('empreendimento_id',emp).order('criado_em',{ascending:false}).range(de,de+999)); l=l.concat(d||[]); if(!d||d.length<1000) return l; de+=1000; } })();
    const [its,ln,mv,tg,ps]=await Promise.all([itens, opc(sb.rpc('diario_linha',{p_emp:emp})), opc(sb.rpc('diario_movimentos',{p_emp:emp,p_desde:desde})), opc(sb.rpc('diario_tags',{p_emp:emp})), opc(sb.rpc('diario_pessoas',{p_emp:emp}))]);
    const D={emp, o, its, ln:ln||{marcos:[],hist:[],regs:[],movs:[]}, falhou:{linha:!ln,movs:!mv}, tags:{}, pj:new Set((ps||[]).filter(p=>p.grupo==='projetista').map(p=>p.usuario_id))};
    (tg||[]).forEach(t=>D.tags[t.id]=t);
    // apontamento pode guardar a disciplina por extenso: vira o código, e o que ficar igual se junta (como no Diário)
    const jun={}; D.movs=[]; const K=new Set((D.ln.movs||[]).map(x=>x.k));
    (mv||[]).forEach(m=>{ if(m.tipo==='apt'&&m.disc) m.disc=o.discCod(m.disc)||m.disc; m.pin=(m.refs||[]).some(x=>K.has(m.tipo==='apt'?'a:'+x.id:'e:'+x.ev));
      const k=[m.d,m.tipo,m.uid||m.autor,m.disc,m.etapa,m.de,m.para,m.motivo].join('|'), j=jun[k]; if(j){ j.n+=m.n; j.pin=j.pin||m.pin; } else { jun[k]=m; D.movs.push(m); } });
    D.marcos=D.ln.marcos.filter(m=>!m.oculto&&!m.saiu).map(m=>({...m,t:'tar'})).concat(its.filter(i=>i.marco_data).map(i=>({t:'reg',id:i.id,nome:i.titulo,ok:i.situacao==='baixado',d:i.marco_real||i.marco_data,base:i.marco_real?i.marco_data:null}))).sort((a,b)=>a.d.localeCompare(b.d));
    return D;
  }

  // ── símbolos ──
  const tagsDe=i=>(i.tags&&i.tags.length)?i.tags:(i.tipo?[i.tipo]:[]), ehIc=i=>tagsDe(i).includes('intercorrencia');
  const estado=m=>{ if(m.ok) return 'ok'; const r=difD(m.d,hojeIso()); return r<0?'atr':r<=30?'prox':''; };
  const lz=(c,st,at)=>`<span class="drz ${c||''}" ${st?`style="${st}"`:''} ${at||''}></span>`;
  const losango=(m,st,at)=>lz(estado(m)+(m.t==='reg'?' man':''),st,at);
  const tri=(c,st,at)=>`<span class="drt ${c||''}" ${st?`style="${st}"`:''} ${at||''}><svg viewBox="0.5 1 23 20"><path class="f" d="M12 2.5L22 19.5H2z"/><path class="g" d="M12 8.5v4.2M12 16.4v.1"/></svg></span>`;
  function simbItem(D,i,st,at){ const l=tagsDe(i), bx=i.situacao==='baixado', t=l[0]||'verificar';
    if(ehIc(i)) return tri(bx?'bx':i.ic&&i.ic.situacao==='risco'?'risco':'',st,at);
    if(t==='marco') return lz('nv man',st,at);
    const x=D.tags[t]||{}, s=(SIMB[x.simbolo]||SIMB[t]||SIMB._)[1];
    return `<span class="drs${bx?' bx':''}" style="--c:${esc(x.cor||'#94A3B8')};${st||''}" ${at||''}><svg viewBox="0 0 24 24">${s}</svg></span>`; }
  const simbMov=(m,st,at)=>`<span class="drs mq${m.tipo==='dev'?' dev':m.para==='A1'||m.para==='B1'?' lib':''}" ${st?`style="${st}"`:''} ${at||''}><svg viewBox="0 0 24 24">${MV[m.tipo]}</svg></span>`;

  function textoMov(D,m){
    const disc=m.disc?' de '+esc(D.o.discNome(m.disc)):'', et=m.etapa?' · '+esc(m.etapa):'', rv=m.rev?' · '+esc(m.rev):'', quem=`<b>${esc(m.autor||'Alguém')}</b>`;
    if(m.tipo==='apt') return `${quem} abriu <b>${m.n} apontamento${m.n>1?'s':''}</b>${disc}`;
    const doc=`<b>${m.n} documento${m.n>1?'s':''}</b>${disc}<span class="q">${et}${rv}</span>`;
    if(m.tipo==='ent') return `${quem} ${D.pj.has(m.uid)?'entregou':'incluiu no CDE'} ${doc}`;
    if(m.tipo==='dev') return `${quem} devolveu ${doc}${m.motivo?` <span class="q">· motivo:</span> ${esc(m.motivo)}`:''}`;
    const v=m.para==='A1'?'liberou para obra':m.para==='B1'?'liberou com ressalvas':m.para==='S3'?(m.de==='A1'?'reabriu a análise de':'enviou para análise'):(m.para==='S1'||m.para==='S2')?'compartilhou':m.de==='DEVOLVIDO'?'reabriu':m.para==='S0'?'voltou para recebido':'mudou o status de';
    return `${quem} ${v} ${doc} <span class="q">(${esc(m.de||'—')} → ${esc(m.para||'—')})</span>`;
  }
  const puro=h=>{ const d=document.createElement('div'); d.innerHTML=h; return d.textContent.replace(/\s+/g,' ').trim(); };
  function textoHist(h,m){ const n=h.de&&h.para?difD(h.para,h.de):0, nm=`<b>${esc(curto(m.nome))}</b>`;
    return h.tipo==='saiu'?`${nm} saiu do cronograma`:h.tipo==='voltou'?`${nm} voltou para o cronograma`:`${nm} ${h.tipo==='base'?'mudou a linha de base para':'passou para'} ${h.para?longa(h.para):'sem data'}${n?` <span class="q">(${n>0?'+':'−'}${plD(Math.abs(n))})</span>`:''}`; }
  const quando=m=>{ if(m.ok) return '<span class="drx ok">atingido</span>'; const r=difD(m.d,hojeIso()); return r<0?`<span class="drx er">atrasado ${plD(-r)}</span>`:`<span class="drx${r<=30?' am':''}">${r===0?'hoje':r===1?'amanhã':'em '+plD(r)}</span>`; };
  const pend=(D,id)=>D.its.filter(i=>i.situacao!=='baixado'&&(i.afeta||[]).some(a=>a.id===id)).length;

  // ── linha do tempo ──
  function linha(el, D){
    estilo(); el._dr=D; if(D.falhou.linha){ el.innerHTML=''; return; }
    const hoje=hojeIso(), dia=i=>diaIso(i.criado_em), ics=D.its.filter(ehIc), pins=D.its.filter(i=>!i.marco_data&&!ehIc(i)&&(D.ln.regs||[]).includes(i.id)), mvs=D.movs.filter(m=>m.pin);
    const tt=`<span class="tt">${lz('nv')}Linha do tempo</span>`;
    if(!D.marcos.length&&!ics.length&&!pins.length&&!mvs.length){ el.innerHTML=`<div class="drl"><div class="cab">${tt}<span class="vz">${D.ln.sinc?'O cronograma deste empreendimento não tem marcos.':'Nenhum marco ainda.'} Os marcos são criados no Diário.</span></div></div>`; return; }
    const chip=m=>{ const p=pend(D,m.id), b=m.base&&!m.ok?difD(m.d,m.base):0; return `<button type="button" class="pm" data-q="&marco=${m.id}" title="${esc(m.nome)}">${losango(m)}<b>${esc(curto(m.nome))}</b><span class="q">${m.d.slice(0,4)===hoje.slice(0,4)?curta(m.d):longa(m.d)}</span>${quando(m)}${p?`<span class="drx er">${p} pendência${p>1?'s':''}</span>`:''}${b>0?`<span class="drx am" title="em relação à linha de base">+${b}d</span>`:''}</button>`; };
    const prox=D.marcos.filter(m=>!m.ok&&m.d>=hoje).slice(0,3), atr=D.marcos.filter(m=>!m.ok&&m.d<hoje);
    const sobra=atr.length>3?`<span class="dr-mais" title="${esc(atr.slice(0,-3).map(m=>m.nome).join(' · '))}">+${atr.length-3}</span>`:'';
    el.innerHTML=`<div class="drl"><div class="cab">${tt}<span class="leg"><span class="i">${lz()}marco</span><span class="i">${lz('prox')}próximos 30 dias</span><span class="i">${lz('ok')}atingido</span><span class="i">${lz('atr')}atrasado</span>${ics.length?`<span class="i">${tri()}intercorrência</span>`:''}</span></div><div class="drg"></div>
      ${prox.length?`<div class="drp"><span class="r">Próximos</span>${prox.map(chip).join('')}</div>`:''}${atr.length?`<div class="drp"><span class="r">Atrasados</span>${atr.slice(-3).reverse().map(chip).join('')}${sobra}</div>`:''}</div>`;
    const tk=el.querySelector('.drg'), W=Math.max(200,tk.clientWidth-20), cel=W<560, ini=somaD(hoje,cel?-20:-JANELA), fim=somaD(hoje,cel?75:165), tot=difD(fim,ini), X=d=>10+W*difD(d,ini)/tot, dentro=d=>d>=ini&&d<=fim;
    const icv=ics.filter(i=>dentro(dia(i))).sort((a,b)=>a.criado_em.localeCompare(b.criado_em)), yM=icv.length?80:54;
    tk.style.height=(yM+18)+'px';
    let h=`<div class="eixo" style="top:34px"></div>`, ux; const pos=(d,min)=>ux=Math.max(X(d),ux+min), at=(n,q)=>`data-n="${esc(n)}" data-q="${esc(q)}"`;
    for(let d=new Date(+ini.slice(0,4),+ini.slice(5,7)-1,1,12); diaIso(d)<=fim; d.setMonth(d.getMonth()+1)){ const c=diaIso(d), p=somaD(c,14); if(c>=ini) h+=`<div class="tk" style="left:${X(c)}px;top:30px"></div>`; if(dentro(p)&&X(p)>22&&X(p)<W-10) h+=`<div class="mes" style="left:${X(p)}px;top:${yM}px">${d.toLocaleDateString('pt-BR',{month:'short'}).slice(0,3).toUpperCase()} ${c.slice(2,4)}</div>`; }
    h+=`<div class="hoje" style="left:${X(hoje)}px;top:14px;height:${yM-18}px"><span>hoje</span></div>`;
    ux=-99; D.marcos.map(m=>({d:m.d,m})).concat(pins.map(i=>({d:dia(i),i})),mvs.map(v=>({d:v.d,v}))).filter(x=>dentro(x.d)).sort((a,b)=>a.d.localeCompare(b.d)).forEach(x=>{ const l=pos(x.d,19); if(l>W+18) return;
      if(x.i){ h+=simbItem(D,x.i,`left:${l}px;top:26px`,at(x.i.codigo+' · '+x.i.titulo,'&item='+x.i.id)); return; }
      if(x.v){ h+=simbMov(x.v,`left:${l}px;top:26px`,at(curta(x.d)+' · '+puro(textoMov(D,x.v)),'')); return; }
      const m=x.m, p=pend(D,m.id), b=m.base?difD(m.d,m.base):0; h+=losango(m,`left:${l}px;top:28px`,at(m.nome+' · '+longa(m.d)+(b?' · '+(b>0?'+':'−')+Math.abs(b)+'d da linha de base':''),'&marco='+m.id))+(p?`<span class="bdg" style="left:${l}px;top:14px">${p}</span>`:''); });
    ux=-99; icv.forEach(i=>{ const l=pos(dia(i),22); if(l<=W+18) h+=simbItem(D,i,`left:${l}px;top:52px`,at(i.codigo+' · '+i.titulo,'&item='+i.id)); });
    const ant=D.marcos.filter(m=>m.d<ini), dep=D.marcos.filter(m=>m.d>fim), nomes=l=>esc(l.map(m=>m.nome).join(' · '));
    if(ant.length) h+=`<span class="mais" style="left:0;top:${yM-3}px" data-q="" title="${nomes(ant)}">← ${ant.length} antes</span>`;
    if(dep.length) h+=`<span class="mais" style="right:0;top:${yM-3}px" data-q="" title="${nomes(dep)}">+${plM(dep.length)} até ${dep[dep.length-1].d.slice(5,7)}/${dep[dep.length-1].d.slice(0,4)} →</span>`;
    tk.innerHTML=h+'<span class="tip"></span>';
    const tip=tk.lastElementChild;
    tk.onmouseover=e=>{ const n=e.target.closest('[data-n]'); if(!n){ tip.style.display='none'; return; } tip.textContent=n.dataset.n; tip.style.display='block'; const w=tip.offsetWidth/2; tip.style.left=Math.min(tk.clientWidth-w,Math.max(w,parseFloat(n.style.left)))+'px'; };
    tk.onmouseleave=()=>tip.style.display='none';
    clica(el,D);
  }
  function clica(el,D){ el.onclick=e=>{ const n=e.target.closest('[data-q]'); if(n&&el.contains(n)) abrir(D.emp,n.dataset.q); }; }

  // ── críticos + últimos dias ──
  function resumo(el, D){
    estilo(); const hoje=hojeIso(), desde=somaD(hoje,-JANELA);
    const cr=D.its.filter(i=>i.critico&&i.situacao!=='baixado').sort((a,b)=>String(a.prazo||'9').localeCompare(String(b.prazo||'9'))||a.criado_em.localeCompare(b.criado_em));
    const lCr=cr.slice(0,3).map(i=>{ const n=difD(hoje,diaIso(i.criado_em)), af=(i.afeta||[]).map(a=>{ const m=D.marcos.find(x=>x.id===a.id), r=m&&!m.ok?difD(m.d,hoje):null; return 'afeta '+esc(curto((m||a).nome))+(r==null?'':r<0?' (atrasado)':r===0?' (hoje)':` (em ${plD(r)})`); });
      return `<button type="button" class="dr-cr" data-q="&item=${i.id}">${simbItem(D,i)}<span class="tx"><span class="cd">${esc(i.codigo)}</span> ${esc(i.titulo)}<small>${[...af, i.prazo?(i.prazo<hoje?`<b>prazo venceu ${curta(i.prazo)}</b>`:'prazo '+curta(i.prazo)):'', n<1?'aberto hoje':'aberto há '+plD(n)].filter(Boolean).join(' · ')}</small></span></button>`; }).join('');
    const P={}, poe=(d,t,s,h,q)=>{ if(d>=desde&&d<=hoje) (P[d]=P[d]||[]).push({t,s,h,q}); };
    D.its.forEach(i=>poe(diaIso(i.criado_em),Date.parse(i.criado_em),simbItem(D,i),`<b class="cd">${esc(i.codigo)}</b> ${esc(i.titulo)} <span class="q">· ${esc(i.criado_nome||'')}</span>`,'&item='+i.id));
    D.movs.forEach(m=>poe(m.d,m.quando?Date.parse(m.quando):0,simbMov(m),textoMov(D,m)));
    (D.ln.hist||[]).forEach(h=>{ const m=D.ln.marcos.find(x=>x.id===h.t); if(m&&!m.oculto&&(!m.saiu||h.tipo==='saiu')) poe(diaIso(h.quando),Date.parse(h.quando),simbMov({tipo:'crn'}),textoHist(h,m),'&marco='+m.id); });
    const ds=Object.keys(P).sort().reverse().slice(0,3), MAX=5;
    const lD=ds.map(d=>{ const x=new Date(d+'T12:00'), l=P[d].sort((a,b)=>b.t-a.t); return `<div class="dr-d"><div class="dt"><b>${d.slice(8)}</b><span>${d===hoje?'HOJE':x.toLocaleDateString('pt-BR',{month:'short'}).slice(0,3).toUpperCase()}</span></div><ul>${l.slice(0,MAX).map(o=>`<li${o.q?` class="ab" data-q="${esc(o.q)}"`:''}>${o.s}<span>${o.h}</span></li>`).join('')}${l.length>MAX?`<li class="dr-mais"><span>mais ${l.length-MAX} neste dia, no Diário</span></li>`:''}</ul></div>`; }).join('');
    el.innerHTML=`<div class="dr"><div class="dr-h"><h2 class="cd-sec">Diário do Projeto</h2><span class="cd-hint">o que importa e o que aconteceu</span><button type="button" class="cd-btn" data-q="">Abrir o Diário ↗</button></div>
      <div class="dr-cols"><div><h4>Críticos em aberto${cr.length?' · '+cr.length:''}</h4>${lCr||'<div class="dr-v">Nenhum crítico em aberto.</div>'}${cr.length>3?`<div class="dr-mais">mais ${cr.length-3} no Diário</div>`:''}</div>
      <div><h4>Últimos dias com movimento</h4>${lD||`<div class="dr-v">Nada registrado nos últimos ${JANELA} dias.</div>`}${D.falhou.movs?'<div class="dr-v">Não foi possível carregar as entregas e os status agora.</div>':''}</div></div></div>`;
    clica(el,D);
  }
  let _t; addEventListener('resize',()=>{ clearTimeout(_t); _t=setTimeout(()=>document.querySelectorAll('[data-dr-linha]').forEach(e=>{ if(e._dr&&e.offsetWidth) linha(e,e._dr); }),150); });
  return { criticos, carregar, linha, resumo, abrir };
})();
