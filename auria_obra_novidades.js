// ── Novidades da obra (item 235a) ───────────────────────────────────────────
//  O que chegou para a obra nos últimos 60 dias, igual em qualquer aparelho:
//   • rev — revisão liberada no CDE (A1, B1, As built). O RDO arquivado também é
//           documento liberado, mas é da própria obra: fica de fora.
//   • apt — status ou resposta em apontamento (os da obra e os públicos)
//   • dia — registro do Diário do Projeto em que a pessoa foi marcada
//  "Lido" mora em apt_leitura_auria com o prefixo 'nov:' (a tabela aceita qualquer
//  chave de texto; os alertas usam o id do apontamento e 'seg:'):
//   nov:rev:<id> · nov:apt:<id>:<tamanho do histórico>-<mensagens> · nov:dia:<id>
//   nov:ate:<data> = "marcar todas": vale para toda revisão liberada até ali.
//   nov-ini        = primeira vez da pessoa nesta obra: o que tem mais de 7 dias
//                    já entra como lido, para ninguém começar com dezenas de avisos.
//  Só lê e grava leitura. Usado pelo App Obra (lista) e pelo CDE (contador).
(function(){
  const DIAS=60, LIB=['A1','B1','AS_BUILT'];
  const limpa=t=>String(t||'').replace(/[\u{1F000}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu,'').replace(/\s+/g,' ').trim();
  const dataBr=s=>{ const m=/^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(s||'')); return m?new Date(+m[3],+m[2]-1,+m[1]):null; };
  const ts=s=>{ const t=Date.parse(s||''); return isNaN(t)?0:t; };
  const lote=(a,n)=>{ const o=[]; for(let i=0;i<a.length;i+=n) o.push(a.slice(i,i+n)); return o; };
  const ok=r=>{ if(r.error) throw r.error; return r.data||[]; };

  async function revisoes(sb,emp,desde){
    const l=ok(await sb.from('cde_revisao_auria')
      .select('id,revisao,status,aprovado_em,recebido_em,documento_id,cde_documento_auria!inner(id,codigo,titulo,disciplina,tipo,arquivado,empreendimento_id),cde_arquivo_auria(id,extensao,eh_principal,removido_em)')
      .eq('cde_documento_auria.empreendimento_id',emp).in('status',LIB).gte('aprovado_em',desde.toISOString())
      .order('aprovado_em',{ascending:false}).limit(500))
      .filter(r=>{ const d=r.cde_documento_auria; return d && !d.arquivado && d.tipo!=='rdo'; });
    // A revisão anterior de cada documento (se a pessoa puder vê-la), para dizer o que foi substituído.
    const ant={};
    for(const ids of lote([...new Set(l.map(r=>r.documento_id))],100)){
      try{ ok(await sb.from('cde_revisao_auria').select('id,documento_id,revisao,recebido_em').in('documento_id',ids)).forEach(r=>(ant[r.documento_id]=ant[r.documento_id]||[]).push(r)); }catch(_){}
    }
    return l.map(r=>{
      const d=r.cde_documento_auria, arq=(r.cde_arquivo_auria||[]).filter(a=>!a.removido_em);
      const p=(ant[d.id]||[]).filter(x=>x.id!==r.id && ts(x.recebido_em)<ts(r.recebido_em)).sort((a,b)=>ts(b.recebido_em)-ts(a.recebido_em))[0];
      const acha=e=>arq.filter(a=>String(a.extensao||'').toLowerCase()===e).sort((a,b)=>(b.eh_principal?1:0)-(a.eh_principal?1:0))[0];
      const ifc=acha('ifc');
      return { key:'nov:rev:'+r.id, tipo:'rev', ts:ts(r.aprovado_em), doc:d.id, rev:r.id, cod:d.codigo||'', revisao:r.revisao||'', titulo:d.titulo||'', disc:d.disciplina||'',
        troca:p?p.revisao:'', ressalva:r.status==='B1', asbuilt:r.status==='AS_BUILT', pdf:!!acha('pdf'), ifc:ifc?ifc.id:null };
    });
  }

  async function apontamentos(sb,emp,desde,eu,apts){
    const l=(apts||ok(await sb.from('apontamentos').select('id,titulo,status,criado_por_papel,visibilidade,log_json,atualizado_em').eq('empreendimento_id',emp).limit(1000)))
      .filter(a=>a.criado_por_papel==='obra' || (a.visibilidade||'Público')==='Público');
    const msg={}, daObra=l.filter(a=>a.criado_por_papel==='obra').map(a=>a.id);
    for(const ids of lote(daObra,150)){
      try{
        const th=ok(await sb.from('threads_auria').select('id,apontamento_id').eq('tipo','apontamento').eq('empreendimento_id',emp).in('apontamento_id',ids));
        if(!th.length) continue; const de={}; th.forEach(t=>de[t.id]=t.apontamento_id);
        ok(await sb.from('mensagens_auria').select('thread_id,de,autor_nome,texto,criado_em').in('thread_id',th.map(t=>t.id)).gte('criado_em',desde.toISOString()).order('criado_em'))
          .forEach(m=>{ if(m.de!=='obra') (msg[de[m.thread_id]]=msg[de[m.thread_id]]||[]).push(m); });
      }catch(_){}
    }
    const out=[];
    l.forEach(a=>{
      const log=Array.isArray(a.log_json)?a.log_json:[];
      // O que outra pessoa escreveu no histórico; a 1ª linha é a criação e "sistema" é automático.
      const alheio=log.map((e,i)=>({e,i,d:dataBr(e.data)})).filter(x=>x.i>0 && x.e.tipo!=='sistema' && x.d && x.d>=desde && (x.e.autor||x.e.usuario||'')!==eu.nome);
      const m=msg[a.id]||[]; if(!alheio.length && !m.length) return;
      const ul=alheio[alheio.length-1], um=m[m.length-1]; let quem='', txt='', t=0;
      if(ul){ const mesmo=alheio.filter(x=>x.e.data===ul.e.data); quem=ul.e.autor||ul.e.usuario||''; txt=mesmo.map(x=>limpa(x.e.texto).replace(/\.$/,'')).filter(Boolean).join(' · '); t=ul.d.getTime(); }
      if(um && ts(um.criado_em)>=t){ quem=um.autor_nome||'Coordenação'; txt='“'+limpa(um.texto).slice(0,160)+'”'; t=ts(um.criado_em); }
      out.push({ key:'nov:apt:'+a.id+':'+(alheio.length?alheio[alheio.length-1].i:0)+'-'+m.length, tipo:'apt', ts:t, apt:a.id, cod:a.id, titulo:a.titulo||'Sem título', status:a.status||'', quem, txt });
    });
    return out;
  }

  async function marcados(sb,emp,desde){
    return ok(await sb.rpc('diario_meus_marcados')).filter(m=>m.empreendimento_id===emp && (ts(m.marcado_em)>=desde.getTime() || (m.situacao!=='baixado' && !m.ciente_em)))
      .map(m=>({ key:'nov:dia:'+m.item_id, tipo:'dia', ts:ts(m.marcado_em), item:m.item_id, cod:m.codigo||'', titulo:m.titulo||'', critico:!!m.critico, ciente:!!m.ciente_em, visto:!!m.visto_em }));
  }

  // op: { sb, emp, user:{id,nome}, apts (opcional, para não buscar de novo), consulta }
  // consulta = coordenação olhando a obra: vê a lista, mas nada conta como não lido.
  // Falha de uma fonte não derruba as outras: volta em `falhas`.
  async function carregar(op){
    const {sb,emp,user}=op, desde=new Date(Date.now()-DIAS*864e5), falhas=[];
    const tenta=(n,p)=>p.catch(e=>{ falhas.push(n); console.warn('novidades '+n+':',(e&&e.message)||e); return []; });
    const [r,a,d,l]=await Promise.all([
      tenta('revisões',revisoes(sb,emp,desde)), tenta('apontamentos',apontamentos(sb,emp,desde,user,op.apts)), tenta('diário',marcados(sb,emp,desde)),
      tenta('leituras',sb.from('apt_leitura_auria').select('apontamento_id,lido_em').eq('empreendimento_id',emp).eq('usuario_id',user.id)
        .like('apontamento_id','nov%').or('apontamento_id.eq.nov-ini,lido_em.gte.'+new Date(Date.now()-(DIAS+30)*864e5).toISOString().slice(0,10)).order('lido_em',{ascending:false}).limit(1000).then(ok))]);
    const lidos=new Set(l.map(x=>x.apontamento_id)); let ate=0;
    lidos.forEach(k=>{ if(k.startsWith('nov:ate:')) ate=Math.max(ate,ts(k.slice(8))); });
    let ini=(l.find(x=>x.apontamento_id==='nov-ini')||{}).lido_em;
    if(!ini && !op.consulta && !falhas.includes('leituras')){ ini=new Date().toISOString(); gravar(op,['nov-ini']).catch(e=>console.warn('novidades:',e.message||e)); }
    const base=ini?ts(ini)-7*864e5:0;
    const itens=[].concat(r,a,d).sort((x,y)=>y.ts-x.ts);
    itens.forEach(i=>{ i.lido=!!op.consulta || i.ts<=base || lidos.has(i.key) || (i.tipo==='rev' && i.ts<=ate) || (i.tipo==='dia' && i.visto); });
    return { itens, falhas };
  }
  const novos=n=>n?n.itens.filter(i=>!i.lido).length:0;

  async function gravar(op,chaves){
    if(!chaves.length || op.consulta) return;
    const {error}=await op.sb.from('apt_leitura_auria').upsert(chaves.map(k=>({empreendimento_id:op.emp,apontamento_id:k,usuario_id:op.user.id})),
      {onConflict:'empreendimento_id,apontamento_id,usuario_id',ignoreDuplicates:true});
    if(error) throw error;
  }
  async function ler(op,itens){ const l=itens.filter(i=>!i.lido); await gravar(op,l.map(i=>i.key)); l.forEach(i=>i.lido=true); }
  async function lerTudo(op,n){
    const l=n.itens.filter(i=>!i.lido), rv=l.filter(i=>i.tipo==='rev'), ch=l.filter(i=>i.tipo!=='rev').map(i=>i.key);
    if(rv.length) ch.push('nov:ate:'+new Date(Math.max(...rv.map(i=>i.ts))).toISOString());
    await gravar(op,ch); l.forEach(i=>i.lido=true);
  }

  // Revisões do mesmo dia e da mesma disciplina viram uma linha só.
  function agrupar(itens){
    const g=[], m={};
    itens.forEach(i=>{ if(i.tipo!=='rev'){ g.push({itens:[i]}); return; }
      const k=i.disc+'|'+new Date(i.ts).toDateString()+'|'+i.lido; if(m[k]) m[k].itens.push(i); else g.push(m[k]={chave:k,itens:[i]}); });
    return g;
  }
  window.AuriaObraNov={ carregar, novos, ler, lerTudo, agrupar, DIAS };
})();
