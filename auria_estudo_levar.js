// ============================================================================
//  auria_estudo_levar.js — "Levar o estudo para a revisão nova" (E3c · backlog 245)
//  Janela comum do App e do editor_ifc. Precisa da revisão NOVA aberta no 3D, como o
//  projetista entregou (sem estudo): confere cada mudança pelo GlobalId, mostra o relatório
//  e chama ifc_estudo_levar (cria a cópia na revisão nova, arquiva a original e passa os
//  apontamentos). Conteúdo e autoria das mudanças vêm do banco; daqui só vai o que foi achado.
//  Situações: ok · parcial (parte das peças) · falhou (nenhuma peça; vai marcada, sem efeito)
//             · atendida (o projetista já fez; NÃO vai, senão somaria de novo).
//  Uso: AuriaEstLevar.abrir({ sb, B3, V, mi, arq, rev:'R06', estudoId, url:(fragPath)=>Promise, pronto:(ret)=>{} })
// ============================================================================
(function(){
  const CSS = `
  #alvFundo{position:fixed;inset:0;z-index:99990;background:rgba(5,10,20,.62);display:flex;align-items:center;justify-content:center;padding:14px}
  #alvCx{width:min(560px,100%);max-height:92vh;display:flex;flex-direction:column;background:#16213A;border:1px solid #2C3B5C;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5);color:#E7EDF8;font:12.5px "Segoe UI",system-ui,sans-serif}
  #alvCx .hd{padding:10px 14px;border-bottom:1px solid #2C3B5C;font-weight:800;display:flex;gap:8px;align-items:center}
  #alvCx .hd small{margin-left:auto;color:#8CA0C4;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:50%}
  #alvCx .hd .x{background:none;border:none;color:#8CA0C4;font-size:16px;cursor:pointer;margin-left:6px}
  #alvCx .bd{padding:12px 14px;overflow:auto}
  #alvCx table{width:100%;border-collapse:collapse}
  #alvCx td{padding:7px 5px;border-bottom:1px solid #2C3B5C;vertical-align:top}
  #alvCx td.i{width:18px;font-weight:800;text-align:center}
  #alvCx td.m{font-family:Consolas,"Cascadia Mono",monospace;color:#8CA0C4;font-size:11px;text-align:right;max-width:240px}
  #alvCx td small{display:block;color:#8CA0C4;font-size:11px;margin-top:2px}
  #alvCx .ok{color:#34D399} #alvCx .wr{color:#F28C28} #alvCx .at{color:#7FB3D3}
  #alvCx .mini{color:#8CA0C4;font-size:11.5px;line-height:1.55;margin-top:10px}
  #alvCx .mini b{color:#E7EDF8}
  #alvCx .ft{padding:10px 14px;border-top:1px solid #2C3B5C;display:flex;gap:8px;justify-content:flex-end;align-items:center}
  #alvCx .ft .er{color:#F87171;font-size:11.5px;margin-right:auto}
  #alvCx .bt{border:1px solid #2C3B5C;border-radius:7px;padding:6px 12px;background:#152036;color:#cbd5e1;font:inherit;cursor:pointer}
  #alvCx .bt:hover{border-color:#F28C28}
  #alvCx .bt.p{background:#F28C28;border-color:#F28C28;color:#1a1205;font-weight:800}
  #alvCx .bt:disabled{opacity:.5;cursor:default}
  `;
  const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const NOMES={ dados:'Edição de dados', mover:'Mover', apagar:'Apagar', duplicar:'Duplicar', prisma:'Prisma', pavimentos:'Pavimentos', mover_origem:'Levar ao marco' };
  const TOL=0.01;   // 1 cm
  let S=null;

  async function idsPorGuid(m, guids){   // Map guid → localId (só as que existem)
    const L=[...new Set(guids.filter(Boolean))], out=new Map();
    for(let i=0;i<L.length;i+=4000){ const f=L.slice(i,i+4000), r=await m.getLocalIdsByGuids(f); f.forEach((g,k)=>{ if(r&&r[k]!=null) out.set(g, r[k]); }); }
    return out;
  }
  async function pavimentos(m){
    const r=await m.getItemsOfCategories([/^IFCBUILDINGSTOREY$/]), ids=[...new Set(Object.values(r||{}).flat())]; if(!ids.length) return null;
    const d=await m.getItemsData(ids,{ attributesDefault:false, attributes:['Name'], relationsDefault:{ attributes:false, relations:false } });
    return new Set((d||[]).map(x=>x&&x.Name&&x.Name.value).filter(Boolean));
  }
  // centro em planta (X,Y do IFC) das peças: as caixas vêm no mundo; o 0,0,0 do IFC está em origemProjeto
  async function centro(m, ids){
    const b=await m.getMergedBox(ids); if(!b||b.isEmpty&&b.isEmpty()) return null;
    const [bx,,bz]=S.B3.origemProjeto(S.V);
    return { x:(b.min.x+b.max.x)/2-bx, y:-((b.min.z+b.max.z)/2-bz) };
  }
  const perto=(c,x,y)=>!!c && Math.abs(c.x-x)<=TOL && Math.abs(c.y-y)<=TOL;

  // ops = [{ ordem, op, tela }] do banco. Devolve [{ ordem, sit, falta, tela, aviso, txt }] na mesma ordem.
  async function conferir(m, ops, rev){
    const usados=[], criados=[];
    for(const l of ops){ const o=l.op; (o.guids||[]).forEach(g=>usados.push(g)); (o.itens||[]).forEach(i=>{ usados.push(i.de); criados.push(i.guid); }); if(o.op==='prisma') criados.push(o.guid); }
    const deCriado=new Set(criados), base=await idsPorGuid(m, [...usados, ...criados]);
    const algum=usados.some(g=>!deCriado.has(g) && base.has(g));   // algum GlobalId do projetista sobreviveu?
    const pavs=ops.some(l=>l.op.op==='prisma') ? await pavimentos(m) : null;
    // 278: andares da revisão nova pelo GlobalId (nome e posição de lá); o deslocamento é refeito sobre ela
    const pv=new Map(); if(ops.some(l=>l.op.op==='pavimentos')) (await S.B3.edPavimentos(S.V, S.V.modelos.findIndex(x=>x.model===m), S.meta)).forEach(p=>pv.set(p.guid,{ nome:p.nome, z:p.z, elev:p.elev }));
    // movimentos da mesma seleção formam uma sequência: onde a peça está na revisão nova diz quantos já foram feitos
    const seq=new Map(); ops.forEach(l=>{ if(l.op.op!=='mover') return; const k=[...l.op.guids].sort().join(); if(!seq.has(k)) seq.set(k,[]); seq.get(k).push(l); });
    const feitos=new Set(), fora=new Set();
    for(const L of seq.values()){
      const g=L[0].op.guids; if(!g.every(x=>base.has(x)&&!deCriado.has(x))) continue;
      let c=null; try{ c=await centro(m, g.map(x=>base.get(x))); }catch(_){}
      if(!c) continue;
      if(L.some(l=>perto(c,+l.op.cx||0,+l.op.cy||0))){ const i=L.findIndex(l=>perto(c,+l.op.cx||0,+l.op.cy||0)); L.slice(0,i).forEach(l=>feitos.add(l)); continue; }
      const u=L[L.length-1].op;
      if(perto(c,(+u.cx||0)+(+u.dx||0),(+u.cy||0)+(+u.dy||0))) L.forEach(l=>feitos.add(l)); else L.forEach(l=>fora.add(l));
    }
    const novos=new Map(), mortos=new Set(); let neg=0; const prox=()=>--neg;   // peças criadas: id provisório negativo, trocado ao reaplicar
    const achar=g=>mortos.has(g)?null:(novos.has(g)?novos.get(g):(base.has(g)?base.get(g):null));
    return ops.map(l=>{
      const o=l.op, t=l.tela||{}, sel=t.sel||'', r={ ordem:l.ordem, sit:'ok', falta:[], tela:{}, aviso:'', txt:'' };
      if(o.op==='dados'||o.op==='mover'||o.op==='apagar'){
        const tot=o.guids.length, ids=[]; for(const g of o.guids){ const id=achar(g); if(id==null) r.falta.push(g); else ids.push(id); }
        const n=ids.length, f=r.falta.length; r.tela={ ids, n };
        if(!n){
          if(o.op==='apagar' && algum){ r.sit='atendida'; r.txt=`já não existe${tot>1?'m':''} na ${rev}`; }
          else { r.sit='falhou'; r.txt=o.guids.every(g=>deCriado.has(g)) ? 'depende de uma mudança que falhou' : tot===1 ? `${sel||'a peça'} não existe na ${rev}` : `nenhuma das ${tot} peças existe na ${rev}`; }
        } else {
          if(f) r.sit='parcial';
          r.txt=`${n} de ${tot} peça${tot===1?'':'s'}`+(f?(o.op==='apagar'?` · ${f} já não existe${f>1?'m':''}`:` · ${f} não existe${f>1?'m':''} na ${rev}`):'');
          if(o.op==='mover'){
            if(feitos.has(l)){ r.sit='atendida'; r.txt=`já está na posição nova na ${rev}`; }
            else if(fora.has(l)) r.aviso=`a peça mudou de lugar na ${rev}: confira`;
            else if(!(+o.dx) && !(+o.dy) && +o.dz) r.aviso=`confira a altura na ${rev}`;
          }
        }
        if(o.op==='apagar' && r.sit!=='falhou') o.guids.forEach(g=>mortos.add(g));
      } else if(o.op==='duplicar'){
        const ci=o.itens||[], ti=t.itens||[], tot=ci.length;
        if(ci.every(i=>base.has(i.guid))){ r.sit='atendida'; r.txt=`a${tot>1?'s cópias já estão':' cópia já está'} na ${rev}`; }
        else {
          const it=[], de=new Set(); ci.forEach((c,k)=>{ const id=achar(c.de); if(id==null || !ti[k]){ if(!r.falta.includes(c.de)) r.falta.push(c.de); return; } de.add(id); const nv=prox(); novos.set(c.guid, nv); it.push({ ...ti[k], de:id, novo:nv }); });
          r.tela={ itens:it, ids:[...de], n:de.size };
          if(!it.length){ r.sit='falhou'; const u=new Set(ci.map(i=>i.de)); r.txt=[...u].every(g=>deCriado.has(g)) ? 'depende de uma mudança que falhou' : u.size===1 ? `${sel||'a peça'} não existe na ${rev}` : `nenhuma peça de origem existe na ${rev}`; }
          else { if(r.falta.length) r.sit='parcial'; r.txt=`${it.length} de ${tot} cópia${tot===1?'':'s'}`; }
        }
      } else if(o.op==='pavimentos'){
        const tot=o.pavs.length, L=[]; let feito=true;
        for(const q of o.pavs){ const p=pv.get(q.guid); if(!p){ r.falta.push(q.guid); continue; }
          const n={ guid:q.guid, nome:p.nome }; let muda=false;
          if(q.novo){ n.novo=q.novo; if(q.novo!==p.nome) muda=true; p.nome=q.novo; }
          if(q.nova_elev!=null){ if(q.so_cota){ n.z=q.nova_elev; n.so_cota=true; n.de_z=p.elev; if(p.elev==null||Math.abs(p.elev-q.nova_elev)>0.001) muda=true; p.elev=q.nova_elev; }
            else { n.z=q.nova_elev; n.de_z=p.z; n.dz=+(q.nova_elev-(p.z||0)).toFixed(4); if(Math.abs(n.dz)>0.001) muda=true; p.z=q.nova_elev; } }
          if(muda) feito=false; L.push(n); }
        r.tela={ pavs:L, n:L.length };
        if(!L.length){ r.sit='falhou'; r.txt=tot===1?`o pavimento não existe na ${rev}`:`nenhum dos ${tot} pavimentos existe na ${rev}`; }
        else if(feito && !r.falta.length){ r.sit='atendida'; r.txt=`já está assim na ${rev}`; }
        else { if(r.falta.length) r.sit='parcial'; r.txt=`${L.length} de ${tot} pavimento${tot===1?'':'s'}`; if(o.pavs.some(q=>q.nova_elev!=null&&!q.so_cota)) r.aviso=`confira a cota na ${rev}`; }
      } else if(o.op==='prisma'){
        if(base.has(o.guid)){ r.sit='atendida'; r.txt=`já está na ${rev}`; }
        else { const nv=prox(); novos.set(o.guid, nv); r.tela={ novo:nv }; r.txt='posição do IFC'; if(pavs && !pavs.has(o.pav) && ![...pv.values()].some(p=>p.nome===o.pav)) r.aviso=`o pavimento “${o.pav}” não existe na ${rev}: aparece no 3D, mas impede gerar o IFC; apague ou refaça`; }
      } else { r.txt='mesmo deslocamento'; r.aviso=`confira se a ${rev} já veio no marco`; }
      return r;
    });
  }

  function css(){ if(document.getElementById('alvCss')) return; const st=document.createElement('style'); st.id='alvCss'; st.textContent=CSS; document.head.appendChild(st); }
  function fechar(){ if(S&&S.levando) return; const f=document.getElementById('alvFundo'); if(f) f.remove(); S=null; document.removeEventListener('keydown', tecla, true); }
  function tecla(e){ if(e.key==='Escape'){ e.stopPropagation(); fechar(); } }
  const el=id=>document.getElementById(id);

  function linha(l, r){
    const rot=(l.tela&&l.tela.rot)||NOMES[l.op.op]||l.op.op;
    const [ic,cl]= r.sit==='falhou'?['!','wr'] : r.sit==='atendida'?['=','at'] : (r.aviso||(r.sit==='parcial'&&l.op.op!=='apagar'))?['!','wr'] : ['✓','ok'];
    const sel=l.tela&&l.tela.sel&&!r.txt.startsWith(l.tela.sel)&&l.op.op!=='apagar' ? `<small>${esc(l.tela.sel)}</small>` : '';
    return `<tr><td class="i ${cl}">${ic}</td><td>${esc(rot)}${sel}${r.aviso?`<small class="wr">${esc(r.aviso)}</small>`:''}</td><td class="m">${esc(r.txt)}${r.sit==='atendida'?'<br>não vai':''}</td></tr>`;
  }
  function relatorio(){
    const R=S.aj, vai=R.filter(r=>r.sit==='ok'||r.sit==='parcial').length, fal=R.filter(r=>r.sit==='falhou').length, atd=R.filter(r=>r.sit==='atendida').length;
    let fim;
    if(!vai) fim = fal ? `<b>Nenhuma mudança se aplica na ${esc(S.rev)}.</b> As peças não foram achadas pelo GlobalId: o projetista as retirou ou exportou o IFC com GlobalIds novos. Refaça o estudo sobre a ${esc(S.rev)}; o da ${esc(S.revVelha)} continua guardado.`
                       : `<b>Este estudo já foi atendido na ${esc(S.rev)}.</b> Não há nada para levar; se quiser, arquive-o.`;
    else fim=`Cria uma cópia do estudo na <b>${esc(S.rev)}</b>${fal?` (${fal===1?'a mudança que falhou fica marcada':'as '+fal+' mudanças que falharam ficam marcadas'}, para refazer ou apagar)`:''}${atd?`; ${atd===1?'a que o projetista já atendeu não vai':'as '+atd+' que o projetista já atendeu não vão'}`:''}. O estudo da ${esc(S.revVelha)} fica arquivado, só para consulta${S.apts.length?`, e ${S.apts.length===1?'o apontamento ligado a ele passa':'os '+S.apts.length+' apontamentos ligados a ele passam'} para a cópia`:''}.`
      +(S.links?` <span class="wr">${S.links===1?'O link sem conta deste estudo para':'Os '+S.links+' links sem conta deste estudo param'} de abrir: crie outro na cópia.</span>`:'');
    S.cx.querySelector('.bd').innerHTML=`<table>${S.ops.map((l,i)=>linha(l,R[i])).join('')}</table><div class="mini">${fim}</div>`;
    const b=el('alvLevar'); b.style.display=vai?'':'none'; b.disabled=false; el('alvFechar').textContent=vai?'Cancelar':'Fechar';
  }

  async function ler(){
    const { sb }=S, meu=S;
    const [e0,o0,p1,p2]=await Promise.all([
      sb.from('cde_ifc_estudo_auria').select('id,nome,status,atualizado_em,arquivo_id,empreendimento_id').eq('id',S.estudoId).maybeSingle(),
      sb.from('cde_ifc_operacao_auria').select('ordem,op,tela').eq('estudo_id',S.estudoId).order('ordem'),
      S.emp?sb.from('apontamentos').select('id,pontos_json').eq('empreendimento_id',S.emp).contains('pontos_json',JSON.stringify([{ est:S.estudoId }])):{ data:[] },
      S.emp?sb.from('apontamentos').select('id,pontos_json').eq('empreendimento_id',S.emp).contains('pontos_json',JSON.stringify([{ est_b:{ est:S.estudoId } }])):{ data:[] } ]);
    const er=e0.error||o0.error||p1.error||p2.error; if(er) throw er; if(S!==meu) return;
    const e=e0.data; if(!e || e.status!=='ativo') throw new Error('este estudo não está mais ativo');
    S.est=e; S.ops=(o0.data||[]).filter(l=>l&&l.op); if(!S.ops.length) throw new Error('este estudo não tem mudanças para levar');
    S.apts=[...new Map([...(p1.data||[]),...(p2.data||[])].map(a=>[a.id,a])).values()];
    const { data:av }=await sb.from('cde_arquivo_auria').select('id,frag_path,cde_revisao_auria(revisao)').eq('id',e.arquivo_id).maybeSingle();
    if(S!==meu) return; S.velho=av; S.revVelha=(av&&av.cde_revisao_auria&&av.cde_revisao_auria.revisao)||'revisão anterior';
    try{ const { data:lk }=await sb.rpc('ifc_estudo_links',{ p_estudo:S.estudoId }); S.links=(lk||[]).filter(x=>!x.revogado_em&&new Date(x.expira_em)>new Date()).length; }catch(_){ S.links=0; }
    if(S!==meu) return;
    if(S.ops.some(l=>l.op.op==='pavimentos')){ const { data:mt }=await sb.from('cde_arquivo_auria').select('ifc_meta').eq('id',S.arq).maybeSingle(); S.meta=mt&&mt.ifc_meta||null; if(S!==meu) return; }
    const aj=await conferir(S.V.modelos[S.mi].model, S.ops, S.rev);
    if(S!==meu) return; S.aj=aj;
    S.cx.querySelector('.hd small').textContent=e.nome; relatorio();
  }

  // Os pins guardam a posição no espaço do modelo, e a origem interna do 3D pode mudar entre
  // revisões: com apontamento para levar, lê a revisão antiga só para achar essa diferença.
  async function deslocamento(){
    const pins=S.apts.flatMap(a=>a.pontos_json||[]).some(p=>p&&p.est===S.estudoId&&p.lx!=null); if(!pins) return null;
    if(!S.velho||!S.velho.frag_path||!S.url) throw new Error('não achei o 3D da '+S.revVelha+' para reposicionar os pins');
    const K=async m=>{ const k=await m.getCoordinates(); if(!k||![0,1,2].every(i=>isFinite(+k[i]))) throw new Error('modelo sem coordenadas'); return k.slice(0,3).map(Number); };
    const c=await S.B3.abrirRevisaoAntiga(S.V,{ id:'levar:'+S.velho.id, nome:S.revVelha, url:()=>S.url(S.velho.frag_path) });
    try{ const a=await K(c.model), b=await K(S.V.modelos[S.mi].model); return b.map((v,i)=>v-a[i]); }
    finally{ try{ await S.B3.fecharRevisaoAntiga(S.V); }catch(_){} }
  }

  async function levar(){
    const b=el('alvLevar'), er=el('alvEr'), meu=S; er.textContent=''; b.disabled=true; b.textContent='Levando…'; S.levando=true;
    try{
      const desl=await deslocamento();
      const aj=S.aj.map(({ txt, ...r })=>r);
      const { data, error }=await S.sb.rpc('ifc_estudo_levar',{ p_estudo:S.estudoId, p_arquivo:S.arq, p_visto:S.est.atualizado_em, p_ajustes:aj, p_desl:desl });
      if(error) throw error;
      const pronto=S.pronto, ret={ ...data, de:S.revVelha, para:S.rev }; S.levando=false; fechar(); if(pronto) await pronto(ret);
    }catch(e){ if(S!==meu) return; S.levando=false; b.disabled=false; b.textContent='Levar para a '+S.rev; er.textContent='Não levou: '+(e.message||e); }
  }

  // Revisões do documento com 3D pronto (sem as devolvidas), da mais nova para a mais antiga.
  async function revisoes(sb, docs){
    const { data:rv, error }=await sb.from('cde_revisao_auria').select('id,documento_id,revisao,recebido_em,status,deriva_de').in('documento_id', docs); if(error) throw error;
    const ok=(rv||[]).filter(r=>r.status!=='DEVOLVIDO'); if(!ok.length) return { todas:rv||[], prontas:[] };
    const { data:aq, error:e2 }=await sb.from('cde_arquivo_auria').select('id,revisao_id').in('revisao_id', ok.map(r=>r.id)).eq('frag_status','pronto').is('removido_em',null); if(e2) throw e2;
    const de=new Map(ok.map(r=>[r.id,r]));
    return { todas:rv||[], prontas:(aq||[]).map(x=>({ arq:x.id, ...de.get(x.revisao_id) })).sort((x,y)=>new Date(y.recebido_em)-new Date(x.recebido_em)) };
  }
  // Estudos ativos de revisões ANTERIORES que podem ser levados para cada arquivo. alvos = [{ arq, doc }].
  // Fora: sem mudanças e os que já viraram revisão da qual a de destino nasceu. Devolve { arq:[{ id,nome,arq,rev,n,criado_por,criado_nome }] }.
  async function anteriores({ sb, emp, alvos }){
    const out={}; alvos=(alvos||[]).filter(a=>a.arq&&a.doc); if(!emp||!alvos.length) return out;
    const { data:es, error }=await sb.from('cde_ifc_estudo_auria').select('id,arquivo_id,nome,criado_por,criado_nome,criado_em').eq('empreendimento_id',emp).eq('status','ativo').order('criado_em'); if(error) throw error;
    const alvoSet=new Set(alvos.map(a=>a.arq)); if(!(es||[]).some(e=>!alvoSet.has(e.arquivo_id))) return out;
    const ids=es.map(e=>e.id);
    const [R, { data:ops }, { data:gs }]=await Promise.all([ revisoes(sb,[...new Set(alvos.map(a=>a.doc))]),
      sb.from('cde_ifc_operacao_auria').select('estudo_id').in('estudo_id',ids),
      sb.from('cde_ifc_geracao_auria').select('estudo_id,revisao_id,status').in('estudo_id',ids).eq('tipo','revisao') ]);
    const n={}; (ops||[]).forEach(o=>{ n[o.estudo_id]=(n[o.estudo_id]||0)+1; });
    const rev=new Map(R.todas.map(r=>[r.id,r])), pr=new Map(R.prontas.map(r=>[r.arq,r]));
    for(const a of alvos){
      const t=pr.get(a.arq); if(!t) continue;
      const linha=new Set(); for(let r=rev.get(t.id); r && !linha.has(r.id); r=rev.get(r.deriva_de)) linha.add(r.id);
      const L=es.filter(e=>{ const v=pr.get(e.arquivo_id); return v && v.documento_id===t.documento_id && new Date(v.recebido_em)<new Date(t.recebido_em) && n[e.id]
        && !(gs||[]).some(g=>g.estudo_id===e.id && g.status!=='erro' && linha.has(g.revisao_id)); });
      if(L.length) out[a.arq]=L.map(e=>({ id:e.id, nome:e.nome, arq:e.arquivo_id, rev:pr.get(e.arquivo_id).revisao, n:n[e.id], criado_por:e.criado_por, criado_nome:e.criado_nome }));
    }
    return out;
  }
  function resumo(r){   // frase única para os dois lados
    const L=[`Estudo levado para a ${r.para}: ${r.levadas} mudança${r.levadas===1?'':'s'}`];
    if(r.falhas) L.push(`${r.falhas} não se aplic${r.falhas===1?'ou (fica marcada)':'aram (ficam marcadas)'}`);
    if(r.atendidas) L.push(`${r.atendidas} já atendida${r.atendidas===1?'':'s'}`);
    if((r.apontamentos||[]).length) L.push(`${r.apontamentos.length} apontamento${r.apontamentos.length===1?' acompanhou':'s acompanharam'}`);
    return L.join(' · ')+'.';
  }

  window.AuriaEstLevar = {
    revisoes, anteriores, resumo,
    async abrir(o){
      if(!o||!o.sb||!o.B3||!o.V||!o.estudoId||!o.arq||!o.V.modelos[o.mi]) return;
      css(); fechar(); if(S) return;
      S={ ...o, rev:o.rev||'revisão nova', apts:[], links:0 };
      const f=document.createElement('div'); f.id='alvFundo';
      f.innerHTML=`<div id="alvCx" role="dialog" aria-label="Levar o estudo para a revisão nova">
        <div class="hd">◇ Levar o estudo para a ${esc(S.rev)}<small></small><button class="x" title="Fechar">✕</button></div>
        <div class="bd"><div class="mini" style="margin:4px 0">Conferindo as mudanças na ${esc(S.rev)}…</div></div>
        <div class="ft"><span class="er" id="alvEr"></span><button class="bt" id="alvFechar">Cancelar</button><button class="bt p" id="alvLevar" disabled>Levar para a ${esc(S.rev)}</button></div></div>`;
      document.body.appendChild(f); S.cx=el('alvCx');
      f.querySelector('.x').onclick=fechar; el('alvFechar').onclick=fechar; el('alvLevar').onclick=levar;
      document.addEventListener('keydown', tecla, true);
      const meu=S; try{ await ler(); }catch(e){ if(S!==meu) return; S.cx.querySelector('.bd').innerHTML=`<div class="mini">Não conferiu: ${esc(e.message||e)}.</div>`; el('alvLevar').style.display='none'; el('alvFechar').textContent='Fechar'; }
    },
    conferir:(B3,V,m,ops,rev,meta)=>{ const ant=S; S={ B3, V, meta }; return conferir(m, ops, rev).finally(()=>{ S=ant; }); }   // para testes
  };
})();
