#!/usr/bin/env node
/* Prova dell'import fatture fornitori da Genya: esegue il codice vero di index.html su dati
   INVENTATI, senza rete. Controlla che nessuna fattura nuova venga scambiata per un doppione e
   che quelle già presenti non vengano raddoppiate.
   Uso:   node strumenti/prova-import-fornitori.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.resolve(__dirname, '..', 'index.html'), 'utf8');
const da = src.indexOf('// ── ANTI-DOPPIONE ROBUSTO'), a = src.indexOf('// IMPORT DA GENYA (Storage Supabase)');
const wd = src.indexOf('function _wdHeader('), wdFine = src.indexOf('async function fattImportaWebDesk');
if ([da, a, wd, wdFine].some(x => x < 0)) { console.error('❌ codice dell\'import non trovato in index.html'); process.exit(1); }

const TESTATA = ['Anno', 'Numero', 'Suffisso', 'Data', 'Numero Rif. fornitore', 'Fornitore', 'Totale (val)', 'Stato', 'Pagamento'];
const riga = (anno, n, data, rif, forn, tot, stato = 'Scaduta') => [anno, n, '', data, rif, forn, tot, stato, 'Bonifico'];

// Esegue l'import con la data di oggi indicata; restituisce i documenti inviati al database e i messaggi
async function importa(righe, esistenti, oggi, anno) {
  const inviati = [], messaggi = [], letture = [];
  class Data extends Date { constructor(...x) { x.length ? super(...x) : super(oggi); } static now() { return +new Date(oggi); } }
  const ctx = { console, Date: Data, SUPABASE_URL: 'http://prova', SUPABASE_KEY: 'x', DB: { cantieri: [] },
    toast: m => messaggi.push(m), confirm: m => { messaggi.push(m); return true; }, fmtE: n => String(n), _oggi: () => oggi, rPosizioneFornitori() {},
    fetch: async (url, o = {}) => {
      if (o.method === 'POST') { inviati.push(...JSON.parse(o.body)); return { ok: true, json: async () => [] }; }
      const [x, y] = ((o.headers || {}).Range || '0-999').split('-').map(Number); letture.push(x);
      return { ok: true, json: async () => esistenti.slice(x, Math.min(y + 1, x + 1000)) };   // tetto di 1000 come il database
    } };
  vm.createContext(ctx);
  vm.runInContext(src.slice(wd, wdFine) + '\n' + src.slice(da, a).replace(/\/\/ =+\s*$/, ''), ctx);
  await ctx._wdProcessForn([TESTATA, ...righe], 'prova', { anno });
  return { inviati, messaggi, letture, ctx };
}
const ES = (numero, rif, fornitore, importo, data) => ({ numero, rif_fornitore: rif, fornitore, importo, data_fattura: data });

(async () => {
  let errori = 0;
  const ok = (nome, v, extra) => { console.log((v ? '✓ ' : '❌ ') + nome + (v ? '' : ' → ' + JSON.stringify(extra))); if (!v) errori++; };
  const gia = [ES('2026/10', 'FPR 11/26', 'ALFA SRL', 100, '2026-10-26'), ES('2026/11', '2/100', 'BETA S.R.L.', 50, '2026-09-06'),
    ES('2026/12', 'B_1 / 2026', 'Gamma Srl', 12.18, '2026-11-02'), ES('77', '77', 'DELTA SAS', 70, '2026-08-07'), ES('2026/30', '30', 'ETA SRL', 80, '2026-03-01')];

  let r = await importa([riga(2026, 20, '2026-12-29', 'FPR 12/26', 'ALFA SRL', 900), riga(2026, 21, '2026-12-31', '2/200', 'BETA SRL', 60),
    riga(2026, 22, '2026-12-02', 'B_2 / 2026', 'Gamma Srl', 12.18)], gia, '2026-12-31T10:00:00', 2026);
  ok('numeri che finiscono uguale (/26, 2/…, / 2026) entrano tutti', r.inviati.length === 3, r.inviati.map(x => x.numero));

  r = await importa([riga(2026, 10, '2026-10-26', 'FPR 11/26', 'ALFA S.r.l.', 100), riga(2026, 442, '2026-08-07', '77', 'DELTA SAS', 70)], gia, '2026-12-31T10:00:00', 2026);
  ok('già presenti (stesso protocollo, o inserita a mano con lo stesso numero) non si raddoppiano', r.inviati.length === 0, r.inviati);

  r = await importa([riga(2027, 10, '2027-01-02', '1/27', 'ALFA SRL', 5), riga(2026, 705, '2026-12-31', '99', 'ZETA SRL', 6100), riga(2025, 3, '2025-05-01', '3', 'ZETA SRL', 7)], gia, '2027-01-02T10:00:00', 2027);
  ok('a gennaio entrano anche le fatture dell\'anno prima, non quelle più vecchie', r.inviati.map(x => x.numero).sort().join() === '2026/705,2027/10', r.inviati.map(x => x.numero));
  r = await importa([riga(2026, 705, '2026-12-31', '99', 'ZETA SRL', 6100)], gia, '2027-04-02T10:00:00', 2027);
  ok('da marzo vale solo l\'anno scelto', r.inviati.length === 0, r.inviati);

  r = await importa([riga(2026, 50, '2026-02-01', '1', 'ZETA SRL', 10), riga(2027, 2, '2027-01-02', '1', 'ZETA SRL', 20)], gia, '2027-01-02T10:00:00', 2027);
  ok('stesso numero in due anni diversi: due fatture', r.inviati.length === 2, r.inviati.map(x => x.numero));

  const tante = Array.from({ length: 1500 }, (_, i) => ES('2026/' + (i + 1), 'F' + (i + 1), 'FORN SRL', i + 1, '2026-05-01'));
  r = await importa([riga(2026, 1400, '2026-05-01', 'F1400', 'FORN SRL', 1400)], tante, '2026-12-31T10:00:00', 2026);
  ok('oltre 1000 fatture il controllo le vede tutte', r.inviati.length === 0 && r.letture.length === 2, r.letture);

  r = await importa([riga(2026, 1, '2026-05-01', 'F1', 'FORN SRL', 1)], [], '2026-12-31T10:00:00', 2026);
  ok('se non legge le fatture presenti si ferma', r.inviati.length === 0 && /annullato/.test(r.messaggi.join()), r.messaggi);

  const P = r.ctx._dupFornPresente, I = r.ctx._dupFornIndice(gia);
  ok('XML di una vecchia fattura senza numero del fornitore: riconosciuta da data e importo', P({ fornitore: 'ETA SRL', numero: 'X9', rif_fornitore: 'X9', importo: 80, data_fattura: '2026-03-01' }, I));
  ok('XML con il numero uguale al protocollo di un\'altra fattura: entra', !P({ fornitore: 'ETA SRL', numero: '30', rif_fornitore: '30', importo: 99, data_fattura: '2026-06-01' }, I));

  if (errori) { console.error(`❌ ${errori} prove fallite`); process.exit(1); }
  console.log('✅ OK');
})();
