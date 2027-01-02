/* ═══════════════════════════════════════════════════════════════════════
   FORNITORI — area unica: Da fare, Fatture, Fornitori, Pagamenti, Report.

   DATI
     fatture_acquisto              fatture e note di credito (importo e residuo IVA inclusa)
     fornitori_schede              un fornitore = una scheda, riconosciuta dalla partita IVA
     fornitori_pagamenti           pagamenti fatti, anche assegni non ancora incassati
     fornitori_pagamenti_fatture   quali fatture copre ogni pagamento
   L'ingresso da Genya è automatico: fornitori_allinea() (ogni mezz'ora nel database e
   all'apertura di questa pagina) inserisce ciò che manca e dice se i due archivi tornano.
   I pagamenti si scrivono SOLO con le funzioni forn_… del database: pagamento e fatture
   cambiano insieme oppure non cambia nulla.

   DEBITO = residui delle fatture aperte − note di credito tenute come credito
            − acconti non ancora assegnati − compensazioni registrate (DB.pagFornitori).
   Script classico, scope globale. Eventi: un solo ascoltatore (attributo data-a).
   ═══════════════════════════════════════════════════════════════════════ */

const FO2 = { filtro:null, q:'', dati:null, tot:null };   // letto dal Cruscotto
const FA = { vista:'fare', carica:null, pronto:false, errore:'', senzaDb:false, schede:[], pag:[], legami:[], stato:null,
  q:'', filtro:'dapagare', anno:'', sort:'data', dir:-1, quante:100, sel:new Set(), scelto:null, tab:'conto', cercaForn:'', filtroForn:'dapagare',
  pMet:'', pPer:'90', rep:'scadenze', rPer:String(new Date().getFullYear()), banca:null, bancaErr:'', pan:null, F:null };

(function faStile(){
  if(document.getElementById('fa-css')) return;
  const s=document.createElement('style'); s.id='fa-css';
  s.textContent=`
  #fo2-root,#fa-pan{--ok:var(--green,#2f7d4f);--bad:var(--red,#b23a2e);--warn:#9a5f06;--tinta:var(--td2,rgba(154,122,31,.06));--scelto:var(--td,rgba(154,122,31,.13))}
  #fo2-root .n,#fa-pan .n{font-variant-numeric:tabular-nums;white-space:nowrap}
  #fo2-root button,#fa-pan button{font-family:inherit} #fa-pan h2:focus{outline:none}
  #fo2-root :focus-visible,#fa-pan :focus-visible{outline:2px solid var(--teal);outline-offset:2px}
  .fa-testa{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:16px 32px;margin-bottom:18px}
  .fa-debito small{display:block;font-size:14px;color:var(--text2)}
  .fa-debito b{display:block;font-size:38px;line-height:1.1;font-weight:600;letter-spacing:-.025em}
  .fa-debito span{font-size:13px;color:var(--text2)}
  .fa-az{display:flex;gap:8px;flex-wrap:wrap}
  .fa-b{min-height:40px;padding:8px 15px;border-radius:8px;border:1px solid var(--brd);background:var(--card);color:var(--text);font-size:14px;font-weight:600;cursor:pointer}
  .fa-b:hover{border-color:var(--text2)} .fa-b:disabled{opacity:.5;cursor:default}
  .fa-b.p{background:var(--teal2);border-color:var(--teal2);color:#fff} .fa-b.p:hover{background:#6a5312}
  .fa-b.s{min-height:32px;padding:4px 11px;font-size:13px}
  .fa-b.t{border-color:transparent;background:none;color:var(--teal2);padding-left:6px;padding-right:6px} .fa-b.t:hover{text-decoration:underline}
  .fa-b.r{color:var(--bad)}
  /* fascia dei pagamenti: quanto pesa ogni periodo */
  .fa-fascia{display:flex;gap:3px;margin-bottom:22px}
  .fa-fascia button{all:unset;box-sizing:border-box;cursor:pointer;min-width:132px;flex:1 1 0;padding-top:16px;position:relative}
  .fa-fascia button::before{content:'';position:absolute;top:0;left:0;right:0;height:8px;background:var(--c);border-radius:2px}
  .fa-fascia button:hover::before{height:11px;top:-3px}
  .fa-fascia .t{display:block;font-size:13px;color:var(--text2)} .fa-fascia .n{display:block;font-size:17px;font-weight:600} .fa-fascia .q{font-size:12.5px;color:var(--text2)}
  .fa-fascia button.vuota{--c:var(--brd)!important} .fa-fascia button.vuota .n{color:var(--text2);font-weight:500}
  .fa-viste{display:flex;gap:4px;border-bottom:1px solid var(--brd);margin-bottom:18px;overflow-x:auto;scrollbar-width:none}
  .fa-viste button{all:unset;box-sizing:border-box;cursor:pointer;padding:10px 14px;font-size:15px;color:var(--text2);border-bottom:3px solid transparent;white-space:nowrap}
  .fa-viste button.on{color:var(--text);font-weight:600;border-color:var(--teal)}
  .fa-viste i{font-style:normal;font-size:12px;font-weight:600;margin-left:6px;padding:1px 7px;border-radius:99px;background:var(--scelto);color:var(--teal2)}
  .fa-riga-stato{display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px;margin-bottom:20px}
  .fa-riga-stato::before{content:'';width:10px;height:10px;border-radius:50%;background:var(--ok);flex:none}
  .fa-riga-stato.no{padding:12px 14px;border-radius:8px;background:color-mix(in srgb,var(--bad) 9%,var(--card))} .fa-riga-stato.no::before{background:var(--bad)}
  .fa-riga-stato span{color:var(--text2)}
  .fa-gr{margin-bottom:26px}
  .fa-gr>header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;flex-wrap:wrap;margin-bottom:8px}
  .fa-gr h3{font-size:17px;font-weight:600} .fa-gr header p{font-size:13.5px;color:var(--text2);max-width:72ch}
  .fa-lista{background:var(--card);border:1px solid var(--brd);border-radius:10px;overflow:hidden}
  .fa-voce{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:6px 16px;align-items:center;padding:11px 14px;border-top:1px solid var(--brd)}
  .fa-voce:first-child{border-top:0}
  .fa-voce b{font-weight:600} .fa-voce .d{font-size:13px;color:var(--text2);overflow-wrap:anywhere}
  .fa-voce .n{font-weight:600;text-align:right}
  .fa-voce .fa-az{justify-content:flex-end;gap:6px}
  .fa-vuoto{padding:26px 18px;color:var(--text2);font-size:14px;max-width:70ch}
  .fa-barra{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
  .fa-c,#fa-pan input,#fa-pan select,#fa-pan textarea{min-height:40px;border:1px solid var(--brd);background:var(--card);border-radius:8px;padding:8px 11px;font:inherit;font-size:14px;color:var(--text);min-width:0}
  .fa-c.cerca{flex:1 1 220px;max-width:360px}
  .fa-chips{display:flex;gap:4px;flex-wrap:wrap}
  .fa-chips button{all:unset;box-sizing:border-box;cursor:pointer;font-size:13.5px;padding:7px 11px;border-radius:8px;color:var(--text2)}
  .fa-chips button:hover{background:var(--tinta)} .fa-chips button.on{background:var(--scelto);color:var(--text);font-weight:600}
  .fa-chips i{font-style:normal;font-size:12px;margin-left:4px;opacity:.75}
  .fa-tw{overflow-x:auto}
  .fa-t{width:100%;border-collapse:collapse;font-size:14px}
  #fo2-root .fa-t th,#fa-pan .fa-t th{background:var(--card);text-transform:none;letter-spacing:0;font-size:13px;font-weight:500;color:var(--text2);text-align:left;padding:10px 12px;border-bottom:1px solid var(--brd);white-space:nowrap}
  .fa-t td{padding:10px 12px;border-bottom:1px solid var(--brd);vertical-align:middle}
  .fa-t tr:last-child td{border-bottom:0}
  .fa-t .r,#fo2-root .fa-t th.r{text-align:right}
  .fa-t tbody tr[data-a]{cursor:pointer} .fa-t tr.sel td{background:var(--scelto)}
  .fa-t th button{all:unset;cursor:pointer} .fa-t th button:hover{color:var(--text)}
  .fa-t .d{display:block;font-size:12.5px;color:var(--text2)} .fa-t td b{font-weight:600}
  .fa-t input[type=checkbox],#fa-pan input[type=checkbox]{width:18px;height:18px;min-height:0;accent-color:var(--teal2);cursor:pointer;vertical-align:middle}
  .fa-t tfoot td{font-weight:600;background:var(--tinta)}
  .fa-s{display:inline-flex;align-items:center;gap:6px;font-size:13px;white-space:nowrap}
  .fa-s::before{content:'';width:8px;height:8px;border-radius:50%;background:var(--c,var(--text2));flex:none}
  .fa-s.ok{--c:var(--ok)} .fa-s.warn{--c:#d08a1a} .fa-s.bad{--c:var(--bad);color:var(--bad);font-weight:600} .fa-s.blu{--c:#3c6e9f}
  .fa-scelte{position:sticky;bottom:12px;z-index:5;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;background:var(--text);color:#fff;border-radius:10px;padding:10px 14px;margin-top:12px;font-size:14px}
  .fa-scelte .fa-b{background:transparent;color:#fff;border-color:rgba(255,255,255,.35)} .fa-scelte .fa-b.p{background:#fff;color:var(--text)}
  .fa-due{display:grid;grid-template-columns:minmax(260px,360px) minmax(0,1fr);gap:22px;align-items:start}
  .fa-nomi{max-height:72vh;overflow-y:auto}
  .fa-nomi button{all:unset;box-sizing:border-box;cursor:pointer;display:flex;justify-content:space-between;gap:12px;width:100%;padding:11px 14px;border-top:1px solid var(--brd);font-size:14px}
  .fa-nomi button:first-child{border-top:0} .fa-nomi button:hover{background:var(--tinta)} .fa-nomi button.on{background:var(--scelto)}
  .fa-nomi b{font-weight:600;overflow-wrap:anywhere} .fa-nomi small{display:block;font-size:12.5px;color:var(--text2)}
  .fa-sch h2{font-size:23px;font-weight:600;letter-spacing:-.015em;overflow-wrap:anywhere}
  .fa-sch .saldo{font-size:28px;font-weight:600;letter-spacing:-.02em}
  .fa-formula{font-size:14px;color:var(--text2);margin:2px 0 14px;max-width:72ch}
  .fa-form{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .fa-form .w{grid-column:1/-1}
  .fa-form label,.fa-l{display:block;font-size:13px;color:var(--text2)} .fa-form label>input,.fa-form label>select,.fa-form label>textarea{display:block;width:100%;margin-top:4px;color:var(--text)}
  .fa-met{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
  .fa-met button{min-height:40px;padding:7px 13px;border:1px solid var(--brd);border-radius:8px;background:var(--card);color:var(--text);font-size:14px;cursor:pointer}
  .fa-met button.on{border-color:var(--teal2);background:var(--scelto);font-weight:600;box-shadow:inset 0 0 0 1px var(--teal2)}
  .fa-nota{font-size:13.5px;color:var(--text2);max-width:72ch} .fa-err{color:var(--bad);font-size:14px;font-weight:500}
  #fa-velo{position:fixed;inset:0;background:rgba(32,26,18,.38);z-index:190}
  #fa-pan{position:fixed;top:0;right:0;bottom:0;width:min(560px,100vw);background:var(--card);z-index:200;display:flex;flex-direction:column;box-shadow:-12px 0 40px rgba(32,26,18,.18);animation:fa-entra .18s ease-out}
  @keyframes fa-entra{from{transform:translateX(24px);opacity:0}}
  #fa-pan>header{display:flex;justify-content:space-between;gap:16px;align-items:flex-start;padding:18px 20px 12px} #fa-pan h2{font-size:20px;font-weight:600;letter-spacing:-.01em;overflow-wrap:anywhere}
  #fa-pan .corpo{flex:1;overflow-y:auto;padding:4px 20px 22px;display:flex;flex-direction:column;gap:18px}
  #fa-pan>footer{border-top:1px solid var(--brd);padding:12px 20px calc(12px + env(safe-area-inset-bottom));display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
  .fa-x{all:unset;cursor:pointer;width:36px;height:36px;display:grid;place-items:center;border-radius:8px;font-size:22px;color:var(--text2);flex:none} .fa-x:hover{background:var(--tinta)}
  .fa-dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:7px 18px;font-size:14px} .fa-dl dt{color:var(--text2)} .fa-dl dd{text-align:right;overflow-wrap:anywhere}
  .fa-alloc{display:grid;grid-template-columns:auto minmax(0,1fr) 124px;gap:4px 12px;align-items:center;padding:9px 12px;border-top:1px solid var(--brd);font-size:14px} .fa-alloc:first-child{border-top:0}
  .fa-alloc input[inputmode]{width:100%;text-align:right} .fa-alloc .d{font-size:12.5px;color:var(--text2)}
  .fa-bar{height:10px;background:var(--teal);border-radius:2px;min-width:2px}
  @media(max-width:1000px){.fa-due{grid-template-columns:minmax(0,1fr)} .fa-due.aperta .fa-col1{display:none} .fa-nomi{max-height:none}}
  @media(min-width:1001px){.fa-indietro{display:none!important}}
  @media(max-width:700px){
    .fa-c,#fa-pan input,#fa-pan select,#fa-pan textarea{font-size:16px;min-height:44px} .fa-b,.fa-b.s,.fa-met button{min-height:44px} .fa-chips{flex-wrap:nowrap;overflow-x:auto;max-width:100%;scrollbar-width:none} .fa-chips button{white-space:nowrap;padding:11px}
    .fa-debito b{font-size:32px} .fa-testa .fa-b.p{flex:1} .fa-testa .fa-az{width:100%}
    body:has(#pg-fornitori.active) #timebar{display:none}
    .fa-fascia{display:grid;grid-template-columns:1fr 1fr;gap:12px} .fa-fascia button{min-width:0} .fa-fascia button.vuota{display:none}
    .fa-voce{grid-template-columns:minmax(0,1fr) auto} .fa-voce .fa-az{grid-column:1/-1;justify-content:flex-start}
    .fa-c.cerca{max-width:none;flex-basis:100%}
    .fa-t.carte thead{display:none} .fa-t.carte tr{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 12px;padding:11px 12px;border-bottom:1px solid var(--brd)} .fa-t.carte td{padding:0;border:0} .fa-t.carte .nm{display:none} .fa-t.carte .c2{grid-column:2} .fa-t.carte .c3{grid-column:3;grid-row:1;text-align:right} .fa-t.carte .c4{grid-column:3;text-align:right} .fa-t.carte .c1{grid-column:1} .fa-t.carte .av:not(:empty)::before{content:'−'}
    .fa-t.carte tr.sel{background:var(--scelto)} .fa-t.carte tr.sel td{background:none}
  }
  @media(max-width:460px){.fa-form{grid-template-columns:1fr}}
  @media(prefers-reduced-motion:reduce){#fa-pan{animation:none}}
  `;
  document.head.appendChild(s);
})();

