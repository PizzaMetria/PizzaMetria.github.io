// motore-biga-mista.mjs — PizzaMetria, motore SPERIMENTALE per biga a maturazione mista (ambiente/frigo)
// Nessuna dipendenza. Funziona in Node >= 18 e nel browser (ES module).
// Cosa NON è: non è validazione biologica, non misura la maturità, non certifica sicurezza alimentare.
// Cosa fa: stima l'idratazione H della sola biga (H = 100*acqua/farina della sola biga), lievito fresco 1% sulla
// farina della sola biga, per programmi a una o più fasi in qualunque ordine, e dichiara supporto, ipotesi e limiti.

export const VERSION = 'bm-0.2.0-2026-11-29';

// ---------- costanti di progetto (vincolo del proprietario, NON una nuova misura) ----------
export const ANCHOR_H = 55;
export const ANCHOR_PHASES = [{ kind: 'fridge', temperatureC: 4, durationHours: 24 }];
export const DOMAIN_H = [40, 60]; // dominio storico del software, non una legge fisica

// ---------- utilità numeriche ----------
const isNum = (x) => typeof x === 'number' && Number.isFinite(x);
export function mean(xs, ws) {
  let s = 0, w = 0;
  xs.forEach((x, i) => { const wi = ws ? ws[i] : 1; s += wi * x; w += wi; });
  return s / w;
}
export function weightedMedian(xs, ws) {
  const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  const tot = ws.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (const i of idx) { acc += ws[i]; if (acc >= tot / 2) return xs[i]; }
  return xs[idx[idx.length - 1]];
}
export function quantile(xs, q) {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p);
  return s[lo] + (s[hi] - s[lo]) * (p - lo);
}

// ---------- validazione ----------
export function validatePhases(phases) {
  const errors = [];
  if (!Array.isArray(phases) || phases.length === 0) return ['phases: almeno una fase'];
  phases.forEach((p, i) => {
    if (!p || (p.kind !== 'ambient' && p.kind !== 'fridge')) errors.push(`fase ${i}: kind deve essere 'ambient' o 'fridge'`);
    if (!isNum(p?.temperatureC)) errors.push(`fase ${i}: temperatura non finita`);
    else if (p.temperatureC < -5 || p.temperatureC > 45) errors.push(`fase ${i}: temperatura ${p.temperatureC} °C fuori dall'intervallo ammesso (-5..45)`);
    if (!isNum(p?.durationHours)) errors.push(`fase ${i}: durata non finita`);
    else if (p.durationHours < 0) errors.push(`fase ${i}: durata negativa`);
  });
  if (!errors.length && phases.reduce((s, p) => s + p.durationHours, 0) <= 0) errors.push('durata totale nulla');
  return errors;
}

// ---------- esposizione termica con inerzia opzionale ----------
// f(T) = Q^((T-4)/10): attività relativa a 4 °C. Q è un parametro (NON una misura sulla biga).
export const fT = (T, Q) => Math.pow(Q, (T - 4) / 10);
// J = integrale di f(Tcore) dt. Con tau=0 il cuore segue subito l'aria (somma indipendente dall'ordine).
// Con tau>0: dTcore/dt = (Text - Tcore)/tau, T0 continuo tra le fasi (scenario, NON misura).
export function exposure(phases, { Q = 2, tau = 0, T0 = 20, dt = 0.05 } = {}) {
  let J = 0, Tc = T0;
  for (const ph of phases) {
    const Te = ph.temperatureC, H = ph.durationHours;
    if (H === 0) continue;
    if (!(tau > 0)) { J += H * fT(Te, Q); Tc = Te; continue; }
    const n = Math.max(1, Math.ceil(H / dt)), h = H / n, k = Math.exp(-h / tau);
    for (let i = 0; i < n; i++) {
      const Tn = Te + (Tc - Te) * k;
      J += h * (fT(Tc, Q) + fT(Tn, Q)) / 2;
      Tc = Tn;
    }
  }
  return J;
}
export const lnRatio = (phases, opts) => Math.log(exposure(phases, opts) / exposure(ANCHOR_PHASES, opts));

// ---------- pesi ----------
// mode 'family': ogni famiglia pesa 1 in totale (evita che ripubblicazioni dominino); 'record': tutti 1.
export function trainWeights(train, mode = 'family') {
  if (mode === 'record') return train.map(() => 1);
  const n = {};
  train.forEach((r) => { n[r.family] = (n[r.family] || 0) + 1; });
  return train.map((r) => 1 / n[r.family]);
}

