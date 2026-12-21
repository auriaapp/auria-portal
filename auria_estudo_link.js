// ============================================================================
//  auria_estudo_link.js — "Compartilhar estudo por link" (E3a · backlog 245)
//  Janela comum do editor_ifc e do App: cria link SÓ LEITURA do estudo para quem
//  não tem conta (v.html?e=token), lista os links do estudo com aberturas e revoga.
//  Regras no servidor (RPCs ifc_estudo_link_criar / ifc_estudo_links /
//  ifc_estudo_link_revogar): autor do estudo ou coordenador cria; para quem + e-mail
//  + motivo obrigatórios; 3/7/15/30 dias; revogar a qualquer hora; cada abertura
//  fica registrada. O link mora no acesso temporário do CDE (cde_acesso_temp_auria).
//  Uso: AuriaEstLink.abrir({ sb, estudo:{ id, nome }, modelo:'EST · R05-E2' })
// ============================================================================
(function(){
  const CSS = `
  #aelFundo{position:fixed;inset:0;z-index:99990;background:rgba(5,10,20,.62);display:flex;align-items:center;justify-content:center;padding:14px}
  #aelCx{width:min(520px,100%);max-height:92vh;display:flex;flex-direction:column;background:#16213A;border:1px solid #2C3B5C;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.5);color:#E7EDF8;font:12.5px "Segoe UI",system-ui,sans-serif}
  #aelCx .hd{padding:10px 14px;border-bottom:1px solid #2C3B5C;font-weight:800;display:flex;gap:8px;align-items:center}
  #aelCx .hd small{margin-left:auto;color:#8CA0C4;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:60%}
  #aelCx .hd .x{background:none;border:none;color:#8CA0C4;font-size:16px;cursor:pointer;margin-left:6px}
  #aelCx .bd{padding:12px 14px;overflow:auto}
  #aelCx .lb{font-size:10.5px;letter-spacing:.07em;text-transform:uppercase;color:#7FB3D3;font-weight:800;margin:12px 0 5px}
  #aelCx .lb:first-child{margin-top:0}
  #aelCx input,#aelCx textarea{width:100%;box-sizing:border-box;border:1px solid #2C3B5C;border-radius:7px;background:#152036;padding:7px 9px;color:#E7EDF8;font:inherit}
  #aelCx input:focus,#aelCx textarea:focus{outline:none;border-color:#F28C28}
  #aelCx textarea{resize:vertical;min-height:52px}
  #aelCx .two{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  #aelCx .chips{display:flex;gap:6px;flex-wrap:wrap}
  #aelCx .chip{border:1px solid #2C3B5C;border-radius:14px;padding:4px 11px;color:#cbd5e1;background:#152036;cursor:pointer;user-select:none}
  #aelCx .chip.on{border-color:#F28C28;background:rgba(242,140,40,.14);color:#E7EDF8}
  #aelCx .mini{color:#8CA0C4;font-size:11.5px;line-height:1.5;margin-top:8px}
  #aelCx .ft{padding:10px 14px;border-top:1px solid #2C3B5C;display:flex;gap:8px;justify-content:flex-end;align-items:center}
  #aelCx .ft .er{color:#F87171;font-size:11.5px;margin-right:auto}
  #aelCx .bt{border:1px solid #2C3B5C;border-radius:7px;padding:6px 12px;background:#152036;color:#cbd5e1;font:inherit;cursor:pointer}
  #aelCx .bt:hover{border-color:#F28C28}
  #aelCx .bt.p{background:#F28C28;border-color:#F28C28;color:#1a1205;font-weight:800}
  #aelCx .bt:disabled{opacity:.5;cursor:default}
  #aelCx .bt.sm{padding:3px 9px;font-size:11.5px}
  #aelCx .lnk{display:flex;gap:6px;align-items:center;margin-top:4px}
  #aelCx .lnk input{font-family:Consolas,"Cascadia Mono",monospace;font-size:11.5px;color:#9DB8FF}
  #aelCx .ok{border:1px solid rgba(52,211,153,.45);background:rgba(52,211,153,.08);border-radius:8px;padding:8px 10px;margin-bottom:10px}
  #aelCx table{width:100%;border-collapse:collapse;margin-top:2px}
  #aelCx td{padding:6px 5px;border-bottom:1px solid #2C3B5C;vertical-align:top}
  #aelCx td.m{font-family:Consolas,"Cascadia Mono",monospace;color:#8CA0C4;font-size:11px;white-space:nowrap}
  #aelCx td small{display:block;color:#8CA0C4;font-size:11px}
  #aelCx .rv{color:#F87171}
  `;
  const esc = s => String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const dt = (s, ano) => { try{ return new Date(s).toLocaleString('pt-BR', ano?{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}:{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}); }catch(_){ return ''; } };
  const URL_BASE = 'https://auria.build/v.html?e=';
  let S = null;   // { sb, estudo, modelo, dias, enviar, novo }

  function css(){ if(document.getElementById('aelCss')) return; const st=document.createElement('style'); st.id='aelCss'; st.textContent=CSS; document.head.appendChild(st); }
  function fechar(){ const f=document.getElementById('aelFundo'); if(f) f.remove(); S=null; document.removeEventListener('keydown', tecla, true); }
  function tecla(e){
    if(e.key!=='Escape') return; e.stopPropagation();
    const dig=['aelNome','aelEmail','aelMot'].some(id=>{ const el=document.getElementById(id); return el && el.value.trim(); });
    if(!dig) fechar();   // com algo digitado, Esc não descarta
  }

  async function copiar(txt){
    try{ await navigator.clipboard.writeText(txt); return true; }
    catch(_){ try{ const t=document.createElement('textarea'); t.value=txt; document.body.appendChild(t); t.select(); const ok=document.execCommand('copy'); t.remove(); return ok; }catch(__){ return false; } }
  }

  function linhaLink(x){
    const agora=Date.now(), ativo=!x.revogado_em && new Date(x.expira_em).getTime()>agora;
    const st = x.revogado_em ? `<span class="rv">revogado ${dt(x.revogado_em)}</span>` : ativo ? `até ${dt(x.expira_em)}` : `<span class="rv">venceu ${dt(x.expira_em)}</span>`;
    const log=(x.log||[]).map(d=>dt(d,true)).join('\n');
    const ab = (x.aberturas||0) ? `${x.aberturas} abertura${x.aberturas===1?'':'s'}<br>${x.ultimo_acesso?'última '+dt(x.ultimo_acesso):''}` : 'nunca aberto';
    return `<tr><td>${esc(x.nome||x.email)}<small>${esc(x.email||'')}</small>${x.motivo?`<small title="${esc(x.motivo)}">${esc(x.motivo.length>70?x.motivo.slice(0,70)+'…':x.motivo)}</small>`:''}</td>
      <td class="m">${st}</td><td class="m" title="${esc(log||'nenhuma abertura')}">${ab}</td>
      <td style="white-space:nowrap;text-align:right">${ativo?`<button class="bt sm" data-c="${esc(x.token)}">Copiar</button>${x.pode_revogar?` <button class="bt sm" data-r="${esc(x.id)}">Revogar</button>`:''}`:''}</td></tr>`;
  }

  async function lista(){
    const box=document.getElementById('aelLista'); if(!box||!S) return;
    const { data, error } = await S.sb.rpc('ifc_estudo_links', { p_estudo:S.estudo.id });
    if(!S) return;
    if(error){ box.innerHTML=`<div class="mini">Não consegui ler os links (${esc(error.message)}).</div>`; return; }
    const L=data||[], at=L.filter(x=>!x.revogado_em && new Date(x.expira_em).getTime()>Date.now()).length;
    const n=document.getElementById('aelN'); if(n) n.textContent = L.length ? `${at} ativo${at===1?'':'s'}` : '';
    box.innerHTML = L.length ? `<table>${L.map(linhaLink).join('')}</table><div class="mini">Passe o mouse sobre as aberturas para ver data e hora de cada uma. Os mesmos links aparecem em “Acessos externos” do painel, como ◇ estudo.</div>`
                             : '<div class="mini">Nenhum link criado para este estudo.</div>';
    box.querySelectorAll('[data-c]').forEach(b=>b.onclick=async()=>{ const ok=await copiar(URL_BASE+b.dataset.c); b.textContent=ok?'Copiado ✓':'Não copiou'; setTimeout(()=>{ b.textContent='Copiar'; },1800); });
    box.querySelectorAll('[data-r]').forEach(b=>b.onclick=async()=>{
      if(!confirm('Revogar este link agora? Quem tiver o link não consegue mais abrir o estudo.')) return;
      b.disabled=true; const { error:e2 } = await S.sb.rpc('ifc_estudo_link_revogar', { p_id:b.dataset.r });
      if(e2){ alert('Não revogou: '+e2.message); b.disabled=false; return; } lista(); });
  }

  function corpo(){
    const novo = S.novo ? `<div class="ok"><b>Link criado</b>${S.novo.enviado?' e enviado por e-mail':''} · vale até ${dt(S.novo.expira_em, true)}
        <div class="lnk"><input id="aelUrl" readonly value="${esc(S.novo.link)}"><button class="bt p sm" id="aelCop">${S.novo.copiado?'Copiado ✓':'Copiar'}</button></div></div>` : '';
    return `${novo}
      <div class="lb">Para quem</div>
      <div class="two"><input id="aelNome" placeholder="Nome (ex.: Eng. Carla)" maxlength="120"><input id="aelEmail" type="email" placeholder="e-mail" maxlength="160"></div>
      <div class="lb">Motivo</div>
      <textarea id="aelMot" maxlength="600" placeholder="Ex.: avaliar a mudança do P12 antes da reunião de 23/12"></textarea>
      <div class="lb">Vale por</div>
      <div class="chips" id="aelDias">${[3,7,15,30].map(d=>`<span class="chip${S.dias===d?' on':''}" data-d="${d}">${d} dias</span>`).join('')}</div>
      <div class="lb">Como entregar</div>
      <div class="chips" id="aelEnv"><span class="chip${S.enviar?'':' on'}" data-e="0">Copiar o link</span><span class="chip${S.enviar?' on':''}" data-e="1">Copiar e mandar por e-mail (auria.build)</span></div>
      <div class="mini">Só leitura. Quem abre vê o modelo do projetista com as mudanças do estudo, a lista das mudanças e quem fez. Não baixa arquivo. Você pode revogar quando quiser; cada abertura fica registrada.</div>
      <div class="lb" style="margin-top:16px">Links deste estudo <span id="aelN" style="color:#8CA0C4;text-transform:none;letter-spacing:0;font-weight:400"></span></div>
      <div id="aelLista"><div class="mini">Carregando…</div></div>`;
  }

  function montar(){
    const cx=document.getElementById('aelCx'); if(!cx||!S) return;
    cx.querySelector('.bd').innerHTML=corpo();
    cx.querySelectorAll('#aelDias .chip').forEach(c=>c.onclick=()=>{ S.dias=+c.dataset.d; cx.querySelectorAll('#aelDias .chip').forEach(x=>x.classList.toggle('on', x===c)); });
    cx.querySelectorAll('#aelEnv .chip').forEach(c=>c.onclick=()=>{ S.enviar=c.dataset.e==='1'; cx.querySelectorAll('#aelEnv .chip').forEach(x=>x.classList.toggle('on', x===c)); });
    const cop=document.getElementById('aelCop'); if(cop) cop.onclick=async()=>{ const ok=await copiar(S.novo.link); cop.textContent=ok?'Copiado ✓':'Não copiou'; };
    lista();
  }

  async function gerar(){
    const er=document.getElementById('aelEr'), bt=document.getElementById('aelGerar');
    const nome=(document.getElementById('aelNome').value||'').trim(), email=(document.getElementById('aelEmail').value||'').trim(), mot=(document.getElementById('aelMot').value||'').trim();
    const falta = nome.length<2 ? 'Escreva para quem é o link.' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? 'E-mail inválido.' : mot.length<5 ? 'Escreva o motivo.' : '';
    if(falta){ er.textContent=falta; return; }
    er.textContent=''; bt.disabled=true; bt.textContent='Gerando…';
    const { data, error } = await S.sb.rpc('ifc_estudo_link_criar', { p_estudo:S.estudo.id, p_nome:nome, p_email:email, p_motivo:mot, p_dias:S.dias, p_enviar:!!S.enviar });
    if(!S) return;
    bt.disabled=false; bt.textContent='Gerar link';
    if(error){ er.textContent='Não gerou: '+error.message; return; }
    const copiado = await copiar(data.link);
    S.novo={ ...data, enviado:!!S.enviar, copiado }; montar();
  }

  window.AuriaEstLink = {
    abrir(o){
      if(!o || !o.sb || !o.estudo || !o.estudo.id) return;
      css(); fechar();
      S={ sb:o.sb, estudo:o.estudo, modelo:o.modelo||'', dias:7, enviar:false, novo:null };
      const f=document.createElement('div'); f.id='aelFundo';
      f.innerHTML=`<div id="aelCx" role="dialog" aria-label="Compartilhar estudo por link">
        <div class="hd">🔗 Compartilhar por link<small>◇ ${esc(o.estudo.nome||'')}${S.modelo?' · '+esc(S.modelo):''}</small><button class="x" title="Fechar">✕</button></div>
        <div class="bd"></div>
        <div class="ft"><span class="er" id="aelEr"></span><button class="bt" id="aelFechar">Fechar</button><button class="bt p" id="aelGerar">Gerar link</button></div></div>`;
      document.body.appendChild(f);
      // janela com campos: NÃO fecha pelo fundo (memória segOv) — só ✕, Fechar ou Esc
      f.querySelector('.x').onclick=fechar; f.querySelector('#aelFechar').onclick=fechar; f.querySelector('#aelGerar').onclick=gerar;
      document.addEventListener('keydown', tecla, true);
      montar();
      setTimeout(()=>{ const n=document.getElementById('aelNome'); if(n) n.focus(); }, 30);
    },
    fechar
  };
})();