/* ── aiuti ── */
const _faE = v => (Math.round((+v||0)*100)/100).toLocaleString('it-IT',{style:'currency',currency:'EUR',useGrouping:'always'});
const _faN = v => { const x=parseFloat(v); return isFinite(x)?x:0; };
const _faR2 = v => Math.round((+v||0)*100)/100;
const _faImp = s => { let t=String(s==null?'':s).replace(/[€\s]/g,''); if(/,/.test(t)) t=t.replace(/\./g,'').replace(',','.'); else if(/^\d{1,3}(\.\d{3})+$/.test(t)) t=t.replace(/\./g,''); return /^\d+(\.\d+)?$/.test(t)?_faR2(+t):NaN; };
const _faTxt = v => (_faR2(v)).toFixed(2).replace('.',',');
const _faD = s => s ? String(s).slice(0,10).split('-').reverse().join('/') : '';
const _faPiu = (iso,g) => { const d=new Date(iso+'T12:00'); d.setDate(d.getDate()+g); return isoLocale(d); };
const _faGG = d => d ? Math.round((new Date(today()+'T12:00')-new Date(String(d).slice(0,10)+'T12:00'))/864e5) : null;
const _faQ = (n,uno,piu) => n+' '+(n===1?uno:piu);
// stessa data nei mesi dopo; se è fine mese resta fine mese (31/01 → 28/02 → 31/03)
function _faMese(iso,k){ const [y,m,g]=iso.split('-').map(Number), fine=new Date(y,m,0).getDate()===g, ult=new Date(y,m+k,0).getDate(); return isoLocale(new Date(y,m-1+k,fine?ult:Math.min(g,ult),12)); }
const FA_METODI = { bonifico:'Bonifico', assegno:'Assegno', contanti:'Contanti', carta:'Carta', riba:'RiBa', addebito:'Addebito diretto', compensazione:'Compensazione', nota_credito:'Nota di credito', altro:'Altro' };
const _faNC = f => f.tipo==='nota_credito' || _faN(f.importo)<0;
const _faAperta = f => f.stato_verificato==='aperta' || f.stato_verificato==='parziale';
const _faDaVer = f => !_faNC(f) && ['da_verificare','probabile_pagata_da_confermare','parziale_o_da_verificare'].includes(f.stato_verificato);
const _faDebito = f => _faAperta(f) ? _faN(f.residuo==null?f.importo:f.residuo) : 0;
const _faNum = f => f.rif_fornitore || f.numero || 'senza numero';
const _faHd = x => Object.assign({apikey:SUPABASE_KEY,Authorization:'Bearer '+SUPABASE_KEY,'Content-Type':'application/json'},x||{});

async function _faErr(r){ let t=''; try{ const j=await r.json(); t=j.message||''; }catch(e){} const e=new Error(t||('il server ha risposto '+r.status)); e.status=r.status; return e; }
async function _faRpc(nome,corpo){
  const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+nome,{method:'POST',headers:_faHd(),body:JSON.stringify(corpo||{})});
  if(!r.ok) throw await _faErr(r);
  const t=await r.text(); return t?JSON.parse(t):null;
}
// Legge una tabella per intero, a pagine da 1000. Se una pagina fallisce dà errore: mai elenchi a metà.
async function faLeggi(path){
  const out=[];
  for(let da=0;;da+=1000){
    const r=await fetch(SUPABASE_URL+'/rest/v1/'+path,{headers:_faHd({'Range-Unit':'items',Range:da+'-'+(da+999)}),cache:'no-cache'});
    if(!r.ok) throw await _faErr(r);
    const b=await r.json(); if(!Array.isArray(b)) throw new Error('risposta non valida');
    out.push(...b); if(b.length<1000) return out;
  }
}
async function _faPatch(tab,id,corpo){
  const r=await fetch(SUPABASE_URL+'/rest/v1/'+tab+'?id=eq.'+encodeURIComponent(id),{method:'PATCH',headers:_faHd({Prefer:'return=representation'}),body:JSON.stringify(corpo)});
  if(!r.ok) throw await _faErr(r);
  const b=await r.json(); if(!b.length) throw new Error('riga non trovata: esci e rientra'); return b[0];
}

/* ── caricamento ── */
async function rFornitori(){
  const root=document.getElementById('fo2-root'); if(!root) return;
  if(!root.dataset.pronto){ root.dataset.pronto='1'; _faAscolta(root); }
  if(FO2.filtro){ FA.vista='fatture'; FA.filtro=FO2.filtro==='vecchie'?'vecchie':'dapagare'; FA.q=''; FA.anno=''; FO2.filtro=null; }   // arrivo dal Cruscotto
  if(!FA.pronto) root.innerHTML='<div class="fa-vuoto">Carico fatture, pagamenti e fornitori…</div>';
  await faCarica(); faRender();
  faBanca();
}
function faCarica(){ if(!FA.carica) FA.carica=_faCarica().finally(()=>{ FA.carica=null; }); return FA.carica; }
async function _faCarica(){
  FA.errore='';
  try{
    try{ FA.stato=await _faRpc('fornitori_allinea'); FA.senzaDb=false; }
    catch(e){ FA.stato=null; if(e.status===404) FA.senzaDb=true; else console.warn('fornitori_allinea',e); }
    const [fa,pg]=await Promise.all([ faLeggi('fatture_acquisto?select=*&order=id'), _faLeggiPag() ]);
    _faRows=fa; try{ _fffRows=fa; }catch(e){} _faMettiPag(pg);
    if(typeof invalidaCache==='function') invalidaCache();
    FA.pronto=true;
  }catch(e){ FA.errore=e.message||String(e); if(!Array.isArray(_faRows)) return; }
  fo2Calcola();
}

async function _faLeggiPag(){
  if(FA.senzaDb) return [[],[],[]];
  try{ return await Promise.all([ faLeggi('fornitori_schede?select=*&order=id'), faLeggi('fornitori_pagamenti?select=*&annullato_il=is.null&order=id'), faLeggi('fornitori_pagamenti_fatture?select=*&order=pagamento_id,fattura_id') ]); }
  catch(e){ if(e.status===404){ FA.senzaDb=true; return [[],[],[]]; } throw e; }
}
function _faMettiPag(x){ FA.schede=x[0]; FA.pag=x[1]; const vivi=new Set(FA.pag.map(p=>p.id)); FA.legami=x[2].filter(l=>vivi.has(l.pagamento_id)); }
// Schede e pagamenti per chi usa il debito fuori da quest'area (Cruscotto, pagine classiche)
async function faCaricaPagamenti(){ _faMettiPag(await _faLeggiPag()); fo2Calcola(); }

// Raggruppa per scheda e calcola i saldi. Il Cruscotto usa FO2.tot e FO2.dati.
function fo2Calcola(){
  const perId={}, dati={}, nomi={};
  FA.schede.forEach(s=>{ perId[s.id]=s; [s.nome].concat(s.alias||[]).forEach(n=>{ nomi[String(n).trim().toLowerCase()]=s.id; }); });
  const prendi=(id,nome)=>{ const k=(id&&perId[id])?id:(nomi[String(nome||'').trim().toLowerCase()]||'n:'+(String(nome||'').trim()||'(senza fornitore)'));
    if(!dati[k]) dati[k]={ k, s:perId[k]||null, e:{nome:perId[k]?perId[k].nome:(String(nome||'').trim()||'(senza fornitore)'),debito:0}, ff:[], aperte:[], pag:[], comp:[], lordo:0, crediti:0, acconti:0, compensato:0, piuVecchia:'', ultima:'' };
    return dati[k]; };
  (_faRows||[]).forEach(f=>{ const d=prendi(f.fornitore_id,f.fornitore); f._k=d.k; if(f.stato_verificato==='doppione') return;
    d.ff.push(f); const r=_faDebito(f);
    if(r<0) d.crediti-=r; else if(r>0){ d.lordo+=r; d.aperte.push(f); const q=String(f.data_fattura||''); if(q&&(!d.piuVecchia||q<d.piuVecchia)) d.piuVecchia=q; }
    if(String(f.data_fattura||'')>d.ultima) d.ultima=String(f.data_fattura); });
  const usato={}; FA.legami.forEach(l=>{ usato[l.pagamento_id]=(usato[l.pagamento_id]||0)+_faN(l.importo); });
  FA.pag.forEach(p=>{ p._libero=_faR2(_faN(p.importo)-(usato[p.id]||0)); const d=prendi(p.fornitore_id,p.fornitore); p._k=d.k; d.pag.push(p); if(p._libero>0.005) d.acconti+=p._libero; });
  (DB.pagFornitori||[]).forEach(p=>{ const d=prendi(null,p.fornitore); d.comp.push(p); if(p.comp===true||p.metodo==='compensazione') d.compensato+=_faN(p.importo); });
  Object.values(dati).forEach(d=>{ d.saldo=_faR2(d.lordo-d.crediti-d.acconti-d.compensato); d.e.debito=Math.max(0,d.saldo); });
  window._fornAcconti=FA.pag.filter(p=>p._libero>0.005).map(p=>({fornitore:p.fornitore,importo:p._libero}));   // usati anche da _pfCompute
  const v=Object.values(dati);
  FO2.dati=dati; FO2.tot={ debito:_faR2(v.reduce((s,d)=>s+d.e.debito,0)), crediti:_faR2(v.reduce((s,d)=>s+Math.max(0,-d.saldo),0)), aperte:v.reduce((s,d)=>s+d.aperte.length,0), fornitori:v.length };
}
// chiamata da fuori dopo una registrazione (Quadratura): si ricarica tutto
function fo2Render(){ faCarica().then(faRender); }

// Pagamenti visti in banca: si caricano dopo, perché i movimenti sono migliaia
async function faBanca(forza){
  if(FA.banca&&!forza) return;
  try{ const D=await fiscoQuadDati(!!forza); if(!D.rows.length||!D.mov.length) throw new Error('movimenti non disponibili'); FA.banca=D; FA.bancaErr=''; }
  catch(e){ FA.bancaErr=e.message||String(e); }
  if(FA.pronto&&!FA.pan&&typeof curPg!=='undefined'&&curPg==='fornitori'&&(FA.vista==='fare'||FA.vista==='pagamenti')) faRender();
}
const _faPagDi = id => FA.legami.filter(l=>l.fattura_id===id).map(l=>({l,p:FA.pag.find(p=>p.id===l.pagamento_id)})).filter(x=>x.p);
const _faFat = id => (_faRows||[]).find(f=>String(f.id)===String(id));
const _faMovUsati = () => { const u={}; FA.pag.forEach(p=>{ if(p.banca_chiave) u[p.banca_chiave]=(u[p.banca_chiave]||0)+_faN(p.importo); }); return u; };
const _faLiberoMov = (m,u) => _faR2(Math.abs(_faN(m.importo))-((u||_faMovUsati())[m.chiave]||0));
const _faAssN = s => String(s||'').replace(/\D/g,'').replace(/^0+/,'');
const _faEAss = m => /assegno\s+n/i.test((m.operazione||'')+' '+(m.dettagli||''));
function _faNumAssegno(m){ const x=String((m.dettagli||'')+' '+(m.operazione||'')).match(/assegno\s+n\.?\s*([\dO]+)/i); return x?x[1].replace(/O/gi,'0'):''; }

/* Fatture ancora aperte per cui in banca c'è già il pagamento (stesse regole della Quadratura) */
function _faProposte(){
  if(!FA.banca||typeof qdCalcola!=='function') return [];
  const vD=QD.dati, vL=QD.lato; let out=[];
  try{ QD.dati={rows:FA.banca.rows,mov:FA.banca.mov,R:FA.banca.R,fatt:[],fa:_faRows||[]}; QD.lato='forn'; const u=_faMovUsati();
    out=qdCalcola().filter(r=>r.esito==='pagamento'&&r.g&&_faDebito(r.g)>0.005).map(r=>{ const mv=FA.banca.mov; let resta=_faDebito(r.g);
      const movs=r.movs.map(m=>{ const o=mv.find(x=>x.chiave===m.chiave); const i=_faR2(Math.min(m.imp,resta,o?_faLiberoMov(o,u):0)); resta=_faR2(resta-i); return {...m,usa:i,conto:o&&o.conto}; }).filter(m=>m.usa>0.005);
      return {f:r.g,movs,certo:_qdCerto(r),tot:_faR2(movs.reduce((s,m)=>s+m.usa,0))}; }).filter(r=>r.movs.length);
  }catch(e){ console.warn('proposte banca',e); }
  QD.dati=vD; QD.lato=vL; return out;
}
/* Storico: fatture già pagate di cui si vede l'uscita in banca ma che mancano dal registro dei pagamenti */
function _faStorico(){
  if(!FA.banca||FA.senzaDb||typeof qdCalcola!=='function') return [];
  const vD=QD.dati, vL=QD.lato, g={};
  try{ QD.dati={rows:FA.banca.rows,mov:FA.banca.mov,R:FA.banca.R,fatt:[],fa:_faRows||[]}; QD.lato='forn'; const u=_faMovUsati(), visti=new Set();
    qdCalcola().forEach(r=>{ const f=r.g; if(!f||visti.has(f.id)||f.stato_verificato!=='pagata_confermata'||!f.fornitore_id||!r.movs.length||_faPagDi(f.id).length) return; visti.add(f.id);
      let resta=_faN(f.importo); r.movs.forEach(m=>{ const o=FA.banca.mov.find(x=>x.chiave===m.chiave), k=m.chiave+'|'+f.fornitore_id; if(!o||o.segno!=='uscita'||u[m.chiave]) return; const i=_faR2(Math.min(m.imp,resta)); if(i<=0.005) return; resta=_faR2(resta-i);
        const p=g[k]=g[k]||Object.assign({fornitore_id:f.fornitore_id,banca_chiave:m.chiave,conto:o.conto||null,fatture:[]},_faMetodoMov(o)); const gia=p.fatture.find(x=>x.id===f.id); gia?gia.importo=_faR2(gia.importo+i):p.fatture.push({id:f.id,importo:i}); }); });
  }catch(e){ console.warn('storico banca',e); }
  QD.dati=vD; QD.lato=vL; return Object.values(g);
}
function _faMetodoMov(o){ const t=(o.operazione||'')+' '+(o.dettagli||''), a=_faEAss(o); return {metodo:a?'assegno':/addebito|sdd|sepa dd/i.test(t)?'addebito':/carta|\bpos\b|pagobancomat/i.test(t)?'carta':'bonifico',riferimento:a?_faNumAssegno(o):null}; }
function _faAssegni(){
  const fuori=FA.pag.filter(p=>p.metodo==='assegno'&&!p.incassato_il&&!p.banca_chiave&&p.origine==='manuale').sort((a,b)=>String(a.data_addebito||a.data).localeCompare(String(b.data_addebito||b.data)));
  const mv=FA.banca?FA.banca.mov.filter(m=>m.segno==='uscita'&&_faEAss(m)):[], u=_faMovUsati(), presi=new Set();
  fuori.forEach(p=>{ const n=_faAssN(p.riferimento);
    const m=n&&mv.find(x=>{ const y=_faAssN(_faNumAssegno(x)); return !presi.has(x.chiave)&&Math.abs(_faN(x.importo)-_faN(p.importo))<0.01&&_faLiberoMov(x,u)>0.005&&(y===n||(n.length>=3&&y.endsWith(n))); });
    p._mov=m||null; if(m) presi.add(m.chiave); });
  const limite=_faPiu(today(),-120);
  return { fuori, orfani:mv.filter(m=>!presi.has(m.chiave)&&_faLiberoMov(m,u)>0.005&&String(m.data)>=limite) };
}
function _faDoppi(){
  const g={};
  (_faRows||[]).forEach(f=>{ if(f.stato_verificato==='doppione'||_faNC(f)) return; const n=_dupNumIntero(f.rif_fornitore||f.numero); if(!n) return; const k=f._k+'|'+n+'|'+_faN(f.importo).toFixed(2)+'|'+String(f.data_fattura||'').slice(0,4); (g[k]=g[k]||[]).push(f); });
  return Object.values(g).filter(a=>a.length>1&&a.some(f=>_faDebito(f)>0||_faDaVer(f)));
}