// ---------- modello M1: esposizione log-lineare H = A - b*ln(J/Ja) ----------
export const Q_GRID = Array.from({ length: 41 }, (_, i) => 1 + i * 0.05); // 1.00 .. 3.00
export function fitM1(train, { anchored = true, weights = 'family', tau = 0, T0 = 20, Qfixed = null } = {}) {
  const w = trainWeights(train, weights);
  let best = null;
  for (const Q of Qfixed ? [Qfixed] : Q_GRID) {
    const x = train.map((r) => lnRatio(r.program, { Q, tau, T0 }));
    const y = train.map((r) => r.H);
    let A, b;
    if (anchored) {
      A = ANCHOR_H;
      let sxy = 0, sxx = 0;
      x.forEach((xi, i) => { sxy += w[i] * xi * (A - y[i]); sxx += w[i] * xi * xi; });
      b = sxx > 0 ? Math.max(0, sxy / sxx) : 0;
    } else {
      const xb = mean(x, w), yb = mean(y, w);
      let sxy = 0, sxx = 0;
      x.forEach((xi, i) => { sxy += w[i] * (xi - xb) * (y[i] - yb); sxx += w[i] * (xi - xb) ** 2; });
      b = sxx > 0 ? Math.max(0, -sxy / sxx) : 0;
      A = yb + b * xb;
    }
    let sse = 0;
    x.forEach((xi, i) => { sse += w[i] * (y[i] - (A - b * xi)) ** 2; });
    if (!best || sse < best.sse - 1e-12) best = { Q, A, b, sse, anchored, tau, T0 };
  }
  return best;
}
export const predictM1 = (m, phases) => m.A - m.b * lnRatio(phases, { Q: m.Q, tau: m.tau, T0: m.T0 });
// inversa: esposizione relativa (J/Ja) compatibile con un H
export const jRatioFromH = (m, H) => (m.b > 0 ? Math.exp((m.A - H) / m.b) : NaN);
export const hFromJRatio = (m, r) => m.A - m.b * Math.log(r);

// ---------- modello M2: regressione a kernel su protocolli simili ----------
const orderCode = (ph) => (ph.length === 1 ? 0 : ph[0].kind === 'ambient' ? 1 : -1);
export function kernelFeatures(phases) {
  const tot = phases.reduce((s, p) => s + p.durationHours, 0);
  const fr = phases.filter((p) => p.kind === 'fridge').reduce((s, p) => s + p.durationHours, 0) / tot;
  return { x1: lnRatio(phases, { Q: 1.5 }), fr, o: orderCode(phases) };
}
const kDist2 = (a, b) => ((a.x1 - b.x1) / 0.5) ** 2 + ((a.fr - b.fr) / 0.5) ** 2 + (a.o - b.o) ** 2;
export const BW_GRID = [0.4, 0.7, 1, 1.5, 2.5, 1e9];
function kernelPredictWith(recs, w, bw, phases) {
  const f = kernelFeatures(phases);
  let s = 0, z = 0;
  recs.forEach((r, i) => { const k = w[i] * Math.exp(-kDist2(f, r.feat) / (2 * bw * bw)); s += k * r.H; z += k; });
  return z > 0 ? s / z : NaN;
}
export function trainM2(train, { anchor = false, weights = 'family' } = {}) {
  const base = train.map((r) => ({ ...r, feat: kernelFeatures(r.program) }));
  if (anchor) base.push({ id: 'ANCHOR', family: 'ANCHOR', H: ANCHOR_H, program: ANCHOR_PHASES, feat: kernelFeatures(ANCHOR_PHASES) });
  const fams = [...new Set(base.map((r) => r.family))];
  let bestBw = 1e9, bestErr = Infinity;
  if (fams.length > 2) {
    for (const bw of BW_GRID) {
      let e = 0, n = 0;
      for (const f of fams) {
        if (f === 'ANCHOR') continue;
        const tr = base.filter((r) => r.family !== f), te = base.filter((r) => r.family === f);
        const w = trainWeights(tr, weights);
        for (const r of te) { e += Math.abs(r.H - kernelPredictWith(tr, w, bw, r.program)); n++; }
      }
      if (e / n < bestErr - 1e-9) { bestErr = e / n; bestBw = bw; }
    }
  }
  const w = trainWeights(base, weights);
  return { bw: bestBw, recs: base, w, anchor };
}
export const predictM2 = (m, phases) => kernelPredictWith(m.recs, m.w, m.bw, phases);

// ---------- baseline ----------
export function programType(phases) { return phases.length === 1 ? phases[0].kind : 'mixed'; }
export function trainBaselines(train, { weights = 'family' } = {}) {
  const w = trainWeights(train, weights), H = train.map((r) => r.H);
  const mu = mean(H, w), med = weightedMedian(H, w);
  const fam = {}; train.forEach((r) => { (fam[r.family] ||= 0); fam[r.family] += 1; });
  const famH = Object.keys(fam).map((f) => mean(train.filter((r) => r.family === f).map((r) => r.H)));
  const byType = {};
  for (const t of ['ambient', 'fridge', 'mixed']) {
    const idx = train.map((r, i) => (programType(r.program) === t ? i : -1)).filter((i) => i >= 0);
    byType[t] = idx.length ? mean(idx.map((i) => H[i]), idx.map((i) => w[i])) : mu;
  }
  return {
    mean: () => mu,
    median: () => med,
    anchoredMean: () => (mean(famH) * famH.length + ANCHOR_H) / (famH.length + 1), // ancora = una famiglia in più
    typeMean: (ph) => byType[programType(ph)],
  };
}

