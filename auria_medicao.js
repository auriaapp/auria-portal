// ============================================================================
//  MEDIÇÃO 3D — módulo único da trena do App e do CDE (backlog 151)
//  --------------------------------------------------------------------------
//  Modos: Entre planos, Vão em 1 clique, Ponto a ponto, Ortogonal e Nível.
//  Não conhece a página: recebe a cena e os modelos Fragments já carregados.
//    criarMedicao({ T, scene, camera, canvas, cont, renderer, controls,
//      modelos:()=>[{model,visivel,nome,disciplina}], dica(t), mudou(),
//      encaixe:()=>bool, sombra:()=>bool, temCorte:()=>bool,
//      nivelTexto:(p)=>'+1,55 m', marcarNivel:(p)=>void, topo:()=>({x,y}) })
//  A página chama quadro() a cada quadro, logo DEPOIS do render, e descartar()
//  antes de soltar o visualizador.
//  Encaixe: ganha o ponto mais perto do CURSOR, e só se estiver visível. O
//  raycastWithSnapping do Fragments sozinho escolhia canto antes de face, o mais
//  perto da câmera, e disciplina por disciplina: pegava ponto atrás da parede.
// ============================================================================
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

const LAR=0xE8960A, TEAL=0x22D3EE, OK=0x34D399, RED=0xF87171, ROXO=0xA78BFA;
const G=Math.PI/180, TOL=0.5*G;                       // faces a menos de 0,5° contam como paralelas
const hex=c=>'#'+c.toString(16).padStart(6,'0');
export const fmt=d=>!isFinite(d)?'—':d<1?(d*100).toFixed(1).replace('.',',')+' cm':d.toFixed(d<10?3:2).replace('.',',')+' m';

export const MODOS={ planos:'Entre planos', vao:'Vão em 1 clique', ponto:'Ponto a ponto', orto:'Ortogonal', nivel:'Nível' };
const CSS=`.mdTip{position:absolute;z-index:5;pointer-events:none;display:none;background:rgba(11,20,36,.94);border:1px solid rgba(255,255,255,.18);border-radius:8px;padding:5px 9px;font-size:12px;line-height:1.4;white-space:nowrap;box-shadow:0 4px 14px rgba(0,0,0,.45);color:#E7EDF8;max-width:92%}
.mdTip .t{font-weight:700;display:flex;gap:6px;align-items:center}.mdTip .t i{width:8px;height:8px;border-radius:50%;flex:none}.mdTip .d{color:#9FB2D4;font-size:11px;overflow:hidden;text-overflow:ellipsis}.mdTip .v{font-family:Consolas,"Cascadia Mono",monospace;font-size:15px;font-weight:700}
.mdTip kbd,.mdFaixa kbd{font-family:Consolas,"Cascadia Mono",monospace;font-size:10.5px;border:1px solid rgba(255,255,255,.25);border-radius:4px;padding:0 4px;color:#E7EDF8;background:none}
.mdCota{position:absolute;z-index:3;transform:translate(-50%,-50%);background:rgba(232,150,10,.95);color:#231703;font-size:11px;font-weight:700;padding:2px 4px 2px 8px;border-radius:5px;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,.4);display:flex;gap:4px;align-items:center}
.mdCota.prev{display:none;background:rgba(11,20,36,.94);color:#FFC37A;border:1px dashed #E8960A;padding:2px 8px;pointer-events:none}
.mdCota b.x{cursor:pointer;font-weight:800;font-size:13px;line-height:1;opacity:.65;padding:0 2px}
.mdLupa{position:absolute;right:12px;bottom:12px;width:150px;height:150px;border-radius:50%;border:1px solid rgba(255,255,255,.35);z-index:4;display:none;box-shadow:0 4px 18px rgba(0,0,0,.5);pointer-events:none}
.mdFaixa{position:absolute;z-index:6;display:none;gap:8px;align-items:center;padding:5px 8px;background:rgba(15,23,42,.8);border:1px solid rgba(255,255,255,.1);border-radius:8px;font-size:11.5px;color:#B9C6DE;flex-wrap:wrap}
.mdFaixa .mdCh{border:1px solid rgba(255,255,255,.18);background:none;color:#B9C6DE;border-radius:14px;padding:2px 9px;font:inherit;font-size:11.5px;cursor:pointer;display:inline-flex;gap:5px;align-items:center}
.mdFaixa .mdCh i{width:8px;height:8px;border-radius:50%;opacity:.35}.mdFaixa .mdCh.on{color:#fff;border-color:rgba(255,255,255,.45)}.mdFaixa .mdCh.on i{opacity:1}`;
const CHAVE='auriaMedicaoModo';
function modoSalvo(){ try{ const m=localStorage.getItem(CHAVE); return MODOS[m]?m:'planos'; }catch(_){ return 'planos'; } }