/* ── disegno ── */
function faRender(){
  const root=document.getElementById('fo2-root'); if(!root) return;
  if(!FO2.dati){ root.innerHTML=`<div class="fa-vuoto"><p>Le fatture fornitori non si sono caricate${FA.errore?': '+esc(FA.errore):''}.</p><br><button class="fa-b" data-a="ricarica">Riprova</button></div>`; return; }
  const V=[['fare','Da fare'],['fatture','Fatture'],['fornitori','Fornitori'],['pagamenti','Pagamenti'],['report','Report']], T=FO2.tot, corpo=FA.vista==='fare'?_faFare():null;
  const attesa=FA.pag.filter(p=>p.metodo==='assegno'&&!p.incassato_il&&!p.banca_chiave&&p.origine==='manuale').reduce((s,p)=>s+_faN(p.importo),0);
  root.innerHTML=`
    <div class="fa-testa">
      <div class="fa-debito"><small>Da pagare ai fornitori, IVA inclusa</small><b class="n">${_faE(T.debito)}</b>
        <span>${_faQ(T.aperte,'fattura aperta','fatture aperte')}${attesa>0?`. In più ${_faE(attesa)} di assegni consegnati e non ancora incassati`:''}${T.crediti>0.5?`. A tuo credito ${_faE(T.crediti)}`:''}</span></div>
      <div class="fa-az"><button class="fa-b p" data-a="paga" ${FA.senzaDb?'disabled':''}>Registra un pagamento</button></div>
    </div>
    ${_faFascia()}
    <div class="fa-viste" role="tablist">${V.map(([k,t])=>`<button role="tab" aria-selected="${FA.vista===k}" class="${FA.vista===k?'on':''}" data-a="vista" data-v="${k}">${t}${k==='fare'&&corpo&&corpo.n?`<i>${corpo.n}</i>`:''}</button>`).join('')}</div>
    ${FA.errore?`<div class="fa-riga-stato no">I dati potrebbero non essere aggiornati: ${esc(FA.errore)} <button class="fa-b s" data-a="ricarica">Riprova</button></div>`:''}
    ${FA.senzaDb?'<div class="fa-riga-stato no">Il database non è ancora pronto per i pagamenti: per ora puoi solo consultare.</div>':''}
    <div id="fa-corpo">${corpo?corpo.h:''}</div>`;
  if(!corpo) faCorpo();
}
function faCorpo(){
  const c=document.getElementById('fa-corpo'); if(!c) return;
  c.innerHTML=({fare:()=>_faFare().h,fatture:_faFatture,fornitori:_faFornitori,pagamenti:_faPagamenti,report:_faReport}[FA.vista])();
  if(FA.vista==='fornitori'&&FA.tab==='banca') _faTabBanca();
}
function _faPeriodo(f){ const d=f.data_programmata, o=today(); if(!d) return 'senzadata'; if(d<o) return 'ritardo'; if(d<=_faPiu(o,7)) return 'settimana'; if(d<=_faPiu(o,30)) return 'mese'; return 'dopo'; }
function _faFascia(){
  const P=[['ritardo','In ritardo','#b23a2e'],['settimana','Entro 7 giorni','#d08a1a'],['mese','Entro 30 giorni','#b39a4e'],['dopo','Più avanti','#8fa18f'],['senzadata','Senza una data','#cfc7b8']];
  const t={}; (_faRows||[]).forEach(f=>{ const r=_faDebito(f); if(r>0){ const k=_faPeriodo(f); t[k]=t[k]||[0,0]; t[k][0]+=r; t[k][1]++; } });
  const tot=Object.values(t).reduce((s,x)=>s+x[0],0); if(!tot) return '';
  return `<div class="fa-fascia" aria-label="Fatture da pagare per periodo">${P.map(([k,n,c])=>{ const x=t[k]||[0,0]; return `<button style="--c:${c};flex-grow:${Math.max(.01,x[0]/tot*10).toFixed(2)}" class="${x[1]?'':'vuota'}" data-a="filtro" data-v="${k}"><span class="t">${n}</span><span class="n">${_faE(x[0])}</span><span class="q">${_faQ(x[1],'fattura','fatture')}</span></button>`; }).join('')}</div>`;
}
function _faStato(f){
  const s=f.stato_verificato;
  if(_faNC(f)) return s==='da_verificare'?['warn','Nota da sistemare']:s==='pagata_confermata'?['ok','Nota già scalata']:s==='doppione'?['','Doppione']:['blu','Credito da usare'];
  if(s==='pagata_confermata') return ['ok','Pagata']; if(s==='doppione') return ['','Doppione']; if(!_faAperta(f)) return ['blu','Da verificare'];
  if(f.data_programmata&&f.data_programmata<today()) return ['bad','In ritardo'];
  return s==='parziale'?['warn','Pagata in parte']:['warn','Da pagare'];
}
const _faBadge = f => { const [c,t]=_faStato(f); return `<span class="fa-s ${c}">${t}</span>`; };
const _faVoce = (tit,det,imp,az) => `<div class="fa-voce"><div><b>${tit}</b><div class="d">${det}</div></div><div class="n">${imp}</div><div class="fa-az">${az}</div></div>`;
const _faBt = (a,t,id,cls,extra) => `<button class="fa-b s ${cls||''}" data-a="${a}" ${id!=null?`data-id="${esc(id)}"`:''} ${extra||''}>${t}</button>`;
const _faNome = f => { const d=FO2.dati[f._k]; return esc(d?d.e.nome:f.fornitore); };
const _faDet = f => `${_faNC(f)?'Nota':'Fattura'} ${esc(_faNum(f))} del ${_faD(f.data_fattura)||'data sconosciuta'}`;

