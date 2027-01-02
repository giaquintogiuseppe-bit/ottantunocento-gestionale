#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════
   PROVA AREA FORNITORI — dati inventati, database finto, rete bloccata.
   Controlla: lettura oltre 1000 righe, calcolo del debito, estratto conto,
   assegni a rate, credito da nota, blocco degli importi sbagliati, nomi con
   codice HTML, funzionamento senza le tabelle nuove.
   Uso:   node strumenti/prova-fornitori.js      (esce con 1 se qualcosa non torna)
   ═══════════════════════════════════════════════════════════════════════ */
const http=require('http'), fs=require('fs'), path=require('path'), A=require('assert');
const { chromium } = require('playwright');
const RADICE=path.resolve(__dirname,'..');
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const MALE='<img src=x onerror="window.BUCO=1">"\'';
const fa=Array.from({length:1205},(_,i)=>({id:uid(i+1),numero:'F'+(i+1),rif_fornitore:null,fornitore:'Prova Uno srl',fornitore_id:uid(9001),tipo:'fattura',data_fattura:'2026-03-01',importo:10,residuo:0,stato_verificato:'pagata_confermata'}));
Object.assign(fa[1200],{importo:1000,residuo:1000,stato_verificato:'aperta',data_fattura:'2026-01-10'});
Object.assign(fa[1201],{importo:600,residuo:500,stato_verificato:'parziale',data_fattura:'2026-02-10'});
Object.assign(fa[1202],{importo:-200,residuo:-200,stato_verificato:'aperta',tipo:'nota_credito'});
Object.assign(fa[1203],{importo:300,residuo:300,stato_verificato:'aperta',fornitore:MALE,fornitore_id:uid(9002),rif_fornitore:MALE,note:MALE,cantiere_nome:MALE});
Object.assign(fa[1204],{importo:999,residuo:999,stato_verificato:'doppione'});
const T={ fatture_acquisto:fa, fornitori_schede:[{id:uid(9001),nome:'Prova Uno srl',alias:[]},{id:uid(9002),nome:MALE,alias:[MALE]}],
  fornitori_pagamenti:[{id:uid(8001),fornitore_id:uid(9001),fornitore:'Prova Uno srl',data:'2026-04-01',importo:150,metodo:'bonifico',origine:'manuale'}],
  fornitori_pagamenti_fatture:[{pagamento_id:uid(8001),fattura_id:uid(1202),importo:100}] };