export function criarMedicao(C){
  if(!document.getElementById('mdCss')){ const st=document.createElement('style'); st.id='mdCss'; st.textContent=CSS; document.head.appendChild(st); }
  const { T, scene, camera, canvas, cont, renderer } = C;
  const v3=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
  const M={ ativo:false, modo:modoSalvo(), filtro:{v:true,m:true,a:true,f:true}, lupa:false, pend:null, atual:null, cotas:[], ms:0, seq:0 };
  let mouse=null, shift=false, ocup=false, prox=null, versao=0, tab=0, tabPos=null, tabLista=null, eixoT=null, dn=null, toque=false, ultToque=null, vivo=true;
  const apoio=new T.Group(), fixo=new T.Group(); apoio.renderOrder=fixo.renderOrder=990; scene.add(apoio,fixo);

  // ── tela ────────────────────────────────────────────────────────────────
  const W=()=>canvas.clientWidth||1, H=()=>canvas.clientHeight||1;
  const local=(cx,cy)=>{ const r=canvas.getBoundingClientRect(); return {x:cx-r.left,y:cy-r.top}; };
  const tela=p=>{ const q=p.clone().project(camera); return {x:(q.x*.5+.5)*W(),y:(-q.y*.5+.5)*H(),z:q.z}; };
  const pxm=p=>2*Math.tan(camera.fov*Math.PI/360)*camera.position.distanceTo(p)/H();
  const rc=new T.Raycaster();
  const raioEm=(x,y)=>{ rc.setFromCamera(new T.Vector2(x/W()*2-1,-(y/H()*2-1)),camera); return rc.ray.clone(); };

  // ── leitura da superfície (Fragments) ───────────────────────────────────
  const vis=()=>C.modelos().filter(x=>x.visivel!==false);
  const mat=x=>{ x.model.object.updateWorldMatrix(true,false); return x.model.object.matrixWorld; };
  async function primeiro(m2, cam=camera){
    const rs=await Promise.all(vis().map(async x=>{ try{ const h=await x.model.raycast({camera:cam,mouse:m2,dom:canvas}); if(h) h.__x=x; return h; }catch(_){ return null; } }));
    let b=null; rs.forEach(h=>{ if(h&&h.point&&(!b||h.distance<b.distance)) b=h; }); return b;
  }
  async function todos(m2){
    const rs=await Promise.all(vis().map(async x=>{ try{ return ((await x.model.raycastAll({camera,mouse:m2,dom:canvas}))||[]).map(h=>(h.__x=x,h)); }catch(_){ return []; } }));
    return rs.flat().filter(h=>h&&h.point&&h.normal).sort((a,b)=>a.distance-b.distance);
  }
  const chave=v=>Math.round(v.x*2e3)+','+Math.round(v.y*2e3)+','+Math.round(v.z*2e3);   // 0,5 mm
  function contorno(tris){
    const e=new Map();
    tris.forEach(t=>[[0,1],[1,2],[2,0]].forEach(([i,j])=>{ const a=t[i],b=t[j],ka=chave(a),kb=chave(b); if(ka===kb) return; const k=ka<kb?ka+'|'+kb:kb+'|'+ka; const o=e.get(k); o?o.c++:e.set(k,{a,b,c:1}); }));
    return [...e.values()].filter(x=>x.c===1);
  }
  // Face vinda do raycast: contorno da face + normal, já no mundo.
  function faceDoHit(h){
    const P=h.facePoints, I=h.faceIndices, tris=[]; const m=mat(h.__x);
    if(P&&P.length>=9){ const at=i=>v3(P[3*i],P[3*i+1],P[3*i+2]).applyMatrix4(m); const n=(I&&I.length)?I.length:P.length/3; for(let i=0;i+2<n;i+=3){ const k=q=>I&&I.length?I[q]:q; tris.push([at(k(i)),at(k(i+1)),at(k(i+2))]); } }
    const n=h.normal.clone().normalize(); if(n.dot(camera.position.clone().sub(h.point))<0) n.negate();
    const f={ n, d:n.dot(h.point), tris }; f.arestas=contorno(tris); return f;
  }
  // Geometria da peça (cache): completa faces trianguladas e reconhece tubo.
  const cache=new Map();
  function peca(x, id){
    const k=x.model.modelId+':'+id; let p=cache.get(k); if(p) return p;
    p=(async()=>{
      let geo=[]; try{ geo=await x.model.getItemsGeometry([id]); }catch(_){ return null; }
      const m=mat(x), tris=[]; let n=0;
      for(const g of (geo&&geo[0])||[]) if(g&&g.indices) n+=g.indices.length/3;
      if(!n||n>40000) return null;
      for(const g of geo[0]){ const P=g&&g.positions,I=g&&g.indices; if(!P||!I) continue;
        const M4=m.clone(); const e=g.transform&&g.transform.elements?g.transform.elements:(Array.isArray(g.transform)&&g.transform.length===16?g.transform:null); if(e) M4.multiply(new T.Matrix4().fromArray(e));
        const at=i=>v3(P[3*i],P[3*i+1],P[3*i+2]).applyMatrix4(M4);
        for(let i=0;i+2<I.length;i+=3){ const a=at(I[i]),b=at(I[i+1]),c=at(I[i+2]); const N=b.clone().sub(a).cross(c.clone().sub(a)); const A=N.length(); if(A<1e-10) continue; N.divideScalar(A); const t=[a,b,c]; t.n=N; t.A=A/2; tris.push(t); } }
      return { tris, cil:cilindro(tris) };
    })();
    cache.set(k,p); if(cache.size>400) cache.delete(cache.keys().next().value);
    return p;
  }
  // Tubo reto: normais laterais todas perpendiculares a um eixo e pontos externos no mesmo raio.
  function cilindro(tris){
    if(tris.length<12) return null;
    let S=0; const N=[0,0,0,0,0,0]; tris.forEach(t=>{ const n=t.n; N[0]+=t.A*n.x*n.x; N[1]+=t.A*n.y*n.y; N[2]+=t.A*n.z*n.z; N[3]+=t.A*n.x*n.y; N[4]+=t.A*n.x*n.z; N[5]+=t.A*n.y*n.z; S+=t.A; });
    if(S<=0) return null; let d=v3(.57,.61,.55);
    for(let i=0;i<120;i++){ const x=S*d.x-(N[0]*d.x+N[3]*d.y+N[4]*d.z), y=S*d.y-(N[3]*d.x+N[1]*d.y+N[5]*d.z), z=S*d.z-(N[4]*d.x+N[5]*d.y+N[2]*d.z); d.set(x,y,z).normalize(); }
    const lado=tris.filter(t=>Math.abs(t.n.dot(d))<.05); const AL=lado.reduce((s,t)=>s+t.A,0); if(AL<.8*S) return null;
    const u=Math.abs(d.y)<.9?v3(0,1,0).cross(d).normalize():v3(1,0,0).cross(d).normalize(), w=d.clone().cross(u);
    let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9,s0=1e9,s1=-1e9; const pts=[];
    lado.forEach(t=>t.forEach(p=>{ const a=p.dot(u),b=p.dot(w),s=p.dot(d); pts.push([a,b]); a0=Math.min(a0,a);a1=Math.max(a1,a);b0=Math.min(b0,b);b1=Math.max(b1,b);s0=Math.min(s0,s);s1=Math.max(s1,s); }));
    if(Math.abs((a1-a0)-(b1-b0))>.04*Math.max(a1-a0,b1-b0)) return null;
    const ca=(a0+a1)/2,cb=(b0+b1)/2,r=Math.max(a1-a0,b1-b0)/2; if(r<.003||s1-s0<r*1.2) return null;
    const set=new Set(); let fora=0,meio=0; pts.forEach(([a,b])=>{ const q=Math.hypot(a-ca,b-cb); if(q>r*.955){ fora++; set.add(Math.floor((Math.atan2(b-cb,a-ca)+Math.PI)/(Math.PI/6))); } else if(q>r*1.001||q<r*.955) meio++; });
    if(set.size<8||fora<pts.length*.4) return null;
    // o restante só pode ser a parede interna de um tubo oco (raio único)
    if(meio){ const rs=pts.map(([a,b])=>Math.hypot(a-ca,b-cb)).filter(q=>q<=r*.955); const md=rs.reduce((s,q)=>s+q,0)/rs.length; if(rs.some(q=>Math.abs(q-md)>md*.05+.001)) return null; }
    const o=u.clone().multiplyScalar(ca).addScaledVector(w,cb);
    return { a:o.clone().addScaledVector(d,s0), b:o.clone().addScaledVector(d,s1), d, r };
  }
  const esperar=ms=>new Promise(r=>setTimeout(r,ms,undefined));
  // Leitura completa de um hit: face inteira (ou eixo do tubo), com o nome da peça.
  async function ler(h){
    const o={ p:h.point.clone(), x:h.__x, id:h.localId, f:faceDoHit(h) };
    const pr=h.localId!=null?peca(h.__x,h.localId):Promise.resolve(null);
    const g=await Promise.race([pr,esperar(250)]);
    if(g===undefined) pr.then(()=>{ if(mouse&&M.ativo) pedir(); });          // chegou depois: relê
    if(g){
      if(g.cil){ o.eixo=g.cil; o.pSup=o.p; o.p=noEixo(g.cil,o.p); }
      else if(o.f.tris.length<=2){ const tr=g.tris.filter(t=>Math.abs(t.n.dot(o.f.n))>.99996&&Math.abs(o.f.n.dot(t[0])-o.f.d)<.002); if(tr.length>o.f.tris.length){ o.f.tris=tr; o.f.arestas=contorno(tr); } }
    }
    o.nome=await nomeDe(o); return o;
  }
  // Tubo fino é difícil de acertar com o cursor: se há um tubo visível a até 7 px, lê o eixo dele.
  async function tuboPerto(m2,x,y){
    const rs=(await Promise.all(vis().map(async o=>{ try{ return ((await o.model.raycastWithSnapping({camera,mouse:m2,dom:canvas,snappingClasses:[1]}))||[]).map(r=>(r.__x=o,r)); }catch(_){ return []; } }))).flat();
    const c=[]; rs.forEach(r=>{ if(!r||!r.point||r.localId==null) return; const t=tela(r.point), d=Math.hypot(t.x-x,t.y-y); if(d>7) return; const k=r.__x.model.modelId+':'+r.localId, v=c.find(q=>q.k===k); if(!v) c.push({k,r,d}); else if(d<v.d){ v.d=d; v.r=r; } });
    c.sort((p,q)=>p.d-q.d); let ve=null;
    for(const q of c.slice(0,4)){ const g=await Promise.race([peca(q.r.__x,q.r.localId),esperar(120)]); if(!g||!g.cil) continue; if(2*g.cil.r/pxm(q.r.point)>26) continue; ve=ve||profundidade(x,y); if(!(await ve(q.r.point))) continue; const r=q.r; if(!r.normal) r.normal=camera.position.clone().sub(r.point).normalize(); return r; }
    return null;
  }
  const nomes=new Map();
  async function nomeDe(o){
    const k=o.x.model.modelId+':'+o.id; if(nomes.has(k)) return nomes.get(k);
    let n=''; try{ const d=(await o.x.model.getItemsData([o.id],{attributesDefault:true}))[0]; n=(d&&(d.Name&&d.Name.value||d.ObjectType&&d.ObjectType.value))||''; }catch(_){}
    n=String(n).replace(/:\d{4,}$/,''); if(n.length>46) n=n.slice(0,45)+'…'; const arq=String(o.x.disciplina||o.x.nome||''); const r=(arq.length>14?arq.slice(0,13)+'…':arq)+(n?' · '+n:''); nomes.set(k,r); return r;
  }
  const noEixo=(e,p)=>e.a.clone().addScaledVector(e.d,p.clone().sub(e.a).dot(e.d));

  // ── faixa de opções (embaixo da barra da página) ────────────────────────
  const faixa=document.createElement('div'); faixa.className='mdFaixa'; cont.appendChild(faixa);
  const topoFaixa=()=>faixa.style.display==='none'?60:faixa.offsetTop+faixa.offsetHeight+4;
  function faixaUI(){
    const cel=matchMedia('(pointer:coarse)').matches; let h='';
    if(M.ativo){
      if(M.modo==='ponto'||M.modo==='orto'){ if(!(C.encaixe&&!C.encaixe())) h='<span>Gruda em</span>'+[['v','Canto','#34D399'],['m','Meio','#A78BFA'],['a','Aresta','#22D3EE'],['f','Face','#E8960A']].map(([k,n,c])=>`<button class="mdCh ${M.filtro[k]?'on':''}" data-f="${k}"><i style="background:${c}"></i>${n}</button>`).join('')+(M.modo==='orto'&&!cel?'<span><kbd>Shift</kbd> trava a direção</span>':''); }
      else if(M.modo!=='nivel'&&!cel) h='<span><kbd>Tab</kbd> lê a face de trás</span>'+(M.modo==='vao'?'<span>Mede até a face paralela à frente</span>':'<span><kbd>Esc</kbd> solta o plano A</span>');
    }
    faixa.innerHTML=h; faixa.style.display=h?'flex':'none'; posFaixa();
  }
  function posFaixa(){ if(faixa.style.display==='none') return; const t=C.topo?C.topo():{x:10,y:54}; const l=Math.max(6,t.x)+'px', y=t.y+'px'; if(faixa.style.left!==l) faixa.style.left=l; if(faixa.style.top!==y) faixa.style.top=y; const mw=Math.max(120,W()-Math.max(6,t.x)-10)+'px'; if(faixa.style.maxWidth!==mw) faixa.style.maxWidth=mw; }
  faixa.addEventListener('click',e=>{ const b=e.target.closest('[data-f]'); if(!b) return; M.filtro[b.dataset.f]=!M.filtro[b.dataset.f]; faixaUI(); });
  // ── o que está visível sob o cursor: profundidade desenhada pela placa ──
  const LADO=25, MEIO=12; let rt=null, rt2=null, quad=null;
  //  Com a sombra de contato ligada o composer não pode alternar com um render
  //  direto (corrompe os programas); aí confere o candidato com um raio.
  function profundidade(x,y){
    if(C.sombra&&C.sombra()) return async p=>{ const t=tela(p), r=canvas.getBoundingClientRect(); if(t.x<1||t.y<1||t.x>W()-1||t.y>H()-1) return true; const h=await primeiro(new T.Vector2(r.left+t.x,r.top+t.y)); if(!h) return true; const d=camera.position.distanceTo(p); return h.distance>=d-.01-.003*d; };
    if(!rt){
      rt=new T.WebGLRenderTarget(LADO,LADO,{depthBuffer:true}); rt.depthTexture=new T.DepthTexture(LADO,LADO,T.UnsignedIntType);
      rt2=new T.WebGLRenderTarget(LADO,LADO,{type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false});
      const mt=new T.ShaderMaterial({uniforms:{t:{value:rt.depthTexture}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D t;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(t,u).r,0.,0.,1.);}',depthTest:false,depthWrite:false});
      const qs=new T.Scene(); const q=new T.Mesh(new T.PlaneGeometry(2,2),mt); q.frustumCulled=false; qs.add(q); quad={s:qs,c:new T.OrthographicCamera(-1,1,1,-1,0,1)};
    }
    const a=apoio.visible,b=fixo.visible; apoio.visible=fixo.visible=false; M.cotas.forEach(c=>c.g.visible=false);
    const antes=renderer.getRenderTarget(), ax=renderer.autoClear, cp=renderer.clippingPlanes;
    camera.setViewOffset(W(),H(),Math.round(x)-MEIO,Math.round(y)-MEIO,LADO,LADO);
    const buf=new Float32Array(LADO*LADO*4);
    try{ renderer.autoClear=true; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene,camera);
      renderer.clippingPlanes=[]; renderer.setRenderTarget(rt2); renderer.render(quad.s,quad.c); renderer.readRenderTargetPixels(rt2,0,0,LADO,LADO,buf); }
    finally{ camera.clearViewOffset(); renderer.clippingPlanes=cp; renderer.setRenderTarget(antes); renderer.autoClear=ax; apoio.visible=a; fixo.visible=b; M.cotas.forEach(c=>c.g.visible=c.visivel); }
    const n=camera.near,f=camera.far, X0=Math.round(x)-MEIO, Y0=Math.round(y)-MEIO; camera.updateMatrixWorld();
    const z=(px,py)=>{ const i=Math.round(px-X0-.5), j=LADO-1-Math.round(py-Y0-.5); let mx=-1; for(let di=-1;di<=1;di++) for(let dj=-1;dj<=1;dj++){ const ii=i+di,jj=j+dj; if(ii<0||jj<0||ii>=LADO||jj>=LADO) continue; const d=buf[4*(jj*LADO+ii)]; const v=d>=1?Infinity:2*f*n/(f+n-(d*2-1)*(f-n)); if(v>mx) mx=v; } return mx; };
    return p=>{ const t=tela(p), zp=-p.clone().applyMatrix4(camera.matrixWorldInverse).z, zd=z(t.x,t.y); return zd<0?false:zp<=zd+.006+.0012*zp; };
  }
  // ── encaixe novo: o mais perto do cursor, e só o que está visível ───────
  async function snap(m2,x,y){
    const ms=vis(), F=(C.encaixe&&!C.encaixe())?{v:false,m:false,a:false,f:true}:M.filtro;
    const rs=await Promise.all(ms.map(async o=>{ let h=null,s=[]; try{ h=await o.model.raycast({camera,mouse:m2,dom:canvas}); }catch(_){} try{ s=(await o.model.raycastWithSnapping({camera,mouse:m2,dom:canvas,snappingClasses:[0,1]}))||[]; }catch(_){} if(h) h.__x=o; s.forEach(r=>r.__x=o); return {h,s}; }));
    let h=null; rs.forEach(r=>{ if(r.h&&r.h.point&&(!h||r.h.distance<h.distance)) h=r.h; });
    const f=h&&h.normal?faceDoHit(h):null, ry=raioEm(x,y), c=[], vistos=new Set();
    const add=(k,p,lim,peso,ar,o,id)=>{ if(!p) return; const t=tela(p); if(t.z>1) return; const d=Math.hypot(t.x-x,t.y-y); if(d>lim) return; const kk=k+chave(p); if(vistos.has(kk)) return; vistos.add(kk); c.push({k,p:p.clone(),ar,x:o,id,s:d*peso}); };
    const aresta=(a,b,o,id)=>{ const ar={a,b}; if(F.v){ add('v',a,10,.55,null,o,id); add('v',b,10,.55,null,o,id); } if(F.m) add('m',a.clone().add(b).multiplyScalar(.5),9,.7,ar,o,id); if(F.a){ const p=v3(); ry.distanceSqToSegment(a,b,null,p); add('a',p,6,1.3,ar,o,id); } };
    rs.forEach(r=>r.s.forEach(q=>{ if(!q||!q.point) return; if(q.snappingClass===0){ if(F.v) add('v',q.point,10,.55,null,q.__x,q.localId); } else if(q.snappedEdgeP1&&q.snappedEdgeP2) aresta(q.snappedEdgeP1,q.snappedEdgeP2,q.__x,q.localId); }));
    if(f) f.arestas.slice(0,400).forEach(e=>aresta(e.a,e.b,h.__x,h.localId));
    c.sort((a,b)=>a.s-b.s);
    if(c.length){ const ve=profundidade(x,y); for(const r of c.slice(0,C.sombra&&C.sombra()?8:24)) if(await ve(r.p)) return {...r,f,o:r.x}; }
    if(F.f&&h) return { k:'f', p:h.point.clone(), x:h.__x, id:h.localId, f };
    return null;
  }

  // ── contas ──────────────────────────────────────────────────────────────
  function entre(A,B){
    if(!A.eixo&&!B.eixo){ const c=Math.abs(A.f.n.dot(B.f.n)); if(c>=Math.cos(TOL)){ const s=A.f.n.dot(B.p)-A.f.d; return {ok:true,a:A.p,b:A.p.clone().addScaledVector(A.f.n,s),d:Math.abs(s),ch:B.p,tipo:'planos'}; } return {ok:false,ang:Math.acos(Math.min(1,c))/G}; }
    if(A.eixo&&B.eixo){ const c=Math.abs(A.eixo.d.dot(B.eixo.d)); if(c>=Math.cos(TOL)){ const b=noEixo(B.eixo,A.p); return {ok:true,a:A.p,b,d:A.p.distanceTo(b),ch:B.p,tipo:'eixos'}; } return {ok:false,ang:Math.acos(Math.min(1,c))/G}; }
    const P=A.eixo?B:A,E=A.eixo?A:B,c=Math.abs(P.f.n.dot(E.eixo.d));
    if(c<=Math.sin(TOL)){ const s=P.f.n.dot(E.p)-P.f.d; return {ok:true,a:E.p.clone().addScaledVector(P.f.n,-s),b:E.p,d:Math.abs(s),ch:P.p,tipo:'eixo'}; }
    return {ok:false,ang:Math.asin(Math.min(1,c))/G};
  }
  function ate(A,p){ if(A.eixo){ const a=noEixo(A.eixo,p); return {a,b:p,d:a.distanceTo(p)}; } const s=A.f.n.dot(p)-A.f.d; return {a:p.clone().addScaledVector(A.f.n,-s),b:p,d:Math.abs(s),ch:A.p,tipo:'eixo'}; }
  const aux=new T.PerspectiveCamera(1,1,.0005,5000);
  async function vao(o){
    const p0=o.p.clone().addScaledVector(o.f.n,.003); aux.up.set(0,Math.abs(o.f.n.y)>.9?0:1,Math.abs(o.f.n.y)>.9?1:0); aux.position.copy(p0); aux.lookAt(p0.clone().add(o.f.n)); aux.updateMatrixWorld(true);
    const r=canvas.getBoundingClientRect(); const h=await primeiro(new T.Vector2(r.left+r.width/2,r.top+r.height/2),aux);
    if(!h||!h.normal) return {nada:'Nenhuma peça à frente desta face'+(C.temCorte&&C.temCorte()?', dentro do corte':'')};
    const B=await ler(h); if(B.eixo||Math.abs(h.normal.dot(o.f.n))<Math.cos(TOL)) return {nada:'A peça à frente não tem face paralela'};
    const d=Math.abs(o.f.n.dot(h.point)-o.f.d); return {a:o.p,b:o.p.clone().addScaledVector(o.f.n,d),d,B};
  }
  function base(f){ let u=null,L=0; f.arestas.forEach(a=>{ const q=a.b.clone().sub(a.a),l=q.length(); if(l>L){L=l;u=q;} }); if(!u) u=(Math.abs(f.n.y)<.9?v3(0,1,0):v3(1,0,0)).cross(f.n); u.addScaledVector(f.n,-u.dot(f.n)).normalize(); return [u,f.n.clone().cross(u).normalize()]; }
  function orto(A,p){ const n=A.f?A.f.n:v3(0,1,0); let u,w; if(Math.abs(n.y)>.9) [u,w]=A.f?base(A.f):[v3(1,0,0),v3(0,0,1)]; else { w=v3(0,1,0); u=w.clone().cross(n).normalize(); }
    const ax=[[n,'perpendicular à face'],[u,'ao longo da face'],[w,Math.abs(w.y)>.9?'vertical':'transversal à face']], d=p.clone().sub(A.p);
    let b=ax.slice().sort((i,j)=>Math.abs(j[0].dot(d))-Math.abs(i[0].dot(d)))[0]; if(shift&&eixoT) b=eixoT; eixoT=b; const s=b[0].dot(d); return {a:A.p,b:A.p.clone().addScaledVector(b[0],s),d:Math.abs(s),n:b[1],ch:p}; }
  const nivel=p=>C.nivelTexto(p);

  // ── desenho ─────────────────────────────────────────────────────────────
  const limpa=g=>{ g.traverse(o=>{ if(o!==g){ o.geometry?.dispose?.(); o.material?.dispose?.(); } }); g.clear(); };
  const semProf={depthTest:false,depthWrite:false,transparent:true,clippingPlanes:[]};
  function linha(g,pts,cor,esp=2.5,tr={}){ const l=new Line2(new LineGeometry().setPositions(pts.flatMap(p=>p.toArray())),new LineMaterial({color:cor,linewidth:esp,...semProf,resolution:new T.Vector2(W(),H()),...tr})); l.renderOrder=1000; l.frustumCulled=false; if(tr.dashed) l.computeLineDistances(); g.add(l); return l; }
  function ponto(g,p,cor,px=5,geo){ const m=new T.Mesh(geo||new T.SphereGeometry(1,16,12),new T.MeshBasicMaterial({color:cor,...semProf,toneMapped:false})); m.position.copy(p); m.renderOrder=1001; m.frustumCulled=false; m.userData.px=px; m.scale.setScalar(Math.max(1e-6,pxm(p)*px)); g.add(m); return m; }
  // Face acesa: preenche só onde está à vista; o contorno aparece fraco por trás das peças.
  // `atras` (face lida com Tab) acende por inteiro através das peças.
  function malhaFace(g,f,cor,op,atras){ if(!f||!f.tris.length) return; const off=f.n.clone().multiplyScalar(Math.min(.02,pxm(f.tris[0][0])*.6+.002));
    const geo=()=>new T.BufferGeometry().setFromPoints(f.tris.flat().map(p=>p.clone().add(off)));
    const mk=(dt,o)=>{ const m=new T.Mesh(geo(),new T.MeshBasicMaterial({color:cor,opacity:o,side:T.DoubleSide,...semProf,depthTest:dt,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})); m.renderOrder=990; m.frustumCulled=false; g.add(m); };
    if(atras) mk(false,op); else { mk(true,op*1.5); mk(false,op*.18); }
    if(f.arestas.length&&f.arestas.length<4000){ const pts=f.arestas.flatMap(a=>[a.a,a.b].map(p=>p.clone().add(off))); [[true,1],[false,atras?.95:.28]].forEach(([dt,o])=>{ const l=new T.LineSegments(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:cor,...semProf,depthTest:dt,opacity:o,toneMapped:false})); l.renderOrder=995; l.frustumCulled=false; g.add(l); }); } }
  function plaquinha(g,o,cor,px=44){ const f=o.f,[u,w]=base(f),s=pxm(o.p)*px,c=(i,j)=>o.p.clone().addScaledVector(u,i*s).addScaledVector(w,j*s);
    const m=new T.Mesh(new T.BufferGeometry().setFromPoints([c(-1,-1),c(1,-1),c(1,1),c(-1,-1),c(1,1),c(-1,1)]),new T.MeshBasicMaterial({color:cor,opacity:.32,side:T.DoubleSide,...semProf,toneMapped:false})); m.renderOrder=997; m.frustumCulled=false; g.add(m);
    linha(g,[c(-1,-1),c(1,-1),c(1,1),c(-1,1),c(-1,-1)],cor,2); linha(g,[c(-1,0),c(1,0)],cor,1); linha(g,[c(0,-1),c(0,1)],cor,1);
    const pt=o.p.clone().addScaledVector(f.n,s*1.1); linha(g,[o.p,pt],cor,2.5); ponto(g,pt,cor,5,new T.ConeGeometry(1,2.4,16)).quaternion.setFromUnitVectors(v3(0,1,0),f.n); }
  function eixoVis(g,o,cor){ const e=o.eixo, L=e.a.distanceTo(e.b)||1; linha(g,[e.a,e.b],cor,2.5,{dashed:true,dashSize:Math.max(.04,L/40),gapSize:Math.max(.02,L/80)}); const u=(Math.abs(e.d.y)<.9?v3(0,1,0):v3(1,0,0)).cross(e.d).normalize(), w=e.d.clone().cross(u), pts=[]; for(let i=0;i<=40;i++){ const t=i/40*Math.PI*2; pts.push(o.p.clone().addScaledVector(u,Math.cos(t)*e.r).addScaledVector(w,Math.sin(t)*e.r)); } linha(g,pts,cor,2.5); ponto(g,o.p,cor,4); }
  const leitura=(g,o,cor,op=.2,placa=true)=>{ if(o.eixo) eixoVis(g,o,cor); else { malhaFace(g,o.f,cor,op,o.atras); if(placa) plaquinha(g,o,cor); } };
  function cotaVis(g,r,cor){ if(r.a.distanceTo(r.b)>1e-5) linha(g,[r.a,r.b],cor,3); ponto(g,r.a,cor,4); ponto(g,r.b,cor,4); if(r.ch){ const al=r.tipo==='eixo'?r.a:r.b; if(r.ch.distanceTo(al)>.02) linha(g,[al,r.ch],cor,1.4,{dashed:true,dashSize:.08,gapSize:.06,opacity:.8}); } }

  // ── etiquetas ───────────────────────────────────────────────────────────
  const tip=document.createElement('div'); tip.className='mdTip'; cont.appendChild(tip);
  const prevEl=document.createElement('div'); prevEl.className='mdCota prev'; cont.appendChild(prevEl); let prevR=null;
  const lupaEl=document.createElement('canvas'); lupaEl.width=lupaEl.height=300; lupaEl.className='mdLupa'; cont.appendChild(lupaEl); const lc=lupaEl.getContext('2d');
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const tit=(cor,t,d,v)=>`<div class="t"><i style="background:${hex(cor)}"></i>${t}</div>${d?`<div class="d">${d}</div>`:''}${v?`<div class="v" style="color:${hex(cor)}">${v}</div>`:''}`;
  function mostra(x,y,h){ if(!h){ tip.style.display='none'; return; } tip.innerHTML=h+(toque&&M.atual?'<div class="d">Toque de novo no mesmo lugar para fixar</div>':''); tip.style.display='block'; const w=tip.offsetWidth,a=tip.offsetHeight; tip.style.left=Math.max(6,x+62>W()-w-8?x-w-58:x+62)+'px'; tip.style.top=Math.max(8,Math.min(H()-a-8,y-a-34<topoFaixa()?y+34:y-a-34))+'px'; }
  const previa=(r,t)=>{ prevR=r; prevEl.textContent=t||''; prevEl.style.display=r?'flex':'none'; };
  const orient=o=>{ if(o.eixo) return 'Eixo do tubo · Ø'+Math.round(o.eixo.r*2000)+' mm'; const y=o.f.n.y; return y>.98?'Face de topo':y<-.98?'Face de fundo':Math.abs(y)<.02?'Face vertical':'Face inclinada'; };
  const PT={v:['Canto',OK],m:['Meio da aresta',ROXO],a:['Aresta',TEAL],f:['Face',LAR]};

  // ── laço de leitura: uma por vez, sempre a posição mais nova ────────────
  function pedir(e){ if(e) prox=e; else if(mouse) prox={...mouse}; if(!ocup) rodar(); }
  async function rodar(){ ocup=true; while(prox&&M.ativo){ const e=prox; prox=null; const t0=performance.now(); try{ await passo(e); }catch(err){ console.warn('medição:',err); } M.ms=performance.now()-t0; C.tempo&&C.tempo(M.ms); } ocup=false; }
  function apaga(){ limpa(apoio); M.atual=null; previa(null); }
  async function passo(e){
    const ver=++versao, m2=new T.Vector2(e.cx,e.cy), {x,y}=e; const velho=()=>ver!==versao||!M.ativo||!mouse||dn&&dn.arrastou;
    if(M.modo==='planos'||M.modo==='vao'){
      if(tabPos&&Math.hypot(tabPos.x-x,tabPos.y-y)>6){ tab=0; tabPos=null; tabLista=null; }
      let h, alt=' · <kbd>Tab</kbd>';
      if(tab>0){ if(!tabLista){ const l=[]; (await todos(m2)).forEach(q=>{ if(!l.some(o=>o.__x===q.__x&&o.localId===q.localId&&Math.abs(o.distance-q.distance)<.002)) l.push(q); }); tabLista=l; } const n=tabLista.length; h=n?tabLista[tab%n]:null; if(n) alt=` · <kbd>Tab</kbd> ${tab%n+1} de ${n}`; }
      else h=await primeiro(m2);
      if(velho()) return; if(!h||!h.normal){ apaga(); mostra(); return; }
      let o=await ler(h); if(velho()) return; if(!o.eixo&&tab===0){ const q=await tuboPerto(m2,x,y); if(velho()) return; if(q){ const o2=await ler(q); if(velho()) return; if(o2.eixo) o=o2; } } o.atras=tab>0&&tabLista&&tab%tabLista.length>0; const nm=esc(o.nome)+alt;
      if(M.modo==='vao'){
        const r=o.eixo?null:await vao(o); if(velho()) return; apaga();
        if(!r){ leitura(apoio,o,RED); mostra(x,y,tit(RED,'Peça redonda',nm+'<br>Use Entre planos para medir pelo eixo')); }
        else if(r.nada){ leitura(apoio,o,RED); mostra(x,y,tit(RED,r.nada,nm)); }
        else { leitura(apoio,o,TEAL); malhaFace(apoio,r.B.f,OK,.2); cotaVis(apoio,r,LAR); previa(r,fmt(r.d)); M.atual={o,r}; mostra(x,y,tit(TEAL,esc(o.nome),'até '+esc(r.B.nome)+alt,fmt(r.d))); }
        return;
      }
      apaga(); const A=M.pend;
      if(!A){ leitura(apoio,o,TEAL); M.atual={o}; mostra(x,y,tit(TEAL,orient(o),nm)); return; }
      const r=entre(A,o);
      if(r.ok&&r.d<.0005){ mostra(x,y,tit(LAR,o.x===A.x&&o.id===A.id?(A.eixo?'Eixo A fixado':'Plano A fixado'):A.eixo?'Mesmo eixo de A':'Mesmo plano de A',nm)); }
      else if(r.ok){ leitura(apoio,o,OK); cotaVis(apoio,r,LAR); previa(r,fmt(r.d)); M.atual={o,r}; mostra(x,y,tit(OK,r.tipo==='planos'?'Paralela a A':o.eixo?'Eixo paralelo a A · Ø'+Math.round(o.eixo.r*2000)+' mm':'Paralela ao eixo A',nm,fmt(r.d))); }
      else { const q=ate(A,o.p); leitura(apoio,o,RED); cotaVis(apoio,q,LAR); previa(q,fmt(q.d)); M.atual={o,r:q,np:true}; mostra(x,y,tit(RED,`Não é paralela a A · ${r.ang.toFixed(1).replace('.',',')}°`,nm+'<br>Clique mede deste ponto até A',fmt(q.d))); }
      return;
    }
    const s=await snap(m2,x,y); if(velho()) return;
    if(s) s.nome=await nomeDe(s); if(velho()) return;
    apaga(); if(!s){ mostra(); return; } M.atual=s; const [tn,cor]=PT[s.k];
    if(s.k==='f') malhaFace(apoio,s.f,cor,.08); if(s.ar) linha(apoio,[s.ar.a,s.ar.b],cor,2);
    ponto(apoio,s.p,cor,5,s.k==='v'?new T.BoxGeometry(1.8,1.8,1.8):s.k==='m'?new T.OctahedronGeometry(1.4):null);
    let v='',d=esc(s.nome); if(M.modo==='nivel') v=nivel(s.p);
    else if(M.pend){ const A=M.pend, r=M.modo==='orto'?orto(A,s.p):{a:A.p,b:s.p,d:A.p.distanceTo(s.p)}; cotaVis(apoio,r,LAR); previa(r,fmt(r.d)); v=fmt(r.d); if(r.n) d+='<br>'+r.n; M.atual={...s,r}; }
    mostra(x,y,tit(cor,tn,d,v));
  }
  function nova(r,txt,s){ const g=new T.Group(); cotaVis(g,r,LAR); scene.add(g); const el=document.createElement('div'); el.className='mdCota'; el.innerHTML=`<span>${txt}</span><b class="x" title="Apagar esta medida">×</b>`; cont.appendChild(el); const c={id:'m'+(++M.seq),g,el,txt,s,d:r.d,visivel:true,a:r.a.clone(),b:r.b.clone(),meio:r.a.clone().add(r.b).multiplyScalar(.5)}; el.querySelector('.x').onclick=e=>{ e.stopPropagation(); remover(c.id); }; M.cotas.push(c); C.mudou&&C.mudou(); }
  function remover(id){ const i=M.cotas.findIndex(c=>c.id===id); if(i<0) return; const c=M.cotas.splice(i,1)[0]; limpa(c.g); scene.remove(c.g); c.el.remove(); C.mudou&&C.mudou(); }
  const dxyz=(a,b)=>{ const f=q=>Math.abs(q).toFixed(3).replace('.',','); return `ΔX ${f(b.x-a.x)} · ΔY ${f(b.z-a.z)} · ΔZ ${f(b.y-a.y)}`; };
  function dica(){ if(M.ativo&&C.dica) C.dica(M.modo==='planos'?(M.pend?(M.pend.eixo?'Eixo A fixado. Passe sobre o segundo plano ou tubo.':'Plano A fixado. Passe sobre o segundo plano.'):'Passe o mouse para ler um plano e clique para fixar.'):M.modo==='vao'?'Clique numa face para medir o vão livre à frente dela.':M.modo==='nivel'?'Clique numa superfície para fixar a cota de nível.':M.pend?'Agora o segundo ponto.':'Clique no primeiro ponto.'); }
  // O clique grava o que está na tela; se uma leitura mais nova estava a caminho, espera por ela.
  async function clique(e){
    if(prox||ocup||!M.atual){ prox=e; if(!ocup) rodar(); for(let i=0;i<80&&(ocup||prox);i++) await esperar(15); }
    fixar();
  }
  function fixar(){
    const q=M.atual, A=M.pend; if(!q||!M.ativo) return;
    if(M.modo==='nivel'){ C.marcarNivel(q.p.clone()); C.mudou&&C.mudou(); return; }
    if(M.modo==='vao'){ nova(q.r,fmt(q.r.d),`Vão · ${esc(q.o.nome)} → ${esc(q.r.B.nome)}`); return; }
    if(M.modo==='planos'){
      if(!A){ M.pend=q.o; leitura(fixo,q.o,LAR,.24,!q.o.eixo); tab=0; tabLista=null; tabPos=null; apaga(); dica(); pedir(); return; }
      if(!q.r) return; nova(q.r,fmt(q.r.d),(q.np?(A.eixo?'Ponto até o eixo':'Ponto até o plano'):A.eixo||q.o.eixo?'Eixo':'Planos')+` · ${esc(A.nome)} → ${esc(q.o.nome)}`); cancelar(); return;
    }
    if(!A){ M.pend={p:q.p.clone(),f:q.f,nome:q.nome}; eixoT=null; ponto(fixo,q.p,LAR,5); dica(); return; }
    if(q.r) nova(q.r,fmt(q.r.d),(M.modo==='orto'?`Ortogonal, ${q.r.n}`:`Ponto a ponto · ${dxyz(A.p,q.p)}`)+`<br>${esc(A.nome)} → ${esc(q.nome)}`); cancelar();
  }
  function cancelar(){ M.pend=null; tab=0; tabPos=null; tabLista=null; limpa(fixo); apaga(); mostra(); dica(); if(mouse&&M.ativo) pedir(); }

  // ── entrada ─────────────────────────────────────────────────────────────
  const ev=e=>{ const p=local(e.clientX,e.clientY); return {x:p.x,y:p.y,cx:e.clientX,cy:e.clientY}; };
  const L=[];
  const ouvir=(a,n,f,o)=>{ a.addEventListener(n,f,o); L.push(()=>a.removeEventListener(n,f,o)); };
  ouvir(canvas,'pointerdown',e=>{ if(!M.ativo) return; toque=e.pointerType==='touch'; if(toque&&!e.isPrimary){ dn=null; return; } dn={x:e.clientX,y:e.clientY,b:e.button,arrastou:false}; });
  ouvir(canvas,'pointermove',e=>{ if(!M.ativo||e.pointerType==='touch'&&!e.isPrimary) return; const lim=e.pointerType==='touch'?10:3; mouse=ev(e); shift=e.shiftKey; if(e.buttons){ if(dn&&!dn.arrastou&&Math.hypot(e.clientX-dn.x,e.clientY-dn.y)>lim){ dn.arrastou=true; versao++; prox=null; ultToque=null; apaga(); mostra(); } return; } pedir({...mouse}); });
  ouvir(canvas,'pointerup',e=>{ if(!M.ativo||!dn) return; const d=dn; dn=null; const tq=e.pointerType==='touch';
    if(d.b!==0||d.arrastou||Math.hypot(e.clientX-d.x,e.clientY-d.y)>=(tq?10:4)){ if(!tq) pedir(); return; }
    mouse=ev(e);
    if(!tq){ clique({...mouse}); return; }
    // Dedo não "passa por cima": o 1º toque lê e mostra; o 2º, no mesmo lugar, fixa.
    if(ultToque&&M.atual&&Math.hypot(mouse.x-ultToque.x,mouse.y-ultToque.y)<28){ ultToque=null; fixar(); return; }
    ultToque={x:mouse.x,y:mouse.y}; pedir({...mouse}); });
  ouvir(canvas,'pointercancel',()=>{ dn=null; });
  ouvir(canvas,'pointerleave',e=>{ if(!M.ativo||e.pointerType==='touch') return; mouse=null; versao++; prox=null; apaga(); mostra(); });
  // Câmera andando (inércia do giro, zoom): some a leitura velha e relê ao parar.
  let ct=0; if(C.controls){ const f=()=>{ if(!M.ativo||!mouse||dn) return; clearTimeout(ct); ct=setTimeout(()=>{ if(!toque) pedir(); },160); }; C.controls.addEventListener('change',f); L.push(()=>C.controls.removeEventListener('change',f)); }
  let wt=0; ouvir(canvas,'wheel',()=>{ if(!M.ativo) return; versao++; apaga(); mostra(); clearTimeout(wt); wt=setTimeout(()=>pedir(),220); },{passive:true});
  ouvir(window,'keydown',e=>{ if(!M.ativo||/^(INPUT|SELECT|TEXTAREA)$/.test((e.target&&e.target.tagName)||'')||e.target&&e.target.isContentEditable) return;
    if(e.key==='Escape') cancelar();
    if(e.key==='Tab'&&mouse&&(M.modo==='planos'||M.modo==='vao')){ e.preventDefault(); tab++; tabPos={x:mouse.x,y:mouse.y}; pedir(); }
    if((e.key==='l'||e.key==='L')&&mouse&&!e.ctrlKey&&!e.metaKey&&!e.altKey){ M.lupa=!M.lupa; C.mudou&&C.mudou(); } });

  // Chamar a cada quadro, logo depois do render.
  // Ponto da tela para a etiqueta: meio do pedaço da cota que aparece (com folga de 30 px).
  const _q=new T.Vector3();
  function noVisivel(a,b){ const w=W(),h=H(); let t0=-1,t1=-1;
    for(let i=0;i<=24;i++){ const t=i/24; _q.copy(a).lerp(b,t).project(camera); if(_q.z>1||_q.z<-1) continue; const x=(_q.x*.5+.5)*w, y=(-_q.y*.5+.5)*h; if(x<30||y<30||x>w-30||y>h-30) continue; if(t0<0) t0=t; t1=t; }
    if(t0<0) return null; _q.copy(a).lerp(b,(t0+t1)/2).project(camera); return {x:(_q.x*.5+.5)*w,y:(-_q.y*.5+.5)*h}; }
  let nq=0;
  function quadro(){
    if(!vivo) return; const w=W(),h=H(); if(!(nq++%20)) posFaixa(); const ajusta=o=>{ if(o.userData.px) o.scale.setScalar(Math.max(1e-6,pxm(o.position)*o.userData.px)); if(o.material&&o.material.isLineMaterial) o.material.resolution.set(w,h); };
    apoio.traverse(ajusta); fixo.traverse(ajusta); M.cotas.forEach(c=>c.g.traverse(ajusta));
    M.cotas.forEach(c=>{ if(!c.visivel) return; const t=noVisivel(c.a,c.b); c.el.style.display=t?'flex':'none'; if(t){ c.el.style.left=t.x+'px'; c.el.style.top=t.y+'px'; } });
    if(prevR){ const t=noVisivel(prevR.a,prevR.b); prevEl.style.display=t?'flex':'none'; if(t){ prevEl.style.left=t.x+'px'; prevEl.style.top=t.y+'px'; } }
    const lup=M.ativo&&M.lupa&&mouse; lupaEl.style.display=lup?'block':'none';
    if(lup){ const k=renderer.getPixelRatio(),s=50*k; lc.fillStyle='#0F1117'; lc.fillRect(0,0,300,300); lc.drawImage(canvas,mouse.x*k-s/2,mouse.y*k-s/2,s,s,0,0,300,300); lc.strokeStyle='rgba(255,255,255,.85)'; lc.lineWidth=1.5; lc.beginPath(); lc.moveTo(150,120); lc.lineTo(150,180); lc.moveTo(120,150); lc.lineTo(180,150); lc.stroke(); }
  }
  return { M, quadro, cancelar, remover,
    ligar(on){ M.ativo=!!on; canvas.style.cursor=on?'crosshair':''; ultToque=null; if(!on){ M.pend=null; versao++; prox=null; limpa(fixo); apaga(); mostra(); } else cancelar(); faixaUI(); },
    modo(m){ if(!MODOS[m]) return; M.modo=m; ultToque=null; try{ localStorage.setItem(CHAVE,m); }catch(_){} cancelar(); faixaUI(); },
    lupa(on){ M.lupa=on===undefined?!M.lupa:!!on; },
    faixa:faixaUI,
    lista:()=>M.cotas.map(c=>({ id:c.id, texto:c.txt, detalhe:c.s.replace(/<br>/g,' · ').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"'), visivel:c.visivel })),
    visivel(id){ const c=M.cotas.find(q=>q.id===id); if(!c) return; c.visivel=!c.visivel; c.g.visible=c.visivel; if(!c.visivel) c.el.style.display='none'; C.mudou&&C.mudou(); },
    limpar(){ M.cotas.slice().forEach(c=>remover(c.id)); cancelar(); },
    descartar(){ if(!vivo) return; vivo=false; M.ativo=false; versao++; prox=null; clearTimeout(wt); clearTimeout(ct); L.forEach(f=>{ try{ f(); }catch(_){} }); try{ limpa(apoio); limpa(fixo); M.cotas.forEach(c=>{ limpa(c.g); c.el.remove(); }); M.cotas=[]; scene.remove(apoio,fixo); rt&&rt.dispose(); rt2&&rt2.dispose(); }catch(_){} [tip,prevEl,lupaEl,faixa].forEach(e=>e.remove()); cache.clear(); nomes.clear(); },
    _teste:{ primeiro, todos, snap, ler, profundidade, tela, peca, vao, entre } };
}