/* ══ DA FARE ══ */
function _faFare(){
  const S=FA.stato; let n=0, h='';
  if(S){ const m=(S.mancano||[]).length, dv=(S.importo_diverso||[]).length, rob=S.ultimo_robot?new Date(S.ultimo_robot):null, fermo=rob&&(Date.now()-rob)>18*36e5;
    const quando=rob?rob.toLocaleString('it-IT',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'}):'';
    if(m){ n+=m; h+=`<div class="fa-riga-stato no"><b>Mancano ${m} documenti di Genya.</b> <span>${S.mancano.slice(0,4).map(x=>esc(x.fornitore)+' '+esc(x.numero)).join(', ')}. Ne risultano ${S.presenti} su ${S.genya}.</span></div>`; }
    else if(fermo){ n++; h+=`<div class="fa-riga-stato no"><b>Genya non viene letto dal ${quando}.</b> <span>Le fatture arrivate dopo non ci sono ancora.</span></div>`; }
    else h+=`<div class="fa-riga-stato"><b>Genya e Gestionale tornano.</b> <span>${S.genya} documenti su ${S.genya}${quando?', ultima lettura '+quando:''}${(S.nuove_fatture+S.nuove_note)?`. Appena entrati: ${S.nuove_fatture+S.nuove_note}`:''}</span></div>`;
    if(dv){ n+=dv; h+=_faGr('Importo diverso da Genya','',S.importo_diverso.map(x=>{ const f=_faFat(x.id); return f?_faVoce(_faNome(f),`${_faDet(f)}. Genya dice ${_faE(x.genya)}`,_faE(f.importo),_faBt('fattura','Apri',f.id)):''; })); }
  }
  const gr=(t,sub,voci,conta)=>{ if(!voci.length) return; n+=conta==null?voci.length:conta; h+=_faGr(t,sub,voci); };
  const riga=(f,az)=>_faVoce(_faNome(f),_faDet(f)+(f.data_programmata?`, da pagare il ${_faD(f.data_programmata)}`:''),_faE(_faDebito(f)||f.importo),az);

  const ur=(_faRows||[]).filter(f=>_faDebito(f)>0&&['ritardo','settimana'].includes(_faPeriodo(f))).sort((a,b)=>a.data_programmata.localeCompare(b.data_programmata));
  gr('Da pagare entro 7 giorni','Le fatture a cui hai dato una data.',ur.map(f=>riga(f,_faBt('paga-f','Paga',f.id,'p')+_faBt('data','Sposta',f.id))));

  const pr=FA.senzaDb?[]:_faProposte(); FA._proposte=pr;
  gr('Già pagate in banca?','Un\'uscita dal conto corrisponde a queste fatture ancora aperte. Se è giusto, conferma.',pr.map((r,i)=>_faVoce(_faNome(r.f),`${_faDet(r.f)}. In banca ${r.movs.map(m=>_faD(m.data)).join(', ')}, riconosciuta ${r.certo?'dal numero di fattura':'dal nome e dall\'importo'}`,_faE(r.tot),_faBt('banca-ok','Conferma',i,'p')+_faBt('fattura','Apri',r.f.id))));
  if(!FA.banca&&!FA.bancaErr&&!FA.senzaDb) h+='<p class="fa-nota" style="margin-bottom:22px">Sto leggendo i movimenti della banca…</p>';
  if(FA.bancaErr) h+=`<p class="fa-nota" style="margin-bottom:22px">I movimenti della banca non si sono caricati: i pagamenti già fatti potrebbero non comparire qui. <button class="fa-b s t" data-a="banca-ric">Riprova</button></p>`;

  const nc=(_faRows||[]).filter(f=>_faNC(f)&&f.stato_verificato==='da_verificare').sort((a,b)=>String(b.data_fattura).localeCompare(String(a.data_fattura)));
  gr('Note di credito da sistemare','Non tolgono nulla dal debito finché non dici a cosa si riferiscono.',nc.map(f=>_faVoce(_faNome(f),_faDet(f),_faE(f.importo),_faBt('nc-usa','Scala da una fattura',f.id,'p')+_faBt('nc-credito','Tieni come credito',f.id)+_faBt('nc-gia','Già scalata',f.id))));

  const A=_faAssegni(), pross=_faPiu(today(),30);
  gr('Assegni in arrivo sul conto','Assegni consegnati, con la data entro 30 giorni.',A.fuori.filter(p=>p._mov||String(p.data_addebito||p.data)<=pross).map(p=>_faVoce(esc(p.fornitore),`Assegno ${esc(p.riferimento||'senza numero')} del ${_faD(p.data_addebito||p.data)}${p._mov?`. Uscito dal conto il ${_faD(p._mov.data)}`:''}`,_faE(p.importo),p._mov?_faBt('ass-ok','Segna incassato',p.id,'p'):_faBt('pag','Apri',p.id))));
  gr('Assegni usciti dal conto senza fornitore','La banca non dice a chi erano intestati. Se sai di chi sono, registrali.',A.orfani.map(m=>_faVoce('Assegno '+esc(_faNumAssegno(m)),'Uscito dal conto il '+_faD(m.data),_faE(m.importo),_faBt('ass-reg','Registra',m.chiave))));

  const dv=(_faRows||[]).filter(_faDaVer).sort((a,b)=>_faN(b.importo)-_faN(a.importo));
  gr('Fatture da verificare','Non sono contate nel debito finché non scegli.',dv.map(f=>riga(f,_faBt('st-aperta','È da pagare',f.id)+_faBt('st-pagata','È già pagata',f.id)+_faBt('st-doppione','È un doppione',f.id))));
  const dp=_faDoppi();
  gr('Possibili doppioni','Stesso fornitore, stesso numero e stesso importo.',dp.map(a=>{ const f=a.slice().sort((x,y)=>(x.fisco_chiave?1:0)-(y.fisco_chiave?1:0)||(_faDebito(y)>0?1:0)-(_faDebito(x)>0?1:0))[0]; return _faVoce(_faNome(f),`${_faDet(f)}, presente ${a.length} volte`,_faE(f.importo),_faBt('confronta','Confronta',f.id)); }));
  const sd=(_faRows||[]).filter(f=>_faDebito(f)>0&&!f.data_programmata), sc=(_faRows||[]).filter(f=>!_faNC(f)&&f.stato_verificato!=='doppione'&&!f.cantiere_id&&!f.cantiere_nome&&String(f.data_fattura||'')>=_faPiu(today(),-60));
  const so=[]; if(sd.length) so.push(_faVoce('Decidi quando pagare',`${_faQ(sd.length,'fattura aperta','fatture aperte')} senza una data`,_faE(sd.reduce((s,f)=>s+_faDebito(f),0)),_faBt('filtro','Vedi le fatture',null,'','data-v="senzadata"')));
  if(sc.length) so.push(_faVoce('Assegna le fatture alle commesse',`${_faQ(sc.length,'fattura','fatture')} degli ultimi 60 giorni senza commessa: il costo non entra nei margini`,_faE(sc.reduce((s,f)=>s+_faN(f.importo),0)),_faBt('filtro','Vedi le fatture',null,'','data-v="senzacommessa"')));
  const st=FA._storico=_faStorico();
  if(st.length) so.push(_faVoce('Completa il registro con i pagamenti passati',`${_faQ(st.length,'uscita','uscite')} dal conto per fatture già segnate pagate. Il debito non cambia: si riempiono solo estratti conto e report`,_faE(st.reduce((s,p)=>s+p.fatture.reduce((x,f)=>x+f.importo,0),0)),_faBt('storico','Aggiungi al registro')));
  if(so.length) h+=_faGr('Quando hai tempo','',so);
  if(!n) h+='<div class="fa-vuoto">Nessuna urgenza. Qui compaiono scadenze, pagamenti visti in banca, note di credito e avvisi.</div>';
  return {h,n};
}
const _faGr = (t,sub,voci) => `<section class="fa-gr"><header><div><h3>${t}</h3>${sub?`<p>${sub}</p>`:''}</div></header><div class="fa-lista">${voci.join('')}</div></section>`;

/* ══ FATTURE ══ */
const FA_FILTRI = [['dapagare','Da pagare',f=>_faDebito(f)>0],['ritardo','In ritardo',f=>_faDebito(f)>0&&_faPeriodo(f)==='ritardo'],['settimana','Entro 7 giorni',f=>_faDebito(f)>0&&_faPeriodo(f)==='settimana'],['mese','Entro 30 giorni',f=>_faDebito(f)>0&&_faPeriodo(f)==='mese'],['dopo','Più avanti',f=>_faDebito(f)>0&&_faPeriodo(f)==='dopo'],
  ['senzadata','Senza data',f=>_faDebito(f)>0&&!f.data_programmata],['vecchie','Aperte da oltre 90 giorni',f=>_faDebito(f)>0&&_faGG(f.data_fattura)>90],['verificare','Da verificare',_faDaVer],
  ['senzacommessa','Senza commessa',f=>!_faNC(f)&&f.stato_verificato!=='doppione'&&!f.cantiere_id&&!f.cantiere_nome],['note','Note di credito',_faNC],['pagate','Pagate',f=>!_faNC(f)&&f.stato_verificato==='pagata_confermata'],['tutte','Tutte',()=>true]];
function _faFiltrate(){
  const q=FA.q.trim().toLowerCase(), test=(FA_FILTRI.find(x=>x[0]===FA.filtro)||FA_FILTRI[0])[2];
  const v={ nome:f=>(FO2.dati[f._k]||{e:{nome:''}}).e.nome.toLowerCase(), numero:f=>String(_faNum(f)), data:f=>String(f.data_fattura||''), prog:f=>f.data_programmata||(FA.dir>0?'9999':''), stato:f=>_faStato(f)[1], importo:f=>_faN(f.importo), resta:f=>_faDebito(f) }[FA.sort];
  return (_faRows||[]).filter(f=>(q||test(f)) && (!FA.anno||String(f.data_fattura||'').slice(0,4)===FA.anno) &&
      (!q||[(FO2.dati[f._k]||{e:{}}).e.nome,f.fornitore,f.numero,f.rif_fornitore,f.cantiere_nome,f.note,String(f.importo).replace('.',',')].some(x=>String(x||'').toLowerCase().includes(q))))
    .sort((a,b)=>{ const x=v(a),y=v(b); return (typeof x==='number'?x-y:x.localeCompare(y,'it',{numeric:true}))*FA.dir||String(b.data_fattura||'').localeCompare(String(a.data_fattura||'')); });
}
function _faFatture(){
  const anni=[...new Set((_faRows||[]).map(f=>String(f.data_fattura||'').slice(0,4)).filter(Boolean))].sort().reverse();
  const princ=['dapagare','ritardo','senzadata','vecchie','verificare','senzacommessa','note','pagate','tutte'], chips=FA_FILTRI.filter(x=>princ.includes(x[0])||x[0]===FA.filtro);
  return `<div class="fa-barra"><input class="fa-c cerca" id="fa-q" type="search" aria-label="Cerca" placeholder="Cerca fornitore, numero, importo o commessa" value="${esc(FA.q)}">
    <select class="fa-c" id="fa-anno" aria-label="Anno"><option value="">Tutti gli anni</option>${anni.map(a=>`<option ${FA.anno===a?'selected':''}>${a}</option>`).join('')}</select></div>
    <div class="fa-chips" style="margin-bottom:12px">${chips.map(([k,t,fn])=>`<button class="${!FA.q&&FA.filtro===k?'on':''}" data-a="filtro" data-v="${k}">${t}<i>${(_faRows||[]).filter(fn).length}</i></button>`).join('')}</div>
    <div id="fa-tab">${_faTabella()}</div>`;
}
function _faTabella(){
  const righe=_faFiltrate(), vis=righe.slice(0,FA.quante);
  const ids=new Set(righe.map(f=>String(f.id))); [...FA.sel].forEach(i=>{ if(!ids.has(i)) FA.sel.delete(i); });
  if(!righe.length) return `<div class="fa-lista"><div class="fa-vuoto">${FA.q?'Nessuna fattura corrisponde alla ricerca.':'Nessuna fattura qui.'}</div></div>`;
  const th=(k,t,c)=>`<th class="${c||''}" aria-sort="${FA.sort===k?(FA.dir>0?'ascending':'descending'):'none'}"><button data-a="ordina" data-v="${k}">${t}${FA.sort===k?(FA.dir>0?' ↑':' ↓'):''}</button></th>`;
  const sel=righe.filter(f=>FA.sel.has(String(f.id)));
  return `<div class="fa-lista fa-tw"><table class="fa-t carte"><thead><tr><th><input type="checkbox" data-c="tutte" aria-label="Seleziona le fatture mostrate" ${vis.every(f=>FA.sel.has(String(f.id)))?'checked':''}></th>${th('nome','Fornitore')}${th('numero','Numero')}${th('data','Data')}${th('prog','Quando la pago')}${th('stato','Stato')}${th('importo','Importo','r')}${th('resta','Resta da pagare','r')}</tr></thead><tbody>
    ${vis.map(f=>{ const s=FA.sel.has(String(f.id)), r=_faDebito(f), g=_faGG(f.data_fattura); return `<tr class="${s?'sel':''}" data-a="fattura" data-id="${esc(f.id)}"><td><input type="checkbox" data-c="una" data-id="${esc(f.id)}" aria-label="Seleziona ${esc(_faNum(f))}" ${s?'checked':''}></td>
      <td class="c2"><b>${_faNome(f)}</b><span class="d">${f.cantiere_nome?esc(f.cantiere_nome):'Senza commessa'}</span></td><td class="c2">${esc(_faNum(f))}</td><td class="n nm">${_faD(f.data_fattura)}${r>0&&g>90?`<span class="d">${g} giorni fa</span>`:''}</td>
      <td class="n nm">${r>0?(f.data_programmata?_faD(f.data_programmata):`<button class="fa-b s t" data-a="data" data-id="${esc(f.id)}">Scegli</button>`):''}</td><td class="c2">${_faBadge(f)}</td><td class="r n c3">${_faE(f.importo)}</td><td class="r n c4">${r>0&&Math.abs(r-_faN(f.importo))>0.005?'<b>'+_faE(r)+'</b>':r>0?'<b class="nm">'+_faE(r)+'</b>':''}</td></tr>`; }).join('')}</tbody></table></div>
    <p class="fa-nota" style="margin-top:10px">${_faQ(righe.length,'documento','documenti')}, importo ${_faE(righe.reduce((s,f)=>s+_faN(f.importo),0))}, da pagare ${_faE(righe.reduce((s,f)=>s+_faDebito(f),0))}. ${righe.length>vis.length?`<button class="fa-b s" data-a="altre">Mostra altre ${Math.min(200,righe.length-vis.length)}</button>`:''}</p>
    ${sel.length?`<div class="fa-scelte"><b>${_faQ(sel.length,'scelta','scelte')}, ${_faE(sel.reduce((s,f)=>s+(_faDebito(f)||_faN(f.importo)),0))}</b><button class="fa-b s p" data-a="paga-sel">Paga</button><button class="fa-b s" data-a="data-sel">Scegli la data</button><button class="fa-b s" data-a="commessa-sel">Assegna a una commessa</button><button class="fa-b s" data-a="desel">Togli la selezione</button></div>`:''}`;
}

/* ══ FORNITORI ══ */
function _faFornitori(){
  const q=FA.cercaForn.trim().toLowerCase();
  let v=Object.values(FO2.dati).filter(d=>q?[d.e.nome,d.s&&d.s.piva].concat(d.s?d.s.alias:[]).some(x=>String(x||'').toLowerCase().includes(q)):FA.filtroForn==='tutti'||Math.abs(d.saldo)>0.005);
  v.sort((a,b)=>FA.filtroForn==='tutti'&&!q?a.e.nome.localeCompare(b.e.nome,'it'):b.saldo-a.saldo||a.e.nome.localeCompare(b.e.nome,'it'));
  const largo=window.innerWidth>1000, d=FO2.dati[FA.scelto]||(largo?v[0]:null); if(d&&largo) FA.scelto=d.k;
  return `<div class="fa-due ${d?'aperta':''}"><div class="fa-col1"><div class="fa-barra"><input class="fa-c cerca" style="max-width:none" id="fa-qf" type="search" aria-label="Cerca fornitore" placeholder="Cerca nome o partita IVA" value="${esc(FA.cercaForn)}"></div>
    <div class="fa-chips" style="margin-bottom:10px">${[['dapagare','Con un saldo'],['tutti','Tutti']].map(([k,t])=>`<button class="${!q&&FA.filtroForn===k?'on':''}" data-a="filtro-forn" data-v="${k}">${t}</button>`).join('')}</div>
    <div class="fa-lista fa-nomi" id="fa-nomi">${v.length?v.map(x=>`<button data-a="scheda" data-id="${esc(x.k)}" class="${d&&d.k===x.k?'on':''}"><span><b>${esc(x.e.nome)}</b><small>${x.aperte.length?_faQ(x.aperte.length,'aperta','aperte')+(x.piuVecchia?', dal '+_faD(x.piuVecchia):''):x.ultima?'ultima fattura '+_faD(x.ultima):''}</small></span><span class="n">${Math.abs(x.saldo)>0.005?_faE(x.saldo):''}</span></button>`).join(''):'<div class="fa-vuoto">Nessun fornitore trovato.</div>'}</div></div>
    <div class="fa-sch" id="fa-sch">${d?_faScheda(d):'<div class="fa-vuoto">Scegli un fornitore.</div>'}</div></div>`;
}
function _faScheda(d){
  const s=d.s, pz=[['fatture aperte',d.lordo],['note di credito',-d.crediti],['acconti',-d.acconti],['compensazioni',-d.compensato]].filter(x=>Math.abs(x[1])>0.005);
  const T=[['conto','Estratto conto'],['fatture','Fatture'],['pagamenti','Pagamenti'],['banca','Banca'],['dati','Dati']];
  let h=`<button class="fa-b s t fa-indietro" data-a="indietro">Tutti i fornitori</button><div class="fa-testa" style="margin-bottom:6px"><div><h2>${esc(d.e.nome)}</h2><div class="saldo n">${_faE(Math.abs(d.saldo))}</div><p class="fa-formula" style="margin:0">${d.saldo<-0.005?'A tuo credito':d.saldo>0.005?'Da pagare':'Nulla da pagare'}${pz.length>1?': '+pz.map(([t,v],i)=>(v<0?'meno ':i?'più ':'')+_faE(Math.abs(v))+' di '+t).join(', '):''}</p></div>
    ${s?`<div class="fa-az"><button class="fa-b p" data-a="paga-k" data-id="${esc(d.k)}">Registra un pagamento</button></div>`:''}</div>
    <div class="fa-viste" style="margin-top:12px">${T.map(([k,t])=>`<button class="${FA.tab===k?'on':''}" data-a="tab" data-v="${k}">${t}</button>`).join('')}</div>`;
  if(FA.tab==='fatture'){ const ff=d.ff.slice().sort((a,b)=>String(b.data_fattura||'').localeCompare(String(a.data_fattura||'')));
    h+=`<div class="fa-lista fa-tw"><table class="fa-t carte"><thead><tr><th>Numero</th><th>Data</th><th>Stato</th><th class="r">Importo</th><th class="r">Resta</th></tr></thead><tbody>${ff.map(f=>`<tr data-a="fattura" data-id="${esc(f.id)}"><td class="c2"><b>${esc(_faNum(f))}</b><span class="d">${f.cantiere_nome?esc(f.cantiere_nome):'Senza commessa'}</span></td><td class="n c2">${_faD(f.data_fattura)}</td><td class="c2">${_faBadge(f)}</td><td class="r n c3">${_faE(f.importo)}</td><td class="r n c4">${_faDebito(f)?_faE(_faDebito(f)):''}</td></tr>`).join('')}</tbody></table></div>`; }
  else if(FA.tab==='pagamenti') h+=_faTabPag(d.pag)+_faTabComp(d.comp);
  else if(FA.tab==='banca') h+='<div id="fa-banca"></div>';
  else if(FA.tab==='dati') h+=s?`<form id="fa-dati" class="fa-form" data-id="${esc(s.id)}"><label class="w">Nome<input name="nome" required value="${esc(s.nome)}"></label>
      <label>Partita IVA<input name="piva" inputmode="numeric" value="${esc(s.piva||'')}"></label><label>Di solito lo pago con<select name="metodo_abituale"><option value="">Nessuna abitudine</option>${['bonifico','assegno','contanti','carta','riba','addebito'].map(m=>`<option value="${m}" ${s.metodo_abituale===m?'selected':''}>${FA_METODI[m]}</option>`).join('')}</select></label>
      <label class="w">IBAN<input name="iban" autocomplete="off" value="${esc(s.iban||'')}"></label><label>Email<input name="email" type="email" value="${esc(s.email||'')}"></label><label>Telefono<input name="telefono" type="tel" value="${esc(s.telefono||'')}"></label>
      <label class="w">Note<textarea name="note" rows="3">${esc(s.note||'')}</textarea></label>
      <div class="w fa-az"><button class="fa-b p" type="submit">Salva i dati</button><button class="fa-b" type="button" data-a="unisci" data-id="${esc(s.id)}">È lo stesso di un altro fornitore</button></div>
      ${(s.alias||[]).length?`<p class="w fa-nota">Nelle fatture compare anche come: ${s.alias.map(esc).join(', ')}.</p>`:''}</form>`:'<div class="fa-vuoto">Questo nome non ha ancora una scheda.</div>';
  else { const R=faEstratto(d).reverse(); h+=`<div class="fa-barra"><button class="fa-b s" data-a="ec-xls" data-id="${esc(d.k)}">Scarica Excel</button><button class="fa-b s" data-a="ec-pdf" data-id="${esc(d.k)}">Stampa o PDF</button></div>
      <div class="fa-lista fa-tw"><table class="fa-t carte"><thead><tr><th>Data</th><th>Movimento</th><th class="r">Fatture</th><th class="r">Pagamenti</th><th class="r">Saldo</th></tr></thead><tbody>${R.map(r=>`<tr ${r.id?`data-a="${r.a}" data-id="${esc(r.id)}"`:''}><td class="n c1">${r.data?_faD(r.data):''}</td><td class="c2">${esc(r.testo)}${r.sub?`<span class="d">${esc(r.sub)}</span>`:''}</td><td class="r n c3">${r.dare?_faE(r.dare):''}</td><td class="r n c3 av">${r.avere?_faE(r.avere):''}</td><td class="r n c4"><b>${_faE(r.saldo)}</b></td></tr>`).join('')||'<tr><td colspan="5">Nessun movimento.</td></tr>'}</tbody></table></div>`; }
  return h;
}
// Estratto conto: fatture, pagamenti e saldo progressivo. L'ultimo saldo è il debito della scheda.
function faEstratto(d){
  const R=[];
  d.ff.forEach(f=>{
    if(_faDaVer(f)||(_faNC(f)&&f.stato_verificato==='da_verificare')) return;
    const nc=_faNC(f), imp=_faN(f.importo);
    if(nc){ R.push({data:f.data_fattura,o:1,testo:'Nota di credito '+_faNum(f),avere:-imp,a:'fattura',id:f.id});
      const us=FA.pag.filter(p=>p.nota_credito_id===f.id).reduce((s,p)=>s+_faN(p.importo),0), fuori=_faR2(-imp+_faDebito(f)-us);
      if(fuori>0.005) R.push({data:f.data_fattura,o:2,testo:'Nota '+_faNum(f)+' scalata in passato',sub:'Senza il dettaglio della fattura',dare:fuori}); }
    else { R.push({data:f.data_fattura,o:0,testo:'Fattura '+_faNum(f),sub:f.cantiere_nome||'',dare:imp,a:'fattura',id:f.id});
      const pg=_faPagDi(f.id).reduce((s,x)=>s+_faN(x.l.importo),0), fuori=_faR2(imp-_faDebito(f)-pg);
      if(fuori>0.005) R.push({data:f.data_fattura,o:2,testo:'Pagamento della fattura '+_faNum(f),sub:f.fonte_conferma||'Data non registrata',avere:fuori}); }
  });
  d.pag.filter(p=>p.metodo!=='nota_credito').forEach(p=>R.push({data:p.data,o:3,testo:FA_METODI[p.metodo]+(p.riferimento?' '+p.riferimento:''),sub:_faCopre(p),avere:_faN(p.importo),a:'pag',id:p.id}));
  d.comp.filter(p=>p.comp===true||p.metodo==='compensazione').forEach(p=>R.push({data:p.data,o:3,testo:'Compensazione',sub:p.note||'',avere:_faN(p.importo)}));
  R.sort((a,b)=>String(a.data||'').localeCompare(String(b.data||''))||a.o-b.o);
  let s=0; R.forEach(r=>{ s=_faR2(s+(r.dare||0)-(r.avere||0)); r.saldo=s; }); return R;
}
function _faTabBanca(){ const d=FO2.dati[FA.scelto]; if(!d) return; if(typeof _bncPann==='function'){ try{ QD.dati=null; }catch(e){} _bncPann('fa-banca',d.e.nome,'forn',()=>FA.vista==='fornitori'&&FA.tab==='banca'&&FA.scelto===d.k); } }

/* ══ PAGAMENTI ══ */
const _faCopre = p => { const l=FA.legami.filter(x=>x.pagamento_id===p.id).map(x=>{ const f=_faFat(x.fattura_id); return f?_faNum(f):'?'; }); return l.length?(l.length===1?'Fattura ':'Fatture ')+l.slice(0,4).join(', ')+(l.length>4?' e altre '+(l.length-4):''):'Acconto, nessuna fattura'; };
function _faTabPag(pp){
  if(!pp.length) return '<div class="fa-lista"><div class="fa-vuoto">Nessun pagamento registrato qui. Le fatture segnate pagate in passato non hanno data né metodo, quindi non compaiono.</div></div>';
  return `<div class="fa-lista fa-tw"><table class="fa-t carte"><thead><tr><th>Data</th><th>Fornitore</th><th>Metodo</th><th class="r">Importo</th></tr></thead><tbody>${pp.slice().sort((a,b)=>String(b.data).localeCompare(String(a.data))).slice(0,400).map(p=>`<tr data-a="pag" data-id="${esc(p.id)}"><td class="n c1">${_faD(p.data)}</td><td class="c2"><b>${esc(p.fornitore)}</b><span class="d">${esc(_faCopre(p))}${p._libero>0.005&&p._libero<_faN(p.importo)?`, restano ${_faE(p._libero)} da assegnare`:''}</span></td><td class="c2">${FA_METODI[p.metodo]}${p.riferimento?' '+esc(p.riferimento):''}${p.metodo==='assegno'&&p.origine==='manuale'?`<span class="d">${p.incassato_il||p.banca_chiave?'incassato':'in circolazione, data '+_faD(p.data_addebito||p.data)}</span>`:p.origine==='automatico'?'<span class="d">registrato da solo</span>':''}</td><td class="r n c3"><b>${_faE(p.importo)}</b></td></tr>`).join('')}</tbody></table></div>`;
}
const _faTabComp = cc => cc.length?`<section class="fa-gr" style="margin-top:22px"><header><h3>Compensazioni e pagamenti senza fattura</h3></header><div class="fa-lista">${cc.map(p=>_faVoce(esc(p.fornitore),`${p.comp===true||p.metodo==='compensazione'?'Compensazione':'Pagamento senza fattura, '+esc(p.metodo||'')} del ${_faD(p.data)}${p.note?'. '+esc(p.note):''}`,_faE(p.importo),'')).join('')}</div></section>`:'';
function _faInPeriodo(data,per){ if(!per||per==='tutto') return true; const o=today(), d=String(data||''); if(per==='mese') return d.slice(0,7)===o.slice(0,7); if(per==='90') return d>=_faPiu(o,-90); if(per==='anno') return d.slice(0,4)===o.slice(0,4); return d.slice(0,4)===per; }
function _faPagamenti(){
  const pp=FA.pag.filter(p=>(!FA.pMet||p.metodo===FA.pMet)&&_faInPeriodo(p.data,FA.pPer)), A=_faAssegni(), tot=pp.filter(p=>p.metodo!=='nota_credito').reduce((s,p)=>s+_faN(p.importo),0), lib=FA.pag.filter(p=>p._libero>0.005);
  return `${A.fuori.length?`<section class="fa-gr"><header><div><h3>Assegni in circolazione</h3><p>${_faE(A.fuori.reduce((s,p)=>s+_faN(p.importo),0))} che devono ancora uscire dal conto.</p></div></header><div class="fa-lista">${A.fuori.map(p=>_faVoce(esc(p.fornitore),`Assegno ${esc(p.riferimento||'senza numero')}. ${esc(_faCopre(p))}${p._mov?`. Uscito dal conto il ${_faD(p._mov.data)}`:''}`,`${_faE(p.importo)}<div class="d">${_faD(p.data_addebito||p.data)}</div>`,_faBt(p._mov?'ass-ok':'ass-mano','Segna incassato',p.id,p._mov?'p':'')+_faBt('pag','Apri',p.id))).join('')}</div></section>`:''}
    ${lib.length?`<section class="fa-gr"><header><div><h3>Acconti da assegnare</h3><p>Soldi già versati, non ancora collegati a una fattura.</p></div></header><div class="fa-lista">${lib.map(p=>_faVoce(esc(p.fornitore),`${FA_METODI[p.metodo]} del ${_faD(p.data)}`,_faE(p._libero),_faBt('acconto','Usa su una fattura',p.id))).join('')}</div></section>`:''}
    <div class="fa-barra"><select class="fa-c" id="fa-pper" aria-label="Periodo">${[['mese','Questo mese'],['90','Ultimi 90 giorni'],['anno','Quest\'anno'],[String(+today().slice(0,4)-1),'Anno scorso'],['tutto','Tutto']].map(([k,t])=>`<option value="${k}" ${FA.pPer===k?'selected':''}>${t}</option>`).join('')}</select>
      <select class="fa-c" id="fa-pmet" aria-label="Metodo"><option value="">Tutti i metodi</option>${Object.entries(FA_METODI).map(([k,t])=>`<option value="${k}" ${FA.pMet===k?'selected':''}>${t}</option>`).join('')}</select><span class="fa-nota">${_faQ(pp.length,'pagamento','pagamenti')}, ${_faE(tot)}</span>
      <button class="fa-b s" style="margin-left:auto" data-a="compensa">Compensazione con un cliente</button></div>${_faTabPag(pp)}${_faTabComp((DB.pagFornitori||[]).filter(p=>_faInPeriodo(p.data,FA.pPer)))}`;
}

/* ══ REPORT ══ */
const FA_REPORT = { scadenze:['Scadenzario','Cosa pagare e quando, comprese le fatture ancora senza data e gli assegni in circolazione.',0], debiti:['Debiti per fornitore','Quanto devi a ognuno e da quanto tempo.',0], mesi:['Spesa per mese','Fatture ricevute, al netto delle note di credito, e pagamenti in registro. Quelli più vecchi ci sono solo se trovati in banca.',1], forn:['Spesa per fornitore','Da chi compri di più.',1], commesse:['Spesa per commessa','Fatture assegnate a ogni commessa. IVA inclusa.',1], registro:['Registro dei pagamenti','Tutti i pagamenti con metodo, riferimento e fatture coperte.',1] };
// Ogni report è una tabella: la stessa va a schermo, in Excel e in stampa.
function faReportDati(k,per){
  const nel=d=>_faInPeriodo(d,per), buone=(_faRows||[]).filter(f=>f.stato_verificato!=='doppione'), nome=f=>(FO2.dati[f._k]||{e:{nome:f.fornitore}}).e.nome;
  if(k==='scadenze'){ const r=buone.filter(f=>_faDebito(f)>0).map(f=>[f.data_programmata||null,nome(f),'Fattura '+_faNum(f),f.data_fattura,_faDebito(f)]).concat(_faAssegni().fuori.map(p=>[p.data_addebito||p.data,p.fornitore,'Assegno '+(p.riferimento||''),p.data,_faN(p.importo)]));
    r.sort((a,b)=>String(a[0]||'9999').localeCompare(String(b[0]||'9999'))||String(a[3]||'').localeCompare(String(b[3]||''))); return {col:['Quando','Fornitore','Documento','Del','Importo'],tipi:'dttde',righe:r,tot:[4]}; }
  if(k==='debiti'){ const r=Object.values(FO2.dati).filter(d=>Math.abs(d.saldo)>0.005).map(d=>{ const e=[0,0,0,0]; d.aperte.forEach(f=>{ const g=_faGG(f.data_fattura)||0; e[g<=30?0:g<=60?1:g<=90?2:3]+=_faDebito(f); }); return [d.e.nome,...e.map(_faR2),_faR2(d.saldo-d.lordo),d.saldo]; }).sort((a,b)=>b[6]-a[6]);
    return {col:['Fornitore','Fino a 30 giorni','31 a 60','61 a 90','Oltre 90','Crediti e acconti','Saldo'],tipi:'teeeeee',righe:r,tot:[1,2,3,4,5,6]}; }
  if(k==='mesi'){ const m={}; const g=x=>m[x]=m[x]||[0,0,0]; buone.forEach(f=>{ if(!nel(f.data_fattura)) return; const x=g(String(f.data_fattura).slice(0,7)); x[0]+=_faN(f.importo); if(!_faNC(f)) x[1]++; }); FA.pag.forEach(p=>{ if(p.metodo!=='nota_credito'&&nel(p.data)) g(String(p.data).slice(0,7))[2]+=_faN(p.importo); });
    return {col:['Mese','Fatture','Importo','Pagamenti registrati'],tipi:'mnee',righe:Object.keys(m).sort().map(x=>[x,m[x][1],_faR2(m[x][0]),_faR2(m[x][2])]),tot:[1,2,3],barra:2}; }
  if(k==='forn'||k==='commesse'){ const m={}; buone.forEach(f=>{ if(!nel(f.data_fattura)) return; const x=k==='forn'?nome(f):(f.cantiere_nome||'Senza commessa'); m[x]=m[x]||[0,0]; m[x][1]+=_faN(f.importo); if(!_faNC(f)) m[x][0]++; });
    return {col:[k==='forn'?'Fornitore':'Commessa','Fatture','Importo'],tipi:'tne',righe:Object.entries(m).map(([n,x])=>[n,x[0],_faR2(x[1])]).sort((a,b)=>b[2]-a[2]),tot:[1,2],barra:2}; }
  return {col:['Data','Fornitore','Metodo','Riferimento','Fatture','Importo'],tipi:'dtttte',righe:FA.pag.filter(p=>nel(p.data)).sort((a,b)=>String(a.data).localeCompare(String(b.data))).map(p=>[p.data,p.fornitore,FA_METODI[p.metodo],p.riferimento||'',_faCopre(p).replace(/^Fatture? /,''),_faN(p.importo)]),tot:[5]};
}
const _faCella = (v,t) => v==null||v===''?(t==='d'?'Senza data':''):t==='e'&&!v?'':t==='e'?_faE(v):t==='d'?_faD(v):t==='m'?new Date(v+'-15T12:00').toLocaleDateString('it-IT',{month:'long',year:'numeric'}):String(v);
function _faTabRep(R,tagliata){ const dx=t=>t==='e'||t==='n', max=R.barra!=null?Math.max(1,...R.righe.map(r=>r[R.barra])):0, righe=tagliata?R.righe.slice(0,300):R.righe;
  return `<table class="fa-t"><thead><tr>${R.col.map((c,i)=>`<th class="${dx(R.tipi[i])?'r':''}">${c}</th>`).join('')}${max?'<th style="width:28%"></th>':''}</tr></thead><tbody>${righe.map(r=>`<tr>${r.map((v,i)=>`<td class="${dx(R.tipi[i])?'r n':R.tipi[i]==='d'?'n':''}">${esc(_faCella(v,R.tipi[i]))}</td>`).join('')}${max?`<td><div class="fa-bar" style="width:${Math.max(0,r[R.barra]/max*100).toFixed(1)}%"></div></td>`:''}</tr>`).join('')}</tbody><tfoot><tr>${R.col.map((c,i)=>`<td class="${dx(R.tipi[i])?'r n':''}">${i===0?'Totale':R.tot.includes(i)?esc(_faCella(_faR2(R.righe.reduce((s,r)=>s+r[i],0)),R.tipi[i])):''}</td>`).join('')}${max?'<td></td>':''}</tr></tfoot></table>`; }
function _faReport(){
  const D=FA_REPORT[FA.rep], R=faReportDati(FA.rep,D[2]?FA.rPer:'tutto'), y=+today().slice(0,4);
  return `<div class="fa-barra fa-chips">${Object.entries(FA_REPORT).map(([k,x])=>`<button class="${FA.rep===k?'on':''}" data-a="rep" data-v="${k}">${x[0]}</button>`).join('')}</div>
    <div class="fa-barra">${D[2]?`<select class="fa-c" id="fa-rper" aria-label="Periodo">${[['mese','Questo mese'],['90','Ultimi 90 giorni'],[String(y),String(y)],[String(y-1),String(y-1)],['tutto','Tutto']].map(([k,t])=>`<option value="${k}" ${FA.rPer===k?'selected':''}>${t}</option>`).join('')}</select>`:''}
    <button class="fa-b s" data-a="rep-xls">Scarica Excel</button><button class="fa-b s" data-a="rep-pdf">Stampa o PDF</button><span class="fa-nota">${D[1]}</span></div>
    <div class="fa-lista fa-tw">${R.righe.length?_faTabRep(R,true):'<div class="fa-vuoto">Nessun dato in questo periodo.</div>'}</div>${R.righe.length>300?'<p class="fa-nota" style="margin-top:8px">A schermo le prime 300 righe. Excel e PDF le contengono tutte.</p>':''}`;
}
function _faExcel(titolo,R){
  if(typeof XLSX==='undefined'){ toast('⚠ Excel non disponibile: controlla la connessione e riprova'); return; }
  const a=[[titolo],['Aggiornato al '+_faD(today())],[],R.col].concat(R.righe.map(r=>r.map((v,i)=>v==null?(R.tipi[i]==='d'?'Senza data':''):R.tipi[i]==='d'||R.tipi[i]==='m'?_faCella(v,R.tipi[i]):v)));
  a.push(R.col.map((c,i)=>i===0?'Totale':R.tot.includes(i)?_faR2(R.righe.reduce((s,r)=>s+(+r[i]||0),0)):''));
  const ws=XLSX.utils.aoa_to_sheet(a); ws['!cols']=R.col.map((c,i)=>({wch:R.tipi[i]==='t'?34:16}));
  for(let y=4;y<a.length;y++) R.tipi.split('').forEach((t,x)=>{ const c=ws[XLSX.utils.encode_cell({r:y,c:x})]; if(t==='e'&&c&&typeof c.v==='number') c.z='#,##0.00 "€"'; });
  const wb=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb,ws,'Report'); XLSX.writeFile(wb,titolo.replace(/[^\wàèéìòù]+/gi,'_')+'_'+today()+'.xlsx');
}
function _faStampa(titolo,R){
  const vecchio=document.getElementById('fa-stampa'); if(vecchio) vecchio.remove();
  const f=document.createElement('iframe'); f.id='fa-stampa'; f.title='Stampa'; f.style.cssText='position:fixed;width:0;height:0;border:0;right:0;bottom:0'; document.body.appendChild(f);
  const A=window.AZIENDA||{}, d=f.contentDocument; d.open();
  d.write(`<!doctype html><html lang="it"><meta charset="utf-8"><title>${esc(titolo)}</title><style>@page{margin:14mm}body{font:11px/1.4 "IBM Plex Sans",Helvetica,Arial,sans-serif;color:#201a12}h1{font-size:18px;margin:0}p{margin:2px 0 12px;color:#6a6154}table{width:100%;border-collapse:collapse}th{text-align:left;font-weight:600;border-bottom:1.5px solid #201a12;padding:5px 6px}td{padding:4px 6px;border-bottom:1px solid #e4dfd4}.r{text-align:right}.n{white-space:nowrap;font-variant-numeric:tabular-nums}tfoot td{font-weight:700;border-top:1.5px solid #201a12}thead{display:table-header-group}tfoot{display:table-row-group}tr{break-inside:avoid}</style><h1>${esc(titolo)}</h1><p>${esc(A.ragioneSociale||'')}, aggiornato al ${_faD(today())}. Importi IVA inclusa.</p>${_faTabRep(Object.assign({},R,{barra:null}))}</html>`); d.close();
  setTimeout(()=>{ f.contentWindow.focus(); f.contentWindow.print(); },150);
}
const _faEC = d => ({col:['Data','Movimento','Dettaglio','Fatture','Pagamenti','Saldo'],tipi:'dtteee',righe:faEstratto(d).map(r=>[r.data,r.testo,r.sub||'',r.dare||0,r.avere||0,r.saldo]),tot:[3,4]});