// ---------- motore storico sperimentale (ricostruito dal prompt): Dmixed + inversione per bisezione ----------
// Parametri del vecchio software (ricostruiti dal comportamento di un'app: NON validazione biologica).
const LC = { lineare: 7.74, noto: -83.5, num: 270534, esp: 5 / 6, corrBase: 0.1382, corrEsp: 4 / 3 };
const rT = (T) => Math.round(T * 10) / 10;
const den = (H) => LC.lineare * H + LC.noto;
export function legacyD(H, T) {
  const t = rT(T);
  return Math.pow(LC.num / den(H), LC.esp) / t + (t < 16 ? LC.corrBase * Math.pow(16 - t, LC.corrEsp) : 0);
}
export function legacyDmixed(H, T) {
  if (T >= 12) return legacyD(H, T);
  const cold = 24 * Math.pow(den(55) / den(H), 5 / 6);
  return cold * Math.pow(legacyD(H, 12) / cold, (T - 4) / 8);
}
export const legacyProgress = (H, phases) => phases.reduce((s, p) => s + p.durationHours / legacyDmixed(H, p.temperatureC), 0);
// progress è crescente in H: radice di progress(H)=1. Cerca in [lo,hi] (default esteso 25..80).
export function legacyH(phases, lo = 25, hi = 80) {
  if (phases.some((p) => p.temperatureC <= 0)) return NaN;
  const f = (H) => legacyProgress(H, phases) - 1;
  if (f(lo) > 0 || f(hi) < 0) return NaN; // nessuna radice: nessuna saturazione silenziosa
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

// ---------- conversione record -> programma (mediane degli intervalli) ----------
export function programFromRecord(r, pick = 'mid') {
  const ph = [];
  for (const p of r.phases) {
    if (p.h[0] == null || p.T[0] == null) return null;
    const f = (a) => (pick === 'lo' ? a[0] : pick === 'hi' ? a[1] : (a[0] + a[1]) / 2);
    ph.push({ kind: p.kind, temperatureC: f(p.T), durationHours: f(p.h) });
  }
  return ph;
}

// =====================================================================================
// CALIBRAZIONE (ricalcolata dal dataset incorporato: nessun parametro nascosto)
// =====================================================================================
const _memo = new Map();
export function calibrate(records = DATASET, { tau = 0, T0 = 20 } = {}) {
  const key = records === DATASET ? `${tau}|${T0}` : null;
  if (key && _memo.has(key)) return _memo.get(key);
  const rows = records.filter((r) => r.eligibleMain && !['output-di-calcolatore', 'schema-didattico'].includes(r.outcome)).map((r) => ({ id: r.id, family: r.family, H: r.H, program: programFromRecord(r), rec: r }));
  const ma = fitM1(rows, { anchored: true, tau, T0 }), mf = fitM1(rows, { anchored: false, tau, T0 });
  const fams = [...new Set(rows.map((r) => r.family))];
  const q80 = (anch) => {
    const res = [];
    for (const f of fams) {
      const m = fitM1(rows.filter((r) => r.family !== f), { anchored: anch, tau, T0 });
      rows.filter((r) => r.family === f).forEach((r) => res.push(Math.abs(predictM1(m, r.program) - r.H)));
    }
    return quantile(res, 0.8);
  };
  const base = trainBaselines(rows);
  const amb = [], fri = [], mixedAmb = [];
  rows.forEach((r) => r.program.forEach((p) => { (p.kind === 'ambient' ? amb : fri).push(p.temperatureC); if (p.kind === 'ambient' && r.program.length > 1) mixedAmb.push(p.temperatureC); }));
  const x1 = rows.map((r) => kernelFeatures(r.program).x1), tot = rows.map((r) => r.program.reduce((s, p) => s + p.durationHours, 0));
  const cal = {
    rows, ma, mf, qa: q80(true), qf: q80(false), median: base.median(), mean: base.mean(),
    env: { x1: [Math.min(...x1), Math.max(...x1)], total: [Math.min(...tot), Math.max(...tot)], ambientT: [Math.min(...amb), Math.max(...amb)], fridgeT: [Math.min(...fri), Math.max(...fri)], mixedAmbientT: [Math.min(...mixedAmb), Math.max(...mixedAmb)], H: [Math.min(...rows.map((r) => r.H)), Math.max(...rows.map((r) => r.H))] },
  };
  if (key) _memo.set(key, cal);
  return cal;
}

// =====================================================================================
// SUPPORTO E STIMA
// =====================================================================================
const SUPPORT_MARGIN_LN = 0.25, T_MARGIN = 2, FAR_D2 = 1; // soglie euristiche DICHIARATE, non ricavate da dati
function sameProtocol(phases, rec) {
  if (rec.phases.length !== phases.length) return false;
  return rec.phases.every((rp, i) => {
    const p = phases[i];
    if (rp.kind !== p.kind || rp.T[0] == null) return false;
    const tolH = Math.max(1.5, 0.1 * rp.h[1]);
    return p.durationHours >= rp.h[0] - tolH && p.durationHours <= rp.h[1] + tolH && p.temperatureC >= rp.T[0] - 1.5 && p.temperatureC <= rp.T[1] + 1.5;
  });
}
export function classify(phases, cal) {
  const reasons = [];
  const e = cal.env, f = kernelFeatures(phases), tot = phases.reduce((s, p) => s + p.durationHours, 0);
  if (f.x1 < e.x1[0] - SUPPORT_MARGIN_LN || f.x1 > e.x1[1] + SUPPORT_MARGIN_LN) reasons.push(`esposizione relativa fuori dai protocolli pubblicati (ln=${f.x1.toFixed(2)}, supporto ${e.x1[0].toFixed(2)}..${e.x1[1].toFixed(2)} ±${SUPPORT_MARGIN_LN})`);
  if (tot < e.total[0] * 0.75 || tot > e.total[1] * 1.25) reasons.push(`durata totale ${tot.toFixed(1)} h fuori da ${(e.total[0] * 0.75).toFixed(0)}..${(e.total[1] * 1.25).toFixed(0)} h`);
  for (const p of phases) {
    const [lo, hi] = p.kind === 'ambient' ? e.ambientT : e.fridgeT;
    if (p.durationHours > 0 && (p.temperatureC < lo - T_MARGIN || p.temperatureC > hi + T_MARGIN)) reasons.push(`T ${p.kind === 'ambient' ? 'ambiente' : 'frigo'} ${p.temperatureC} °C fuori da ${lo - T_MARGIN}..${hi + T_MARGIN} °C osservati`);
  }
  const Ha = predictM1(cal.ma, phases);
  if (!(Ha >= DOMAIN_H[0] && Ha <= DOMAIN_H[1])) reasons.push(`stima ${Ha.toFixed(1)} fuori dal dominio H${DOMAIN_H[0]}-${DOMAIN_H[1]} del software (nessuna saturazione)`);
  return { inside: reasons.length === 0, reasons, Ha };
}
export function nearestRecords(phases, cal, k = 3) {
  const f = kernelFeatures(phases), best = {};
  for (const r of cal.rows) { const d2 = kDist2(f, kernelFeatures(r.program)); if (!best[r.family] || d2 < best[r.family].d2) best[r.family] = { r, d2 }; }
  return Object.values(best).sort((a, b) => a.d2 - b.d2).slice(0, k);
}
// Canonical input shared by prediction, matching, diagnostics and anchor detection.
export function canonicalizePhases(phases) {
  const out = [];
  for (const p of phases) {
    if (p.durationHours === 0) continue;
    const last = out.at(-1);
    if (last && last.kind === p.kind && last.temperatureC === p.temperatureC) {
      last.durationHours += p.durationHours;
    } else out.push({ kind: p.kind, temperatureC: p.temperatureC, durationHours: p.durationHours });
  }
  return out;
}
const dropZero = canonicalizePhases;

export function estimate(req, opts = {}) {
  const base = { suggestedHydrationPct: null, hydrationRangePct: null, rangeMeaning: '', support: [], assumptions: [], warnings: [], modelVersion: VERSION };
  const errors = [];
  if (!req || typeof req !== 'object') return { ...base, status: 'invalid', rangeMeaning: 'richiesta assente', warnings: ['richiesta assente'] };
  if (req.freshYeastPct !== undefined && req.freshYeastPct !== 1) errors.push('il motore principale accetta solo lievito fresco 1% sulla farina della sola biga (nessuna conversione di dose/forma)');
  errors.push(...validatePhases(req.phases));
  if (req.assumptions?.coreTauHours !== undefined && (!isNum(req.assumptions.coreTauHours) || req.assumptions.coreTauHours < 0)) errors.push('coreTauHours deve essere un numero finito non negativo');
  if (req.initialCoreTemperatureC !== undefined && !isNum(req.initialCoreTemperatureC)) errors.push('initialCoreTemperatureC deve essere un numero finito');
  if (Array.isArray(req.phases) && req.phases.every(p => isNum(p?.durationHours)) && !isNum(req.phases.reduce((sum, p) => sum + p.durationHours, 0))) errors.push('durata totale non finita');
  if (errors.length) return { ...base, status: 'invalid', rangeMeaning: 'input non valido: nessuna stima', warnings: errors };
  const phases = dropZero(req.phases.map((p) => ({ kind: p.kind, temperatureC: p.temperatureC, durationHours: p.durationHours })));
  const tau = req.assumptions?.coreTauHours > 0 ? req.assumptions.coreTauHours : 0;
  const T0 = isNum(req.initialCoreTemperatureC) ? req.initialCoreTemperatureC : 20;
  const cal = calibrate(opts.records || DATASET, { tau, T0 });
  const out = { ...base };
  out.assumptions.push(`Modello M1 (esposizione termica log-lineare): Q10=${cal.ma.Q.toFixed(2)} (ottimo sul bordo del prior 1..3: NON identificato), pendenza b=${cal.ma.b.toFixed(2)} punti H per unità di ln(esposizione), ancora 24 h a 4 °C → H55 come VINCOLO DI PROGETTO.`);
  out.assumptions.push('H = acqua/farina della sola biga ×100; lievito fresco 1% sulla farina della sola biga; non è la quota di farina prefermentata né l\'idratazione finale.');
  if (tau > 0) out.assumptions.push(`SCENARIO inerzia termica: tau=${tau} h, T0 cuore=${T0} °C (non misurati). L'ordine delle fasi influisce solo tramite questo scenario, non validato.`);
  else out.assumptions.push('Senza scenario di inerzia il risultato NON dipende dall\'ordine delle fasi (somma delle esposizioni).');
  if (req.massGrams != null || req.container || req.flour) out.warnings.push('farina (W, proteine, marca), massa e contenitore non influenzano il risultato: nessun dato per quantificarli.');
  const ha = predictM1(cal.ma, phases), hf = predictM1(cal.mf, phases);
  const diag = { M1aAnchored: +ha.toFixed(2), M1fDataOnly: +hf.toFixed(2), medianBaseline: +cal.median.toFixed(2), exposureRatio: +Math.exp(lnRatio(phases, { Q: cal.ma.Q, tau, T0 })).toFixed(4), q80LOFO: { anchored: +cal.qa.toFixed(2), dataOnly: +cal.qf.toFixed(2) } };
  out.diagnostics = diag;
  const sup = nearestRecords(phases, cal);
  out.support = sup.map(({ r, d2 }) => ({ sourceId: r.id, url: r.rec.url, role: `protocollo pubblicato vicino (H${r.H}, ${r.rec.order}, distanza² ${d2.toFixed(2)}); non è una validazione` }));
  // Reference and published recipes are evidence, never alternate numeric predictors.
  // One anchored model and one interval policy apply on BOTH sides of 24 h.
  const isAnchor = phases.length === 1 && phases[0].kind === 'fridge'
    && Math.abs(phases[0].temperatureC - 4) < 1e-9
    && Math.abs(phases[0].durationHours - 24) < 1e-9;
  out.diagnostics.projectReference = isAnchor ? { hydrationPct: ANCHOR_H, role: 'vincolo di progetto, non intervallo di precisione' } : null;
  if (isAnchor) {
    out.support.unshift({ sourceId: 'ANCORA', url: '', role: 'vincolo di progetto, non osservazione indipendente' });
    out.warnings.push('Protocolli freddi pubblicati H45/H50 restano come confronto; il valore proposto segue sempre il modello ancorato al 55%.');
  }
  const matches = cal.rows.filter((r) => sameProtocol(phases, r.rec));
  out.diagnostics.publishedProtocols = matches.map(r => ({ sourceId: r.id, family: r.family, hydrationPct: r.H, url: r.rec.url }));
  if (matches.length) {
    out.warnings.push(`Ricette confrontabili entro le tolleranze: ${matches.map(r => `${r.id}: H${r.H}`).join(', ')}. Sono riferimenti pubblicati, non sostituiscono la stima del modello.`);
  }
  const c = classify(phases, cal);
  const mixed = phases.length > 1;
  if (mixed) {
    const [a0, a1] = cal.env.mixedAmbientT;
    const amb = phases.filter((p) => p.kind === 'ambient').map((p) => p.temperatureC);
    if (amb.some((t) => t < a0 - 2 || t > a1 + 2)) out.warnings.push(`Nessun misto completo a lievito 1% con ambiente a ${amb.join('/')} °C: i misti documentati hanno ambiente ${a0}..${a1} °C (copertura limitata; consultare il dataset). Estrapolazione.`);
    if (sup[0] && sup[0].d2 > FAR_D2) out.warnings.push(`Il riferimento pubblicato più vicino è a distanza² ${sup[0].d2.toFixed(2)} (> ${FAR_D2}, soglia euristica).`);
  }
  if (!c.inside) {
    out.status = 'outside-support'; out.rawEstimate = +ha.toFixed(2);
    out.rangeMeaning = 'Astensione: ' + c.reasons.join('; ') + '. Nessun numero proposto; la stima grezza è in rawEstimate solo per ispezione.';
    out.alternatives = suggestAlternatives(phases, cal, tau, T0);
    return out;
  }
  const lo = Math.min(ha - cal.qa, hf - cal.qf), hi = Math.max(ha + cal.qa, hf + cal.qf);
  out.status = isAnchor ? 'documented-protocol' : 'experimental-estimate';
  out.suggestedHydrationPct = Math.round(ha);
  out.hydrationRangePct = [Math.round(lo), Math.round(hi)];
  if (lo < DOMAIN_H[0] || hi > DOMAIN_H[1]) out.warnings.push('La fascia operativa grezza si estende oltre H40–60: la parte esterna non è coperta dal dominio del motore.');
  out.rangeMeaning = `Dispersione rispetto alle ricette, NON precisione biologica né probabilistica: unione di (stima ancorata ±${cal.qa.toFixed(1)}) e (stima solo-dati ±${cal.qf.toFixed(1)}), dove ±q è il 80° percentile dell'errore assoluto leave-one-family-out su ${cal.rows.length} record/${new Set(cal.rows.map((r) => r.family)).size} famiglie. Numero operativo arrotondato a 1 punto H.`;
  out.warnings.push(`Stima solo-dati ${hf.toFixed(1)} e mediana dei protocolli pubblicati ${cal.median.toFixed(1)}: nessun candidato ha battuto in modo dimostrabile la mediana nella valutazione per famiglie.`);
  return out;
}

export function suggestAlternatives(phases, cal, tau = 0, T0 = 20) {
  const alts = [];
  const tryPh = (ph, reason) => { const c = classify(ph, cal); if (c.inside) alts.push({ phases: ph, reason, hydrationPct: Math.round(c.Ha) }); };
  if (phases.length > 1) {
    for (let d = 1; d <= 12 && alts.length < 3; d++) for (const s of [1, -1]) {
      const ph = phases.map((p) => ({ ...p })), a = 0, b = ph.length - 1, dh = s * d;
      if (ph[a].durationHours + dh < 0 || ph[b].durationHours - dh < 0) continue;
      ph[a].durationHours += dh; ph[b].durationHours -= dh;
      tryPh(dropZero(ph), `sposta ${Math.abs(dh)} h dalla fase ${s > 0 ? b : a} alla fase ${s > 0 ? a : b} (totale invariato)`);
    }
  }
  for (const k of [0.75, 1.25, 0.6, 1.5]) { if (alts.length >= 3) break; tryPh(phases.map((p) => ({ ...p, durationHours: +(p.durationHours * k).toFixed(2) })), `scala tutte le durate di ×${k}`); }
  return alts.slice(0, 3);
}

// =====================================================================================
// ORARI: due viste dello stesso stato (ore <-> data/ora). Stato canonico = istante iniziale + durate in ms interi.
// =====================================================================================
const MS_H = 3600000;
export const hToMs = (h) => Math.round(h * MS_H);
export const msToH = (ms) => ms / MS_H;
export function makeTimeline(startMs, phases) {
  return { startMs, phases: phases.map((p) => ({ kind: p.kind, temperatureC: p.temperatureC, durMs: hToMs(p.durationHours) })) };
}
export function boundaries(tl) { let t = tl.startMs; return [t, ...tl.phases.map((p) => (t += p.durMs))]; } // N+1 istanti
export const totalMs = (tl) => tl.phases.reduce((s, p) => s + p.durMs, 0);
export function toPhases(tl) { return tl.phases.map((p) => ({ kind: p.kind, temperatureC: p.temperatureC, durationHours: msToH(p.durMs) })); }
// vista "ore" -> "data": cambia la durata della fase i. policy: 'fixed-total' (la differenza passa alla fase vicina), 'fixed-start', 'fixed-end'
export function setPhaseHours(tl, i, hours, policy = 'fixed-total') {
  if (!isNum(hours) || hours < 0) return { error: 'durata non valida' };
  const d = hToMs(hours) - tl.phases[i].durMs, ph = tl.phases.map((p) => ({ ...p })), out = { ...tl, phases: ph };
  ph[i].durMs += d;
  if (policy === 'fixed-total') {
    const j = i + 1 < ph.length ? i + 1 : i - 1;
    if (j < 0) return { error: 'una sola fase: con totale fisso la durata non può cambiare' };
    if (ph[j].durMs - d < 0) return { error: 'la fase vicina non può avere durata negativa (nessun clamp silenzioso)' };
    ph[j].durMs -= d;
  } else if (policy === 'fixed-end') out.startMs = tl.startMs - d;
  return out;
}
// vista "data" -> "ore": sposta il confine tra fase i e i+1 a un istante assoluto; totale e inizio invariati
export function setBoundary(tl, i, ms) {
  const b = boundaries(tl), lo = b[i], hi = b[i + 2];
  if (!isNum(ms) || ms < lo || ms > hi) return { error: 'confine fuori dalle due fasi adiacenti' };
  const ph = tl.phases.map((p) => ({ ...p }));
  ph[i].durMs = Math.round(ms) - lo; ph[i + 1].durMs = hi - Math.round(ms);
  return { ...tl, phases: ph };
}
export function formatInZone(ms, timeZone = 'Europe/Rome') {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

// =====================================================================================
// DATI INCORPORATI (generati da dati/ricette.json con incorpora-dati.mjs)
// =====================================================================================
// @@DATASET-BEGIN
export const DATASET = [
  {"id":"R01","family":"Polselli","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[null,null]},{"kind":"fridge","h":[24,24],"T":[4,6]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://www.polselli.it/public/mags/Polselli_Mag_Issue_04.pdf","verified":"da-prompt (corpus E2)"},
  {"id":"R02","family":"AltaCucina","H":44.946236559139784,"Hrange":[44.946236559139784,44.946236559139784],"yeastFreshPct":[0.967741935483871,0.9892473118279569],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[null,null]},{"kind":"fridge","h":[22,22],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://altacucina.co/recipes/biga","verified":"da-prompt (corpus E2)"},
  {"id":"R03","family":"MaestroPalla/PMF-series","H":45,"Hrange":[45,45],"yeastFreshPct":[0.4,0.4],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[25,30]},{"kind":"fridge","h":[22,22],"T":[5,5]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient>fridge","completeT":true,"url":"https://www.pizzamaking.com/forum/index.php?topic=58510.660","verified":"da-prompt (corpus E2)"},
  {"id":"R07","family":"mikecas","H":55,"Hrange":[55,55],"yeastFreshPct":[0.25,0.25],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[9,9],"T":[null,null]},{"kind":"ambient","h":[7,7],"T":[23,23]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"fridge>ambient","completeT":false,"url":"https://mikecas.netsons.org/Il%20Pane/Baguette%20al%20Kamut.html","verified":"da-prompt (corpus E2)"},
  {"id":"R14","family":"MolinoCarrieri","H":45,"Hrange":[45,45],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[18,24],"T":[4,5]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"fridge","completeT":true,"url":"https://www.molinocarrieri.com.au/zero-s/","verified":"da-prompt (corpus E2)"},
  {"id":"R17","family":"Cardinali-Foods2024","H":46.666666666666664,"Hrange":[46.666666666666664,46.666666666666664],"yeastFreshPct":[1.4814814814814816,1.4814814814814816],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[18,18],"T":[18,18]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient","completeT":true,"url":"https://www.mdpi.com/2304-8158/13/3/460","verified":"da-prompt (corpus E2)"},
  {"id":"R18","family":"GSV-PizzaUnderground","H":44,"Hrange":[44,44],"yeastFreshPct":[0.2,0.2],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[12,12],"T":[18,18]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient","completeT":true,"url":"https://www.grillsportverein.de/forum/threads/mehrstufiger-pizzateig-mit-biga.315778/","verified":"da-prompt (corpus E2)"},
  {"id":"G01","family":"GiochiDiGusto/Barracuda","H":55,"Hrange":[55,55],"yeastFreshPct":[0.4,0.4],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[1,1],"T":[20,22]},{"kind":"fridge","h":[23,23],"T":[4,4]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient>fridge","completeT":true,"url":"https://www.giochidigusto.it/pizza-napoletana-contemporanea-con-biga/","verified":"da-prompt (corpus E2)"},
  {"id":"N01","family":"Petra/Giannino-comparative","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,16],"T":[16,16]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://www.farinapetra.it/news/post/?page=Notizie3&permalink=%2Fdue-bighe-a-confronto-fermentazione-classica-o-in-frigorifero","verified":"da-prompt (corpus E2)"},
  {"id":"N02","family":"Petra/Giannino-comparative","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[24,24],"T":[4,4]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"fridge","completeT":true,"url":"https://www.farinapetra.it/news/post/?page=Notizie3&permalink=%2Fdue-bighe-a-confronto-fermentazione-classica-o-in-frigorifero","verified":"da-prompt (corpus E2)"},
  {"id":"N03","family":"Petra/Rundo-neoclassica","H":45,"Hrange":[45,45],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,18],"T":[16,16]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://www.farinapetra.it/pg24/ricetta/?codice=11222&permalink=pizza-neoclassica-con-biga-di-petra-0102-hp-e-impasto-di-petra-0hp","verified":"da-prompt (corpus E2)"},
  {"id":"N04","family":"Petra/Rundo-neoclassica","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[22,24],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"fridge","completeT":false,"url":"https://www.farinapetra.it/pg24/ricetta/?codice=11222&permalink=pizza-neoclassica-con-biga-di-petra-0102-hp-e-impasto-di-petra-0hp","verified":"da-prompt (corpus E2)"},
  {"id":"N05","family":"OmarBusi/biga-corta-lunga","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,20],"T":[18,18]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://www.omarbusi.com/ricette/biga/","verified":"da-prompt (corpus E2)"},
  {"id":"N06","family":"OmarBusi/biga-corta-lunga","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[24,24],"T":[4,4]},{"kind":"ambient","h":[24,24],"T":[18,18]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"fridge>ambient","completeT":true,"url":"https://www.omarbusi.com/ricette/biga/","verified":"da-prompt (corpus E2)"},
  {"id":"N07","family":"MaestroPalla/PMF-series","H":50,"Hrange":[50,50],"yeastFreshPct":[0.85,0.85],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[1,1],"T":[null,null]},{"kind":"fridge","h":[23,23],"T":[5,5]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://www.pizzamaking.com/forum/index.php?topic=58510.680","verified":"da-prompt (corpus E2)"},
  {"id":"N08","family":"MolinoPordenone/Marinato-ciabatta","H":45,"Hrange":[45,45],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[20,22],"T":[18,18]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://www.molinopordenone.it/images/ricette/pdf/Ciabatta.pdf","verified":"da-prompt (corpus E2)"},
  {"id":"N10","family":"ArlaPro/MarcoFuso-biga","H":45,"Hrange":[45,45],"yeastFreshPct":[0.8,0.8],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[18,20],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"ambient","completeT":false,"url":"https://www.arlapro.com/globalassets/arlapro/uk/passion-for-pizza/122211_mf_reciepe_book_low.pdf","verified":"da-prompt (corpus E2)"},
  {"id":"S01","family":"Giorilli","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[24,24],"T":[4,5]},{"kind":"ambient","h":[5,5],"T":[26,26]}],"outcome":"resoconto-autore-riuscito","role":"main","eligibleMain":true,"order":"fridge>ambient","completeT":true,"url":"https://blog.giallozafferano.it/giovannibrigandi69/biga/","verified":"sessione-2026-11-29"},
  {"id":"S02","family":"Giorilli","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[24,24],"T":[4,4]},{"kind":"ambient","h":[24,24],"T":[18,19]}],"outcome":"output-di-calcolatore","role":"main","eligibleMain":true,"order":"fridge>ambient","completeT":true,"url":"https://www.scattidigusto.it/lezioni-di-pizza-calcolo-semplice-biga/","verified":"sessione-2026-11-29"},
  {"id":"S03","family":"Giorilli","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[24,24],"T":[4,5]},{"kind":"ambient","h":[16,16],"T":[18,20]}],"outcome":"schema-didattico","role":"main","eligibleMain":true,"order":"fridge>ambient","completeT":true,"url":"https://blog.giallozafferano.it/giovannibrigandi69/biga/","verified":"sessione-2026-11-29"},
  {"id":"S04","family":"Giorilli","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,16],"T":[18,20]}],"outcome":"schema-didattico","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://blog.giallozafferano.it/giovannibrigandi69/biga/","verified":"sessione-2026-11-29"},
  {"id":"S05","family":"Ooni","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[null,null]},{"kind":"fridge","h":[18,20],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://ooni.com/blogs/recipes/ooni-100-biga-dough-using-halo-pro","verified":"sessione-2026-11-29"},
  {"id":"S06","family":"Ooni","H":54,"Hrange":[54,54],"yeastFreshPct":[0.4,0.4],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,16],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"ambient","completeT":false,"url":"https://ooni.com/blogs/recipes/100-biga","verified":"sessione-2026-11-29"},
  {"id":"S07","family":"Savoia-Idrobiga","H":75,"Hrange":[75,75],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[3,5],"T":[null,null]},{"kind":"fridge","h":[20,24],"T":[4,4]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://mirkosavoiapizzachef.substack.com/p/l-idrobiga","verified":"sessione-2026-11-29"},
  {"id":"S08","family":"Ploetzblog","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[12,16],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"ambient","completeT":false,"url":"https://www.ploetzblog.de/fileadmin/user_upload/Rezept-Archiv/2012/Pizza-di-grano-duro-20120704.pdf","verified":"sessione-2026-11-29"},
  {"id":"E5-01","family":"Lauri","H":44.5,"Hrange":[44,45],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[6,6],"T":[4,4]},{"kind":"ambient","h":[24,24],"T":[16,18]}],"outcome":"consiglio-tecnico","role":"main","eligibleMain":true,"order":"fridge>ambient","completeT":true,"url":"https://www.quotidiemagazine.it/sos-online/biga-fredda","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-02","family":"Bongiovanni","H":44,"Hrange":[44,44],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[18,18],"T":[14,14]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient","completeT":true,"url":"https://bongiovannitorino.it/pizza-in-pala-alla-romana-con-biga-impasto-con-biga-a-freddo-18-h-uso-al-50/","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-03","family":"Losavio","H":45,"Hrange":[45,45],"yeastFreshPct":[0.5,0.5],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[18,18],"T":[15,15]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient","completeT":true,"url":"https://thegreat.pizza/rubriche/la-ricetta-per-limpasto-e-il-condimento-della-pizza-margherita/","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-04","family":"Scofano","H":44.286,"Hrange":[44.286,44.286],"yeastFreshPct":[0.429,0.429],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[16,16],"T":[13,13]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient","completeT":true,"url":"https://blog.giallozafferano.it/ricettechepassione/ricetta-impasto-con-biga-per-pane-pizza-o-focaccia/","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-05","family":"GSV-Mickey13","H":50,"Hrange":[50,50],"yeastFreshPct":[0.5,0.5],"yeastForm":"unknown","phases":[{"kind":"fridge","h":[24,24],"T":[4,4]},{"kind":"ambient","h":[24,24],"T":[15,15]}],"outcome":"resoconto-autore","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"fridge>ambient","completeT":true,"url":"https://www.grillsportverein.de/forum/threads/unser-taeglich-brot-gib-uns-heute.211025/page-872","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-06","family":"Caccavo","H":44,"Hrange":[44,44],"yeastFreshPct":[0.5,0.5],"yeastForm":"unknown","phases":[{"kind":"ambient","h":[16,16],"T":[16,18]},{"kind":"fridge","h":[8,8],"T":[4,4]}],"outcome":"ricetta-pubblicata","role":"lievito-diverso-da-1%","eligibleMain":false,"order":"ambient>fridge","completeT":true,"url":"https://www.mysocialrecipe.com/ricette/pizzapate/?cat=pizze&pagina=14","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-07","family":"Briciolemagiche","H":49.2,"Hrange":[49.2,49.2],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"fridge","h":[12,12],"T":[null,null]},{"kind":"ambient","h":[12,12],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"solo-scenario","eligibleMain":false,"order":"fridge>ambient","completeT":false,"url":"https://blog.giallozafferano.it/briciolemagiche/ciabattine-biga/","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-08","family":"Coco","H":40,"Hrange":[40,40],"yeastFreshPct":[0.3,0.3],"yeastForm":"unknown","phases":[{"kind":"ambient","h":[8,8],"T":[24,26]},{"kind":"fridge","h":[16,16],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://www.tempostretto.it/video/ricette-di-rosticceria-focaccia-messinese-100-biga.html","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-09","family":"Perrando","H":45,"Hrange":[45,45],"yeastFreshPct":[0.5,0.5],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[3,4],"T":[22,24]},{"kind":"fridge","h":[null,null],"T":[null,null]}],"outcome":"ricetta-pubblicata","role":"incompleto-altro-lievito","eligibleMain":false,"order":"ambient>fridge","completeT":false,"url":"https://www.7hauben.com/rezept/ciabatta-focaccia/","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"E5-10","family":"Lauri","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"unknown","phases":[{"kind":"ambient","h":[4,4],"T":[21,22]},{"kind":"fridge","h":[20,20],"T":[4,4]}],"outcome":"NEGATIVO","role":"negativo","eligibleMain":false,"order":"ambient>fridge","completeT":true,"url":"https://www.quotidiemagazine.it/sos-online/prefermento-gestito-a-freddo-per-pane","verified":"da-prompt (tabella E5/sez.5), non ricontrollato"},
  {"id":"F01","family":"TeleQuebec/Catervi","H":50,"Hrange":[50,50],"yeastFreshPct":[1,1],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[21,24]},{"kind":"fridge","h":[18,30],"T":[6,6]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient>fridge","completeT":true,"url":"https://cuisinez.telequebec.tv/recettes/7999/pate-a-pizza-romaine","verified":"da-prompt (verifica esterna F01, già esaminata)"},
  {"id":"D01","family":"Millebolle/PanCristal","H":60,"Hrange":[60,60],"yeastFreshPct":[1.0667,1.0667],"yeastForm":"fresh","phases":[{"kind":"ambient","h":[2,2],"T":[24,24]},{"kind":"fridge","h":[16,16],"T":[6,6]}],"outcome":"ricetta-pubblicata","role":"main","eligibleMain":true,"order":"ambient>fridge","completeT":true,"url":"https://millebolle.ch/2026/08/21/das-100-hydration-experiment-pan-de-cristal-mit-homebaker-classica-im-haertetest/","verified":"da-prompt (verifica esterna D01, già esaminata)"}
];
// @@DATASET-END