const srv=http.createServer((q,r)=>{ const f=path.join(RADICE,decodeURIComponent(q.url.split('?')[0]).replace(/\/$/,'/index.html')); if(!f.startsWith(RADICE)||!fs.existsSync(f)){ r.writeHead(404); return r.end(); } r.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8'}[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
(async()=>{
  await new Promise(r=>srv.listen(0,'127.0.0.1',r)); const base=`http://127.0.0.1:${srv.address().port}/`, b=await chromium.launch();
  const apri=async senza=>{ const c=await b.newContext({viewport:{width:1280,height:800}}), p=await c.newPage(), err=[], rpc=[];
    p.setDefaultTimeout(8000); p.on('pageerror',e=>err.push(e.message));
    await c.route(u=>!u.href.startsWith(base),r=>{ const q=r.request(), m=new URL(q.url()).pathname.match(/\/rest\/v1\/(rpc\/)?(\w+)/); if(!m) return r.abort();
      const ok=x=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(x)});
      if(senza&&/^forn/.test(m[2])) return r.fulfill({status:404,contentType:'application/json',body:'{"message":"non esiste"}'});
      if(m[1]){ rpc.push([m[2],JSON.parse(q.postData()||'{}')]); return ok(m[2]==='fornitori_allinea'?{genya:3,presenti:3,mancano:[],importo_diverso:[],nuove_fatture:0,nuove_note:0}:[]); }
      const t=T[m[2]]||[], g=(q.headers().range||'0-999').split('-').map(Number); return ok(t.slice(g[0],Math.min(g[1]+1,g[0]+1000))); });
    await p.goto(base+'index.html'); await p.waitForTimeout(1200); await p.evaluate(()=>menuApri('fornitori')); await p.waitForFunction(()=>FA.pronto&&!FA.carica); return {c,p,err,rpc}; };

  const {c,p,err,rpc}=await apri(false);
  const r=await p.evaluate(()=>({righe:_faRows.length,debito:FO2.tot.debito,classico:_pfCompute().tot.debito,estratti:Object.values(FO2.dati).map(d=>{ const e=faEstratto(d); return [d.saldo,e[e.length-1].saldo]; })}));
  A.equal(r.righe,1205,'lette tutte le righe oltre le prime 1000');
  A.equal(r.debito,1550,'debito = 1000+500+300 meno nota 200 meno acconto 50'); A.ok(Math.abs(r.classico-1550)<0.01,'le pagine classiche dicono lo stesso');
  r.estratti.forEach(([s,e])=>A.ok(Math.abs(s-e)<0.01,'estratto conto = saldo'));
  // tre assegni a fine mese che coprono due fatture
  await p.evaluate(()=>{ faPaga({k:FA.schede[0].id,metodo:'assegno',importo:1200}); Object.assign(FA.F,{rif:'0009',dataAss:'2026-01-31',quanti:3}); faModulo(); document.getElementById('fa-m-ok').click(); });
  await p.waitForFunction(()=>!document.getElementById('fa-pan')); const inv=rpc.find(x=>x[0]==='forn_registra_pagamenti')[1].p;
  A.deepEqual(inv.map(x=>[x.riferimento,x.data_addebito,x.importo]),[['0009','2026-01-31',400],['0010','2026-02-28',400],['0011','2026-03-31',400]]);
  A.equal(inv.flatMap(x=>x.fatture).reduce((s,f)=>s+f.importo,0),1200); A.equal(new Set(inv.map(x=>x.richiesta)).size,3,'ogni assegno ha il suo codice contro i doppi invii');
  // importi sbagliati bloccati, formati italiani
  const m=await p.evaluate(()=>{ faPaga({k:FA.schede[0].id,fatture:[_faFat(FA.legami[0].fattura_id)]}); FA.F.righe[FA.legami[0].fattura_id]=501; FA.F.importo=501; const x=_faBlocco(); faChiudi(); return [x,_faImp('1.234,56'),_faImp('1.234'),_faImp('12.5'),_faImp('abc')]; });
  A.match(m[0],/restano solo/); A.deepEqual(m.slice(1,4),[1234.56,1234,12.5]); A.ok(Number.isNaN(m[4]));
  // tutte le viste e i pannelli, con un fornitore dal nome ostile
  await p.evaluate(()=>{ const f=_faRows[1203]; FA.scelto=f._k; for(const v of ['fare','fatture','fornitori','pagamenti','report']) FA_AZ.vista({v}); Object.keys(FA_REPORT).forEach(k=>{ FA.rep=k; FA.rPer='tutto'; faCorpo(); }); for(const t of ['conto','fatture','pagamenti','dati']){ FA.vista='fornitori'; FA.tab=t; faRender(); } faFattura(f.id); faPagamento(FA.pag[0].id); faPaga({k:f._k,fatture:[f]}); faData([f.id]); faCommessa([f.id]); faUnisci(f.fornitore_id); faConfronta(f.id); });
  await p.waitForTimeout(300); A.equal(await p.evaluate(()=>window.BUCO),undefined,'nessun codice eseguito dai nomi'); A.deepEqual(err,[]); await c.close();
  // prima della migrazione: si consulta, non si rompe
  const s=await apri(true); A.equal(await s.p.evaluate(()=>FA.senzaDb&&FO2.tot.debito),1600); A.ok(await s.p.isDisabled('.fa-testa [data-a=paga]')); A.deepEqual(s.err,[]);
  await b.close(); srv.close(); console.log('✅ OK — area Fornitori: calcoli, assegni, blocchi, sicurezza e modalità senza database.');
})().catch(e=>{ console.error('❌ '+(e.message||e)); process.exit(1); });