/* ══ PANNELLO LATERALE ══ */
function faPannello(titolo,corpo,piede){
  let p=document.getElementById('fa-pan');
  if(!p){ FA._fuoco=document.activeElement; const v=document.createElement('div'); v.id='fa-velo'; v.dataset.a='chiudi'; p=document.createElement('aside'); p.id='fa-pan'; p.setAttribute('role','dialog'); p.setAttribute('aria-modal','true'); p.setAttribute('aria-labelledby','fa-pan-t'); document.body.append(v,p); _faAscolta(v); _faAscolta(p); document.addEventListener('keydown',_faEsc); }
  const st=p.querySelector('.corpo'), y=st&&FA.pan===titolo?st.scrollTop:0;
  p.innerHTML=`<header><h2 id="fa-pan-t" tabindex="-1">${titolo}</h2><button class="fa-x" data-a="chiudi" aria-label="Chiudi">×</button></header><div class="corpo">${corpo}</div>${piede?`<footer>${piede}</footer>`:''}`;
  p.querySelector('.corpo').scrollTop=y; if(FA.pan!==titolo){ FA.pan=titolo; p.querySelector('h2').focus({preventScroll:true}); }
}
function faChiudi(){ document.removeEventListener('keydown',_faEsc); ['fa-pan','fa-velo'].forEach(i=>{ const e=document.getElementById(i); if(e) e.remove(); }); FA.pan=null; FA.F=null; if(FA._fuoco&&FA._fuoco.isConnected) FA._fuoco.focus({preventScroll:true}); }
function _faEsc(e){ if(e.key==='Escape'&&!document.getElementById('sm-ov')&&!document.querySelector('.sc-scrim.on,.sc-sheet.on')) faChiudi();
  if(e.key==='Tab'){ const p=document.getElementById('fa-pan'); if(!p) return; const a=[...p.querySelectorAll('button,input,select,textarea,a[href]')].filter(x=>!x.disabled&&x.offsetParent); if(!a.length) return; const u=document.activeElement; if(e.shiftKey&&(u===a[0]||!p.contains(u))){ e.preventDefault(); a[a.length-1].focus(); } else if(!e.shiftKey&&(u===a[a.length-1]||!p.contains(u))){ e.preventDefault(); a[0].focus(); } } }

/* ── fattura ── */
async function faFattura(id){
  const f=_faFat(id); if(!f) return; const r=_faDebito(f), nc=_faNC(f), pg=_faPagDi(f.id), forn=FO2.dati[f._k];
  const note=nc?FA.pag.filter(p=>p.nota_credito_id===f.id):[];
  if(typeof _fffBuildCant==='function') _fffBuildCant();
  const fuori=!nc&&f.stato_verificato!=='doppione'&&!_faDaVer(f)?_faR2(_faN(f.importo)-r-pg.reduce((s,x)=>s+_faN(x.l.importo),0)):0;
  const sposta=f.stato_verificato==='doppione'?_faBt('st-aperta','Non è un doppione',f.id):_faDaVer(f)?_faBt('st-aperta','È da pagare',f.id)+_faBt('st-pagata','È già pagata',f.id)+_faBt('st-doppione','È un doppione',f.id):nc?(f.stato_verificato==='da_verificare'?_faBt('nc-credito','Tieni come credito',f.id)+_faBt('nc-gia','Già scalata',f.id):!note.length?_faBt('nc-rivedi','Torna a "da sistemare"',f.id):''):!pg.length?(r>0?_faBt('st-pagata','Già pagata, senza dettagli',f.id)+_faBt('st-doppione','È un doppione',f.id):_faBt('st-aperta','Non è pagata',f.id)):'';
  faPannello(`${nc?'Nota di credito':'Fattura'} ${esc(_faNum(f))}`,`<div><button class="fa-b s t" style="padding-left:0;font-size:15px" data-a="vai-scheda" data-id="${esc(f._k)}">${esc(forn?forn.e.nome:f.fornitore)}</button><div style="font-size:26px;font-weight:600" class="n">${_faE(f.importo)}</div>${_faBadge(f)}${r>0&&r<_faN(f.importo)-0.005?` <span class="fa-nota">restano ${_faE(r)}</span>`:''}</div>
    <div class="fa-form">${!nc&&r>0?`<label>Quando la pago<input type="date" data-campo="data_programmata" data-id="${esc(f.id)}" value="${f.data_programmata||''}"></label>`:''}<label class="${!nc&&r>0?'':'w'}">Commessa<select data-campo="cantiere" data-id="${esc(f.id)}">${_faOpzCant(f)}</select></label><label class="w">Nota<textarea rows="2" data-campo="note" data-id="${esc(f.id)}">${esc(f.note||'')}</textarea></label></div>
    ${nc?(note.length?`<div><div class="fa-l">Usata così</div><div class="fa-lista">${note.map(p=>_faVoce(esc(_faCopre(p)),_faD(p.data),_faE(p.importo),_faBt('pag','Apri',p.id))).join('')}</div></div>`:''):`<div><div class="fa-l" style="margin-bottom:6px">Pagamenti</div>${pg.length||fuori>0.005?`<div class="fa-lista">${pg.map(x=>_faVoce(FA_METODI[x.p.metodo]+(x.p.riferimento?' '+esc(x.p.riferimento):''),_faD(x.p.data),_faE(x.l.importo),_faBt('pag','Apri',x.p.id))).join('')}${fuori>0.005?_faVoce('Pagato in passato',esc(f.fonte_conferma||'Senza data né metodo'),_faE(fuori),''):''}</div>`:'<p class="fa-nota">Nessun pagamento.</p>'}</div>`}
    <div id="fa-genya"><p class="fa-nota">${f.fisco_chiave?'Leggo i dettagli da Genya…':'Questa fattura non è collegata a un documento di Genya: è stata inserita a mano o da un file.'}</p></div>${sposta?`<div><div class="fa-l" style="margin-bottom:6px">Correggi lo stato</div><div class="fa-az">${sposta}</div></div>`:''}`,
    FA.senzaDb?'':nc?(f.stato_verificato!=='pagata_confermata'&&f.stato_verificato!=='doppione'?`<span></span><button class="fa-b p" data-a="nc-usa" data-id="${esc(f.id)}">Scala da una fattura</button>`:''):r>0?`<span></span><button class="fa-b p" data-a="paga-f" data-id="${esc(f.id)}">Registra il pagamento</button>`:'');
  if(!f.fisco_chiave) return; const tit=FA.pan;
  try{ const x=(await faLeggi('fisco_fatture?select=id,numero_protocollo,anno,imponibile,iva,oggetto,pagamento_txt,tipo_documento&chiave=eq.'+encodeURIComponent(f.fisco_chiave)))[0], el=document.getElementById('fa-genya'); if(!el||FA.pan!==tit) return;
    el.innerHTML=x?`<div class="fa-l" style="margin-bottom:6px">Da Genya</div><dl class="fa-dl"><dt>Data</dt><dd>${_faD(f.data_fattura)}</dd><dt>Protocollo</dt><dd>${esc(x.anno)}/${esc(x.numero_protocollo)}</dd><dt>Imponibile</dt><dd class="n">${_faE(x.imponibile)}</dd><dt>IVA</dt><dd class="n">${_faE(x.iva)}</dd><dt>Partita IVA</dt><dd>${esc(f.piva||'')}</dd>${x.pagamento_txt?`<dt>Metodo scritto in fattura</dt><dd>${esc(x.pagamento_txt)}</dd>`:''}</dl>${x.oggetto?`<p class="fa-nota" style="margin-top:10px">${esc(x.oggetto)}</p>`:''}`:'<p class="fa-nota">Il documento non si trova più in Genya.</p>';
  }catch(e){ const el=document.getElementById('fa-genya'); if(el&&FA.pan===tit) el.innerHTML='<p class="fa-nota">I dettagli di Genya non si sono caricati.</p>'; }
}
function _faOpzCant(f){ let h=typeof _fffCantOptions==='function'?_fffCantOptions(f?f.cantiere_nome:''):''; if(f&&f.cantiere_nome&&!/ selected/.test(h)) h=`<option value="__tieni" selected>${esc(f.cantiere_nome)}</option>`+h; return h; }

/* ── pagamento registrato ── */
function faPagamento(id){
  const p=FA.pag.find(x=>x.id===id); if(!p) return; const l=FA.legami.filter(x=>x.pagamento_id===id), ass=p.metodo==='assegno';
  faPannello(`${FA_METODI[p.metodo]}${p.riferimento?' '+esc(p.riferimento):''}`,`<div><b>${esc(p.fornitore)}</b><div style="font-size:26px;font-weight:600" class="n">${_faE(p.importo)}</div></div>
    <dl class="fa-dl"><dt>Data</dt><dd>${_faD(p.data)}</dd>${ass?`<dt>Data sull'assegno</dt><dd>${_faD(p.data_addebito||p.data)}</dd><dt>Incassato</dt><dd>${p.incassato_il?_faD(p.incassato_il):p.banca_chiave?'Sì':'Non ancora'}</dd>`:''}${p.conto?`<dt>Conto</dt><dd>${esc(p.conto)}</dd>`:''}<dt>Movimento in banca</dt><dd>${p.banca_chiave?'Collegato':'Non collegato'}</dd>${p.nota?`<dt>Nota</dt><dd>${esc(p.nota)}</dd>`:''}</dl>
    <div><div class="fa-l" style="margin-bottom:6px">Fatture coperte</div>${l.length?`<div class="fa-lista">${l.map(x=>{ const f=_faFat(x.fattura_id); return f?_faVoce('Fattura '+esc(_faNum(f)),_faD(f.data_fattura),_faE(x.importo),_faBt('fattura','Apri',f.id)):''; }).join('')}</div>`:'<p class="fa-nota">Nessuna: è un acconto.</p>'}${p._libero>0.005?`<p class="fa-nota" style="margin-top:8px">Restano ${_faE(p._libero)} da assegnare. ${_faBt('acconto','Usa su una fattura',p.id)}</p>`:''}</div>`,
    `<button class="fa-b r" data-a="annulla" data-id="${esc(id)}">Annulla il pagamento</button>${ass&&!p.incassato_il&&!p.banca_chiave?`<button class="fa-b" data-a="ass-mano" data-id="${esc(id)}">Segna incassato</button>`:''}`);
}

/* ── modulo: registra pagamento, usa acconto, scala nota di credito ── */
function faPaga(o){
  o=o||{}; const d=o.k&&FO2.dati[o.k];
  FA.F={ modo:o.modo||'paga', k:d&&d.s?d.k:null, metodo:o.metodo||(d&&d.s&&d.s.metodo_abituale)||'bonifico', data:o.data||today(), importo:o.importo||0, mano:!!o.importo, righe:{}, rif:o.rif||'', dataAss:o.data||today(), quanti:1, mov:o.mov||null, nota:'', tetto:o.tetto||null, fonte:o.fonte||null, tutti:false, richieste:[], err:'' };
  (o.fatture||[]).forEach(f=>{ FA.F.righe[f.id]=_faDebito(f); });
  const F=FA.F; if(F.tetto||o.importo){ F.importo=F.tetto||F.importo; if(F.k&&(o.importo&&!F.tetto||!o.fatture)) _faDistribuisci(); if(F.modo!=='paga') F.importo=_faSomma(); } else F.importo=_faSomma();
  faModulo();
}
const _faSomma = () => _faR2(Object.values(FA.F.righe).reduce((s,x)=>s+(x||0),0));
function _faApertePer(k){ const d=FO2.dati[k]; return d?d.aperte.slice().sort((a,b)=>String(a.data_programmata||a.data_fattura||'9').localeCompare(String(b.data_programmata||b.data_fattura||'9'))):[]; }
// Scritto l'importo, lo si divide: prima le fatture scelte, altrimenti dalla più vecchia
function _faDistribuisci(){ const F=FA.F, tetto=F.tetto||F.importo; let r=tetto; const scelte=Object.keys(F.righe), ord=_faApertePer(F.k).filter(f=>!scelte.length||scelte.includes(String(f.id))); F.righe={}; ord.forEach(f=>{ const x=_faR2(Math.min(r,_faDebito(f))); if(x>0.004){ F.righe[f.id]=x; r=_faR2(r-x); } }); }
// il nome del fornitore compare nel testo della banca? Contano le parole vere, non la forma societaria
const _faParole = s => String(s||'').toUpperCase().normalize('NFD').replace(/[^A-Z0-9 ]/g,' ').split(/\s+/).filter(x=>x.length>2&&!['SRL','SRLS','SPA','SNC','SAS','SOC','COOP','DEI','DEL','DELLA','SEMPLIFICATA','UNIPERSONALE','ITALIA'].includes(x));
function _faNomeIn(testo,nome){ const t=new Set(_faParole(testo)), n=_faParole(nome).slice(0,3); return n.length>0&&n.every(x=>t.has(x)); }
function _faMovVicini(){ const F=FA.F, d=FO2.dati[F.k]; if(!FA.banca||!d) return []; const u=_faMovUsati(), ass=F.metodo==='assegno';
  return FA.banca.mov.filter(m=>m.segno==='uscita'&&_faEAss(m)===ass).map(m=>{ const lib=_faLiberoMov(m,u), pari=F.importo>0&&Math.abs(lib-F.importo)<0.01, nome=!ass&&_faNomeIn([m.controparte_estratta,m.operazione,m.dettagli].join(' '),d.e.nome); return {m,lib,p:(pari?2:0)+(nome?1:0)}; })
    .filter(x=>x.lib>0.005&&(x.p>=2||(x.p===1&&!ass)||(F.mov===x.m.chiave))&&Math.abs(_faGG(x.m.data)-_faGG(F.data))<=120).sort((a,b)=>b.p-a.p||Math.abs(_faGG(a.m.data)-_faGG(F.data))-Math.abs(_faGG(b.m.data)-_faGG(F.data))).slice(0,6); }
// Ridisegna dopo che il fuoco si è spostato (Tab) e lo rimette dov'era: si compila tutto da tastiera
function _faRidisegna(){ setTimeout(()=>{ const p=document.getElementById('fa-pan'), a=document.activeElement; if(!FA.F||!p) return; let q='';
  if(a&&p.contains(a)) q=a.id?'#'+CSS.escape(a.id):a.dataset.c?`[data-c="${a.dataset.c}"][data-id="${CSS.escape(a.dataset.id)}"]`:a.dataset.a?`[data-a="${a.dataset.a}"]${a.dataset.v?`[data-v="${a.dataset.v}"]`:''}`:'';
  faModulo(); const n=q&&document.querySelector('#fa-pan '+q); if(n){ n.focus({preventScroll:true}); if(n.matches('input[inputmode]')) n.select(); } }); }
function faModulo(){
  const F=FA.F; if(!F) return; const d=FO2.dati[F.k], paga=F.modo==='paga', ap=F.k?_faApertePer(F.k):[], vis=F.tutti||ap.length<=8?ap:ap.filter((f,i)=>i<8||F.righe[f.id]);
  const nomi=Object.values(FO2.dati).filter(x=>x.s).sort((a,b)=>a.e.nome.localeCompare(b.e.nome,'it')), ass=paga&&F.metodo==='assegno', mv=paga&&F.k&&['bonifico','assegno','carta','addebito','riba'].includes(F.metodo)&&F.quanti<2?_faMovVicini():[];
  const tit=paga?'Registra un pagamento':F.modo==='acconto'?'Usa l\'acconto':'Scala la nota di credito';
  faPannello(tit,`${paga?`<label class="fa-l">Fornitore<select id="fa-m-forn" style="display:block;width:100%;margin-top:4px;color:var(--text)"><option value="">Scegli il fornitore</option>${nomi.map(x=>`<option value="${esc(x.k)}" ${x.k===F.k?'selected':''}>${esc(x.e.nome)}${x.saldo>0.005?' ('+_faE(x.saldo)+')':''}</option>`).join('')}</select></label>
      <div><div class="fa-l">Metodo</div><div class="fa-met">${['bonifico','assegno','contanti','carta','riba','addebito','altro'].map(m=>`<button type="button" aria-pressed="${F.metodo===m}" class="${F.metodo===m?'on':''}" data-a="m-metodo" data-v="${m}">${FA_METODI[m]}</button>`).join('')}</div></div>
      <div class="fa-form"><label>Importo${ass&&F.quanti>1?' totale':''}<input id="fa-m-imp" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${F.importo?_faTxt(F.importo):''}"></label><label>${ass?'Consegnato il':'Data'}<input id="fa-m-data" type="date" value="${F.data}"></label>
      ${ass?`<label>Numero assegno<input id="fa-m-rif" inputmode="numeric" autocomplete="off" value="${esc(F.rif)}"></label><label>Data sull'assegno<input id="fa-m-dass" type="date" value="${F.dataAss}"></label><label class="w">Quanti assegni, uno al mese<select id="fa-m-quanti">${[1,2,3,4,5,6,8,10,12].map(n=>`<option ${F.quanti===n?'selected':''}>${n}</option>`).join('')}</select></label>`:''}</div>${ass&&F.quanti>1?`<div id="fa-m-rate">${_faRateH()}</div>`:''}`
    :`<div><b>${esc(d.e.nome)}</b><p class="fa-nota">${F.modo==='acconto'?'Acconto disponibile':'Credito disponibile'}: ${_faE(F.tetto)}</p></div>`}
    ${F.k?`<div><div class="fa-l" style="margin-bottom:6px">${paga?'Quali fatture paghi':'Da quali fatture'}</div>${ap.length?`<div class="fa-lista">${vis.map(f=>{ const on=F.righe[f.id]!=null; return `<div class="fa-alloc"><input type="checkbox" data-c="m-riga" data-id="${esc(f.id)}" id="fa-r-${esc(f.id)}" ${on?'checked':''}><label for="fa-r-${esc(f.id)}">${esc(_faNum(f))} <span class="d">del ${_faD(f.data_fattura)}, restano ${_faE(_faDebito(f))}</span></label>${on?`<input inputmode="decimal" autocomplete="off" aria-label="Importo per ${esc(_faNum(f))}" data-c="m-imp" data-id="${esc(f.id)}" value="${_faTxt(F.righe[f.id])}">`:'<span></span>'}</div>`; }).join('')}</div>${vis.length<ap.length?`<button class="fa-b s t" data-a="m-tutte">Mostra tutte le ${ap.length}</button>`:''}`:`<p class="fa-nota">Nessuna fattura aperta${paga?': quello che versi resta come acconto':''}.</p>`}</div>`:''}
    ${mv.length?`<div><div class="fa-l" style="margin-bottom:6px">È uno di questi movimenti in banca?</div><div class="fa-lista">${mv.map(x=>`<label class="fa-alloc" style="cursor:pointer"><input type="checkbox" data-c="m-mov" data-id="${esc(x.m.chiave)}" ${F.mov===x.m.chiave?'checked':''}><span>${_faD(x.m.data)} <span class="d">${esc(String(x.m.operazione||x.m.dettagli||'').slice(0,70))}</span></span><span class="n" style="text-align:right">${_faE(x.lib)}</span></label>`).join('')}</div></div>`:''}
    ${paga?`<label class="fa-l">Nota<input id="fa-m-nota" autocomplete="off" style="display:block;width:100%;margin-top:4px;color:var(--text)" value="${esc(F.nota)}"></label>`:''}`,
    `<div id="fa-m-esito" style="flex:1 1 200px" aria-live="polite">${_faEsito()}</div><button class="fa-b p" id="fa-m-ok" data-a="m-salva" ${_faBlocco()?'disabled':''}>${paga?(ass&&F.quanti>1?`Registra ${F.quanti} assegni`:'Registra'):'Conferma'}</button>`);
}
// il primo motivo per cui non si può ancora registrare
function _faBlocco(){ const F=FA.F, s=_faSomma(); if(!F.k) return 'Scegli il fornitore'; if(!(F.importo>0)) return F.modo==='paga'?'Scrivi l\'importo o scegli le fatture':'Scegli almeno una fattura';
  for(const [id,x] of Object.entries(F.righe)){ const f=_faFat(id); if(!(x>0)) return 'Scrivi l\'importo della fattura '+(f?_faNum(f):''); if(f&&x>_faDebito(f)+0.005) return `Sulla fattura ${_faNum(f)} restano solo ${_faE(_faDebito(f))}`; }
  if(s>F.importo+0.005) return `Le fatture superano l'importo di ${_faE(s-F.importo)}`; if(F.tetto&&s>F.tetto+0.005) return `Il credito disponibile è ${_faE(F.tetto)}`;
  if(F.modo==='paga'){ if(!F.data) return 'Scrivi la data'; if(F.metodo==='assegno'&&!F.dataAss) return 'Scrivi la data sull\'assegno'; if(F.metodo!=='assegno'&&F.data>today()) return 'La data è nel futuro: per programmarla usa "Quando la pago"';
    if(F.mov){ const m=FA.banca.mov.find(x=>x.chiave===F.mov); if(m&&F.importo>_faLiberoMov(m)+0.01) return `Il movimento in banca è di ${_faE(_faLiberoMov(m))}`; } } return ''; }
function _faEsito(){ const F=FA.F; if(F.err) return `<span class="fa-err">${esc(F.err)}</span>`; const b=_faBlocco(); if(b) return `<span class="fa-nota">${esc(b)}</span>`; const n=Object.keys(F.righe).length, a=_faR2(F.importo-_faSomma()); return `<b class="n">${_faE(F.importo)}</b><div class="fa-nota">${n?_faQ(n,'fattura','fatture'):''}${a>0.005&&F.modo==='paga'?`${n?', ':''}${_faE(a)} come acconto`:''}</div>`; }
function _faRate(){ const F=FA.F, n=F.quanti, base=Math.floor(F.importo*100/n)/100, num=/^\d+$/.test(F.rif.trim())?F.rif.trim():'';
  return Array.from({length:n},(_,i)=>({importo:i===n-1?_faR2(F.importo-base*(n-1)):base,data:_faMese(F.dataAss,i),rif:num?String(BigInt(num)+BigInt(i)).padStart(num.length,'0'):(F.rif.trim()&&n===1?F.rif.trim():'')})); }
const _faRateH = () => { const F=FA.F; return F.importo>0&&F.dataAss?`<div class="fa-lista">${_faRate().map((r,i)=>_faVoce(r.rif?'Assegno '+esc(r.rif):'Assegno '+(i+1),_faD(r.data),_faE(r.importo),'')).join('')}</div>`:''; };
// aggiorna solo piede e rate mentre si scrive, senza perdere il cursore
function _faVivo(){ const e=document.getElementById('fa-m-esito'), b=document.getElementById('fa-m-ok'), r=document.getElementById('fa-m-rate'); if(e) e.innerHTML=_faEsito(); if(b) b.disabled=!!_faBlocco(); if(r) r.innerHTML=_faRateH(); }
async function faSalvaModulo(btn){
  const F=FA.F; if(!F||_faBlocco()||F.salva) return; F.salva=true; F.err=''; btn.disabled=true; btn.textContent='Registro…';
  const righe=Object.entries(F.righe).map(([id,importo])=>({id,importo})), nome=FO2.dati[F.k].e.nome;
  try{
    if(F.modo==='acconto') await _faRpc('forn_usa_acconto',{p_pag:F.fonte,p_fatture:righe});
    else { const base={fornitore_id:F.k,data:F.data,metodo:F.metodo,nota:F.nota||null};
      let lista;
      if(F.modo==='nota') lista=[{...base,metodo:'nota_credito',data:today(),importo:F.importo,nota_credito_id:F.fonte,fatture:righe}];
      else if(F.metodo==='assegno'){ const code=righe.map(x=>({...x})); const m=F.mov&&FA.banca.mov.find(x=>x.chiave===F.mov);
        lista=_faRate().map(r=>{ let resta=r.importo; const fs=[]; while(resta>0.004&&code.length){ const x=_faR2(Math.min(resta,code[0].importo)); fs.push({id:code[0].id,importo:x}); resta=_faR2(resta-x); code[0].importo=_faR2(code[0].importo-x); if(code[0].importo<0.005) code.shift(); }
          return {...base,importo:r.importo,riferimento:r.rif,data_addebito:r.data,fatture:fs,...(m?{banca_chiave:m.chiave,conto:m.conto,incassato_il:m.data}:{})}; }); }
      else { const m=F.mov&&FA.banca.mov.find(x=>x.chiave===F.mov); lista=[{...base,importo:F.importo,riferimento:F.rif||null,fatture:righe,...(m?{banca_chiave:m.chiave,conto:m.conto}:{})}]; }
      lista.forEach((x,i)=>{ x.richiesta=F.richieste[i]=F.richieste[i]||crypto.randomUUID(); });
      await _faRpc('forn_registra_pagamenti',{p:lista});
    }
    toast(F.modo==='paga'?`✓ Registrato: ${_faE(F.importo)} a ${nome}`:'✓ Scalato dalle fatture'); FA.sel.clear(); faChiudi(); await faCarica(); faRender();
  }catch(e){ F.salva=false; F.err='Non registrato. '+(e.message||e); faModulo(); }
}

/* ── finestre piccole ── */
function faData(ids){ const ff=ids.map(_faFat).filter(f=>f&&_faDebito(f)>0); if(!ff.length){ toast('Scegli almeno una fattura da pagare'); return; } const o=today(), v=ff.length===1?ff[0].data_programmata||'':'';
  FA._ids=ff.map(f=>f.id); faPannello('Quando la pago',`<p class="fa-nota">${ff.length===1?_faNome(ff[0])+', fattura '+esc(_faNum(ff[0])):_faQ(ff.length,'fattura','fatture')}: ${_faE(ff.reduce((s,f)=>s+_faDebito(f),0))}</p><div class="fa-met">${[['Oggi',o],['Tra 7 giorni',_faPiu(o,7)],['Tra 30 giorni',_faPiu(o,30)],['Fine mese',isoLocale(new Date(+o.slice(0,4),+o.slice(5,7),0,12))],['Fine mese prossimo',isoLocale(new Date(+o.slice(0,4),+o.slice(5,7)+1,0,12))]].map(([t,d])=>`<button data-a="data-rapida" data-v="${d}">${t}</button>`).join('')}</div><label class="fa-l">Oppure scegli un giorno<input id="fa-d" type="date" value="${v}" style="display:block;width:100%;margin-top:4px;color:var(--text)"></label>`,
    `<button class="fa-b" data-a="data-ok" data-v="">Togli la data</button><button class="fa-b p" data-a="data-ok">Salva la data</button>`); }
function faCommessa(ids){ FA._ids=ids; _fffBuildCant(); faPannello('Assegna a una commessa',`<p class="fa-nota">${_faQ(ids.length,'fattura scelta','fatture scelte')}. Il costo entra nei margini della commessa.</p><label class="fa-l">Commessa<select id="fa-cant" style="display:block;width:100%;margin-top:4px;color:var(--text)">${_faOpzCant()}</select></label>`,'<span></span><button class="fa-b p" data-a="commessa-ok">Assegna</button>'); }
function faUnisci(id){ const s=FA.schede.find(x=>x.id===id); faPannello('Unisci due fornitori',`<p class="fa-nota">Le fatture e i pagamenti di <b>${esc(s.nome)}</b> passano al fornitore che scegli. Non si può tornare indietro da qui.</p><label class="fa-l">È lo stesso di<select id="fa-un" style="display:block;width:100%;margin-top:4px;color:var(--text)"><option value="">Scegli il fornitore</option>${FA.schede.filter(x=>x.id!==id&&!(x.piva&&s.piva)).sort((a,b)=>a.nome.localeCompare(b.nome,'it')).map(x=>`<option value="${esc(x.id)}">${esc(x.nome)}</option>`).join('')}</select></label>${s.piva?'<p class="fa-nota">Nell\'elenco ci sono solo quelli senza partita IVA: due partite IVA diverse sono due fornitori distinti.</p>':''}`,`<span></span><button class="fa-b p" data-a="unisci-ok" data-id="${esc(id)}">Unisci</button>`); }
function faConfronta(id){ const f=_faFat(id), g=_faDoppi().find(a=>a.some(x=>x.id===id))||[f]; faPannello('Possibili doppioni',`<p class="fa-nota">${_faNome(f)}. Se è la stessa fattura entrata più volte, segna come doppione quella in più: esce dal debito ma resta consultabile.</p>${g.map(x=>`<div class="fa-lista" style="padding:12px 14px"><dl class="fa-dl"><dt>Numero</dt><dd>${esc(_faNum(x))}</dd><dt>Nel Gestionale</dt><dd>${esc(x.numero)}</dd><dt>Data</dt><dd>${_faD(x.data_fattura)}</dd><dt>Importo</dt><dd class="n">${_faE(x.importo)}</dd><dt>Stato</dt><dd>${_faBadge(x)}</dd><dt>Genya</dt><dd>${x.fisco_chiave?'Collegata':'Non collegata'}</dd></dl><div class="fa-az" style="margin-top:10px">${_faBt('st-doppione','È il doppione',x.id)}${_faBt('fattura','Apri',x.id)}</div></div>`).join('')}`); }

/* ── azioni ── */
async function _faFai(fn,ok){ try{ await fn(); if(ok) toast('✓ '+ok); }catch(e){ toast('⚠ Non salvato: '+(e.message||e)); return false; } return true; }
function _faDopo(){ if(typeof invalidaCache==='function') invalidaCache(); fo2Calcola(); faRender(); }
async function _faSalvaF(ids,corpo,ok){ let fatti=0; const r=await _faFai(async()=>{ for(const id of ids){ const riga=await _faPatch('fatture_acquisto',id,{...corpo,aggiornato_il:new Date().toISOString()}); const f=_faFat(id); if(f) Object.assign(f,riga); fatti++; } },ok); if(!r&&fatti) toast(`⚠ Salvate ${fatti} su ${ids.length}: riprova con le altre`); _faDopo(); return r; }
async function _faStatoF(id,s){ const f=_faFat(id); if(!f) return; const imp=_faN(f.importo);
  const c={aperta:{stato_verificato:'aperta',stato_smart:'Da pagare',residuo:imp},pagata:{stato_verificato:'pagata_confermata',stato_smart:'Pagata',residuo:0},doppione:{stato_verificato:'doppione',residuo:0}}[s];
  if(s==='pagata'&&!confirm(`Segnare pagata la fattura ${_faNum(f)} senza data né metodo?\n\nSe sai quando e come l'hai pagata, usa "Registra il pagamento".`)) return;
  if(s==='doppione'&&_faPagDi(id).length){ toast('⚠ Ha dei pagamenti collegati: annullali prima'); return; }
  if(await _faSalvaF([id],c,{aperta:'Ora è da pagare',pagata:'Segnata pagata',doppione:'Segnata come doppione'}[s])){ if(FA.pan) faChiudi(); await faCarica(); faRender(); } }
async function _faIncassato(id,m){ const p=FA.pag.find(x=>x.id===id); if(!p) return; const c=m?{incassato_il:m.data,banca_chiave:m.chiave,conto:m.conto||null}:{incassato_il:today()};
  if(await _faFai(async()=>{ Object.assign(p,await _faPatch('fornitori_pagamenti',id,c)); },'Assegno incassato')){ if(FA.pan) faChiudi(); _faDopo(); } }

const FA_AZ = {
  ricarica:async()=>{ await faCarica(); faRender(); faBanca(true); }, 'banca-ric':()=>{ FA.bancaErr=''; faRender(); faBanca(true); },
  vista:t=>{ FA.vista=t.v; FA.sel.clear(); faRender(); }, chiudi:faChiudi,
  filtro:t=>{ FA.vista='fatture'; FA.filtro=t.v; FA.q=''; FA.quante=100; FA.sel.clear(); faRender(); }, altre:()=>{ FA.quante+=200; _faAggTab(); },
  ordina:t=>{ if(FA.sort===t.v) FA.dir=-FA.dir; else { FA.sort=t.v; FA.dir=['data','importo','resta'].includes(t.v)?-1:1; } _faAggTab(); }, desel:()=>{ FA.sel.clear(); _faAggTab(); },
  fattura:t=>faFattura(t.id), pag:t=>faPagamento(t.id),
  'filtro-forn':t=>{ FA.filtroForn=t.v; FA.cercaForn=''; faCorpo(); }, scheda:t=>{ FA.scelto=t.id; const n=document.getElementById('fa-nomi'), y=n?n.scrollTop:0; faCorpo(); const m=document.getElementById('fa-nomi'); if(m) m.scrollTop=y; if(window.innerWidth<=1000) document.getElementById('fa-sch').scrollIntoView({block:'start'}); }, indietro:()=>{ FA.scelto=null; faCorpo(); }, tab:t=>{ FA.tab=t.v; faCorpo(); },
  'vai-scheda':t=>{ faChiudi(); FA.vista='fornitori'; FA.scelto=t.id; FA.tab='conto'; faRender(); },
  paga:()=>faPaga(FA.vista==='fornitori'?{k:FA.scelto}:{}), 'paga-k':t=>faPaga({k:t.id}), 'paga-f':t=>{ const f=_faFat(t.id); faPaga({k:f._k,fatture:[f]}); },
  'paga-sel':()=>{ const ff=[...FA.sel].map(_faFat).filter(f=>f&&_faDebito(f)>0); if(!ff.length) return toast('Nelle scelte non c\'è nulla da pagare'); if(new Set(ff.map(f=>f._k)).size>1) return toast('⚠ Un pagamento va a un solo fornitore: scegli fatture dello stesso'); faPaga({k:ff[0]._k,fatture:ff}); },
  'm-metodo':t=>{ FA.F.metodo=t.v; FA.F.mov=null; if(t.v!=='assegno') FA.F.quanti=1; _faRidisegna(); }, 'm-tutte':()=>{ FA.F.tutti=true; faModulo(); }, 'm-salva':(t,b)=>faSalvaModulo(b),
  acconto:t=>{ const p=FA.pag.find(x=>x.id===t.id); faPaga({modo:'acconto',k:p._k,tetto:p._libero,fonte:p.id}); },
  'nc-usa':t=>{ const f=_faFat(t.id); faPaga({modo:'nota',k:f._k,tetto:_faR2(f.stato_verificato==='da_verificare'?-f.importo:-_faDebito(f)),fonte:f.id}); },
  'nc-credito':async t=>{ const f=_faFat(t.id); if(await _faSalvaF([t.id],{stato_verificato:'aperta',residuo:_faN(f.importo)},'Tenuta come credito')&&FA.pan) faFattura(t.id); },
  'nc-gia':async t=>{ if(await _faSalvaF([t.id],{stato_verificato:'pagata_confermata',residuo:0},'Segnata già scalata')&&FA.pan) faFattura(t.id); },
  'nc-rivedi':async t=>{ if(await _faSalvaF([t.id],{stato_verificato:'da_verificare',residuo:0},'Da sistemare')) faFattura(t.id); },
  'st-aperta':t=>_faStatoF(t.id,'aperta'), 'st-pagata':t=>_faStatoF(t.id,'pagata'), 'st-doppione':t=>_faStatoF(t.id,'doppione'), confronta:t=>faConfronta(t.id),
  data:t=>faData([t.id]), 'data-sel':()=>faData([...FA.sel]), 'data-rapida':t=>{ document.getElementById('fa-d').value=t.v; },
  'data-ok':async t=>{ const v=t.v===''?null:document.getElementById('fa-d').value; if(t.v!==''&&!v) return toast('Scegli un giorno'); const ids=FA._ids; faChiudi(); FA.sel.clear(); await _faSalvaF(ids,{data_programmata:v},v?'Da pagare il '+_faD(v):'Data tolta'); },
  'commessa-sel':()=>faCommessa([...FA.sel]), 'commessa-ok':async()=>{ const c=_faCant(document.getElementById('fa-cant').value); const ids=FA._ids; faChiudi(); FA.sel.clear(); await _faSalvaF(ids,c,c.cantiere_nome?'Assegnate a '+c.cantiere_nome:'Commessa tolta'); },
  'ass-ok':t=>{ const p=FA.pag.find(x=>x.id===t.id); return _faIncassato(t.id,p&&p._mov); }, 'ass-mano':t=>{ const p=FA.pag.find(x=>x.id===t.id); if(confirm(`L'assegno ${p.riferimento||''} di ${_faE(p.importo)} è stato incassato?`)) return _faIncassato(t.id,null); },
  'ass-reg':t=>{ const m=FA.banca.mov.find(x=>x.chiave===t.id); faPaga({metodo:'assegno',importo:_faLiberoMov(m),data:m.data,rif:_faNumAssegno(m),mov:m.chiave}); },
  'banca-ok':async(t,b)=>{ const r=FA._proposte[+t.id]; if(!r) return; b.disabled=true; const f=r.f; b.dataset.ids=b.dataset.ids||r.movs.map(()=>crypto.randomUUID()).join(','); const ids=b.dataset.ids.split(',');
    if(await _faFai(()=>_faRpc('forn_registra_pagamenti',{p:r.movs.map((m,i)=>{ const o=FA.banca.mov.find(x=>x.chiave===m.chiave), q=_faMetodoMov(o); return {richiesta:ids[i],fornitore_id:f.fornitore_id,data:m.data,importo:m.usa,...q,incassato_il:q.metodo==='assegno'?m.data:null,banca_chiave:m.chiave,conto:m.conto||null,fatture:[{id:f.id,importo:m.usa}]}; })}),'Pagamento registrato')){ await faCarica(); faRender(); } else b.disabled=false; },
  storico:async(t,b)=>{ b.disabled=true; let n=0; if(await _faFai(async()=>{ n=await _faRpc('forn_registra_storico',{p:FA._storico}); })){ toast('✓ '+_faQ(n,'pagamento aggiunto','pagamenti aggiunti')+' al registro'); await faCarica(); faRender(); } else b.disabled=false; },
  annulla:async(t,b)=>{ const p=FA.pag.find(x=>x.id===t.id); if(!confirm(`Annullare questo pagamento di ${_faE(p.importo)} a ${p.fornitore}?\n\nLe fatture che copriva tornano da pagare.`)) return; b.disabled=true; if(await _faFai(()=>_faRpc('forn_annulla_pagamento',{p_pag:t.id}),'Pagamento annullato')){ faChiudi(); await faCarica(); faRender(); } else b.disabled=false; },
  compensa:()=>apriCompensazione(), unisci:t=>faUnisci(t.id), 'unisci-ok':async t=>{ const a=document.getElementById('fa-un').value; if(!a) return toast('Scegli il fornitore'); if(await _faFai(()=>_faRpc('forn_unisci',{p_da:t.id,p_a:a}),'Fornitori uniti')){ faChiudi(); FA.scelto=a; await faCarica(); faRender(); } },
  rep:t=>{ FA.rep=t.v; faCorpo(); }, 'rep-xls':()=>_faExcel(FA_REPORT[FA.rep][0],faReportDati(FA.rep,FA_REPORT[FA.rep][2]?FA.rPer:'tutto')), 'rep-pdf':()=>_faStampa(FA_REPORT[FA.rep][0],faReportDati(FA.rep,FA_REPORT[FA.rep][2]?FA.rPer:'tutto')),
  'ec-xls':t=>{ const d=FO2.dati[t.id]; _faExcel('Estratto conto '+d.e.nome,_faEC(d)); }, 'ec-pdf':t=>{ const d=FO2.dati[t.id]; _faStampa('Estratto conto '+d.e.nome,_faEC(d)); }
};
function _faCant(v){ const c=v&&((_fffCant||[]).find(x=>x.id===v)||(DB.cantieri||[]).find(x=>x.id===v)); return {cantiere_id:c?c.id:null,cantiere_nome:c?c.nome:null}; }
function _faAggTab(){ const t=document.getElementById('fa-tab'); if(t) t.innerHTML=_faTabella(); document.querySelectorAll('#fa-corpo .fa-chips [data-a=filtro]').forEach(b=>b.classList.toggle('on',!FA.q&&b.dataset.v===FA.filtro)); }
function _faAscolta(el){
  el.addEventListener('click',e=>{ if(e.target.closest('input,select,textarea,label')) return; const t=e.target.closest('[data-a]'); if(!t||!el.contains(t)||t.disabled) return; const fn=FA_AZ[t.dataset.a]; if(fn){ e.stopPropagation(); fn(t.dataset,t); } });
  el.addEventListener('input',e=>{ const t=e.target, F=FA.F;
    if(t.id==='fa-q'){ FA.q=t.value; FA.quante=100; clearTimeout(FA._tq); FA._tq=setTimeout(_faAggTab,120); }
    else if(t.id==='fa-qf'){ FA.cercaForn=t.value; clearTimeout(FA._tq); FA._tq=setTimeout(()=>{ const p=t.selectionStart; faCorpo(); const n=document.getElementById('fa-qf'); if(n){ n.focus(); n.setSelectionRange(p,p); } },150); }
    else if(!F) return;
    else if(t.id==='fa-m-imp'){ F.err=''; F.importo=_faImp(t.value)||0; F.mano=t.value.trim()!==''; _faVivo(); }
    else if(t.id==='fa-m-rif'){ F.rif=t.value; _faVivo(); } else if(t.id==='fa-m-nota') F.nota=t.value;
    else if(t.dataset.c==='m-imp'){ F.err=''; F.righe[t.dataset.id]=_faImp(t.value)||0; if(!F.mano||F.modo!=='paga'){ F.importo=_faSomma(); const i=document.getElementById('fa-m-imp'); if(i) i.value=_faTxt(F.importo); } _faVivo(); } });
  el.addEventListener('change',async e=>{ const t=e.target, F=FA.F, id=t.dataset.id;
    if(t.dataset.c==='una'){ t.checked?FA.sel.add(id):FA.sel.delete(id); _faAggTab(); } else if(t.dataset.c==='tutte'){ _faFiltrate().slice(0,FA.quante).forEach(f=>t.checked?FA.sel.add(String(f.id)):FA.sel.delete(String(f.id))); _faAggTab(); }
    else if(t.id==='fa-anno'){ FA.anno=t.value; _faAggTab(); } else if(t.id==='fa-pper'){ FA.pPer=t.value; faCorpo(); } else if(t.id==='fa-pmet'){ FA.pMet=t.value; faCorpo(); } else if(t.id==='fa-rper'){ FA.rPer=t.value; faCorpo(); }
    else if(t.dataset.campo){ const f=_faFat(id), k=t.dataset.campo; if(k==='cantiere'){ if(t.value==='__tieni') return; await _faSalvaF([id],_faCant(t.value),'Commessa salvata'); } else { const v=t.value.trim()||null; if(v!==(f[k]||null)) await _faSalvaF([id],{[k]:v},k==='note'?'Nota salvata':v?'Da pagare il '+_faD(v):'Data tolta'); } }
    else if(!F) return;
    else if(t.id==='fa-m-forn'){ F.k=t.value||null; F.righe={}; F.tutti=false; const d=FO2.dati[F.k]; if(d&&d.s&&d.s.metodo_abituale&&!F.mov) F.metodo=d.s.metodo_abituale; if(F.mano&&F.importo&&F.k) _faDistribuisci(); else if(!F.mano) F.importo=0; _faRidisegna(); }
    else if(t.id==='fa-m-imp'){ if(F.mano&&F.importo&&F.k) _faDistribuisci(); _faRidisegna(); }
    else if(t.id==='fa-m-data'){ F.data=t.value; _faRidisegna(); } else if(t.id==='fa-m-dass'){ F.dataAss=t.value; _faRidisegna(); } else if(t.id==='fa-m-quanti'){ F.quanti=+t.value; F.mov=null; _faRidisegna(); }
    else if(t.dataset.c==='m-riga'){ F.err=''; if(t.checked){ const r=_faDebito(_faFat(id)), libero=F.mano||F.tetto?_faR2((F.tetto||F.importo)-_faSomma()):r; F.righe[id]=_faR2(Math.min(r,libero>0?libero:r)); } else delete F.righe[id]; if(!F.mano||F.modo!=='paga') F.importo=_faSomma(); _faRidisegna(); }
    else if(t.dataset.c==='m-mov'){ F.mov=t.checked?id:null; const m=F.mov&&FA.banca.mov.find(x=>x.chiave===id); if(m){ F.data=m.data; if(F.metodo==='assegno'){ F.dataAss=m.data; F.rif=F.rif||_faNumAssegno(m); } if(!F.importo){ F.importo=_faLiberoMov(m); F.mano=true; _faDistribuisci(); } } _faRidisegna(); } });
  el.addEventListener('submit',async e=>{ if(e.target.id!=='fa-dati') return; e.preventDefault(); const d=Object.fromEntries([...new FormData(e.target)].map(([k,v])=>[k,String(v).trim()||null])); if(!d.nome) return; if(d.piva) d.piva=d.piva.replace(/\s/g,'').replace(/^IT(?=\d{11}$)/i,''); if(d.iban) d.iban=d.iban.replace(/\s/g,'').toUpperCase(); d.aggiornato_il=new Date().toISOString();
    if(await _faFai(async()=>{ Object.assign(FA.schede.find(s=>s.id===e.target.dataset.id),await _faPatch('fornitori_schede',e.target.dataset.id,d)); },'Dati salvati')) _faDopo(); });
}
