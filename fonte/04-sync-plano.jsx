/* ============================================================
   SINCRONIZAÇÃO — Firebase (Firestore)
   O app funciona sempre no aparelho. Com o Firebase configurado e
   login feito, cada alteração vira eventos (ver Sync, abaixo).
   ============================================================ */
const FB_VER = "13.3.0";   // atualizado na 3.0 (era 10.14.1); trocar aqui e em sw.js (FB)
const FB_URL = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;

// estado persistido -> formato da nuvem
function paraNuvem(st) {
  const blocos = {};
  st.blocos.forEach((b) => { blocos[b.id] = { etapa: b.etapa, dataAula: b.dataAula || null, dataUltima: b.dataUltima || null, hist: b.hist || {} }; });
  const bonus = {};
  st.bonus.forEach((x) => { bonus[x.id] = !!x.feito; });
  // o curso importado vai como texto: o Firestore não aceita listas dentro de listas, e assim ele é sempre
  // substituído inteiro (mesclar dois cronogramas não faz sentido)
  return { cfg: st.cfg, blocos, bonus, registro: st.registro, adiados: st.adiados, excluidos: st.excluidos,
    anki: st.anki || {}, bonusAdiado: st.bonusAdiado || {}, escala: st.escala || {}, questoes: st.questoes || {},
    curso: st.curso ? JSON.stringify(st.curso) : null };
}
const lerCurso = (v) => { if (!v) return null; if (typeof v === "object") return v;
  try { const c = JSON.parse(v); return c && Array.isArray(c.crono) && c.crono.length ? c : null; } catch { return null; } };
// formato da nuvem -> estado do app (o cronograma vem do curso gravado ou, sem ele, do código)
function daNuvem(d) {
  const cfg = { ...DEFAULT_CFG, ...(d.cfg || {}) };
  const curso = lerCurso(d.curso), px = prefixoDe(curso);
  const rb = d.blocos || {};
  const blocos = cronoDe(curso).map(([semana, area, tema, tier], i) => {
    const id = px + "b" + i, r = rb[id] || {};
    return { id, semana, area, tema, tier, etapa: r.etapa ?? 0, dataAula: r.dataAula ?? null, dataUltima: r.dataUltima ?? null, hist: r.hist || {} };
  });
  const rx = d.bonus || {};
  const bonus = seedBonus(bonusDe(curso), px).map((x) => ({ ...x, feito: !!rx[x.id] }));
  const registro = {};
  Object.entries(d.registro || {}).forEach(([k, r]) => {
    registro[k] = { planejados: r.planejados || [], feitos: r.feitos || [], fechada: !!r.fechada, auto: r.auto || {}, manual: r.manual || {},
      dia: r.dia || {} };
    if (r.parcial && Object.keys(r.parcial).length) registro[k].parcial = r.parcial;
    BANDEIRAS.forEach((f) => { if (r[f] !== undefined) registro[k][f] = r[f]; });
    if (Array.isArray(r.manter)) registro[k].manter = r.manter;
  });
  return { cfg, blocos, bonus, registro, adiados: d.adiados || {}, excluidos: d.excluidos || {},
    anki: d.anki || {}, bonusAdiado: d.bonusAdiado || {}, escala: d.escala || {}, questoes: d.questoes || {}, curso };
}
// comparação independente da ordem das chaves (a nuvem devolve os campos em outra ordem)
const estavel = (v) => v && typeof v === "object"
  ? (Array.isArray(v) ? "[" + v.map(estavel).join(",") + "]"
    : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + estavel(v[k])).join(",") + "}")
  : JSON.stringify(v === undefined ? null : v);
const igual = (a, b) => estavel(a) === estavel(b);
// marcas simples de cada semana do registro (meta0: pontos da meta quando a semana começou)
const BANDEIRAS = ["bonusPerguntado", "revisar", "manterPerguntado", "meta0"];
// mapas id → valor dentro de cada semana (dia: data em que foi feito; parcial: { data: minutos } de partes já feitas)
const MAPAS_REGISTRO = ["auto", "manual", "dia", "parcial"];

const VAZIO_NUVEM = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {},
  escala: {}, questoes: {}, curso: null };

/* ============================================================
   SINCRONIZAÇÃO POR EVENTOS (2.2)
   Cada alteração do plano vira eventos imutáveis, um por campo ("caminho"), com o horário de um relógio
   híbrido: milissegundos que nunca andam para trás e acompanham o maior horário já visto em outro aparelho.
   Cada aparelho grava só os próprios documentos (plano_eventos/aparelho_AAAA-MM-DD), então nenhum
   sobrescreve o outro. O plano é, em cada caminho, o valor do evento mais recente (horário; empate pelo
   aparelho): a ordem de chegada não importa e reaplicar não muda nada, então todos os aparelhos chegam ao
   mesmo resultado, com ou sem internet no meio. Desfazer é só mais um evento.
   O documento único das versões anteriores (estado/app) entra como eventos com o horário da última gravação
   dele, uma vez, e o que uma versão antiga ainda gravar lá entra do mesmo jeito (_processarLegado).
   ============================================================ */
const chaveDe = (p) => JSON.stringify(p);
// eventos [caminho, valor] entre dois estados no formato da nuvem; valor undefined = apagar
// Mesmas regras de antes: semanas do registro, blocos, bônus e contagens do Anki não somem por ausência (ids de
// outro curso continuam guardados); os conjuntos (feitos, excluídos) vão elemento a elemento.
function eventosDe(ant, nov) {
  const A = ant || VAZIO_NUVEM, N = nov || VAZIO_NUVEM, out = [];
  // o que não mudou costuma ser o mesmo objeto (o estado do app é imutável): comparação por referência primeiro
  const mudou = (p, va, vb) => { if (va !== vb && !igual(va, vb)) out.push([p, vb]); };
  const mapa = (p, va = {}, vb = {}, apaga = true) => { if (va !== vb) Object.keys(apaga ? { ...va, ...vb } : vb).forEach((k) => mudou([...p, k], va[k], vb[k])); };
  ["cfg", "adiados", "bonusAdiado", "escala", "questoes"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}));
  ["bonus", "anki"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}, false));
  Object.keys(N.blocos || {}).forEach((id) => {
    const a = (A.blocos || {})[id] || {}, b = N.blocos[id] || {};
    ["etapa", "dataAula", "dataUltima"].forEach((f) => mudou(["blocos", id, f], a[f], b[f]));
    mapa(["blocos", id, "hist"], a.hist || {}, b.hist || {});
  });
  mudou(["curso"], A.curso ?? null, N.curso ?? null);
  Object.keys(N.excluidos || {}).forEach((k) => {
    const a = new Set((A.excluidos || {})[k] || []);
    (N.excluidos[k] || []).forEach((x) => { if (!a.has(x)) out.push([["excluidos", k, x], true]); });
  });
  Object.keys(N.registro || {}).forEach((k) => {
    if ((A.registro || {})[k] === N.registro[k]) return;
    const a = (A.registro || {})[k] || {}, b = N.registro[k] || {};
    mudou(["registro", k, "planejados"], a.planejados, b.planejados || []);
    mudou(["registro", k, "fechada"], a.fechada, !!b.fechada);
    mudou(["registro", k, "manter"], a.manter || [], b.manter || []);
    BANDEIRAS.forEach((f) => { if (b[f] !== undefined) mudou(["registro", k, f], a[f], b[f]); });
    MAPAS_REGISTRO.forEach((m) => mapa(["registro", k, m], a[m] || {}, b[m] || {}));
    const fa = new Set(a.feitos || []), fb = new Set(b.feitos || []);
    fb.forEach((id) => { if (!fa.has(id)) out.push([["registro", k, "feitos", id], true]); });
    fa.forEach((id) => { if (!fb.has(id)) out.push([["registro", k, "feitos", id], undefined]); });
  });
  return out;
}
// registros (caminho → { v: valor em JSON, ou ausente se apagado; t: horário; a: aparelho }) → formato da nuvem
// Os conjuntos viram listas na ordem dos eventos, para que todos os aparelhos montem a mesma lista.
function materializar(registros) {
  const d = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {}, escala: {}, questoes: {}, curso: null };
  const vivos = [];
  registros.forEach((r, k) => { if (r.v !== undefined) vivos.push([k, r]); });
  vivos.sort((x, y) => x[1].t - y[1].t || (x[1].a < y[1].a ? -1 : x[1].a > y[1].a ? 1 : x[0] < y[0] ? -1 : 1));
  for (const [k, r] of vivos) {
    let p, v;
    try { p = JSON.parse(k); v = JSON.parse(r.v); } catch { continue; }
    const raiz = p[0];
    if (raiz === "curso") { d.curso = v; continue; }
    if (!(raiz in d) || p.length < 2) continue;          // caminho de uma versão mais nova: fica guardado, sem uso aqui
    if (raiz === "excluidos") { if (p.length === 3) (d.excluidos[p[1]] ||= []).push(p[2]); continue; }
    if (raiz === "registro") {
      const w = (d.registro[p[1]] ||= { planejados: [], feitos: [], fechada: false, auto: {}, manual: {}, dia: {} });
      if (p[2] === "feitos") { if (p.length === 4) w.feitos.push(p[3]); }
      else if (p.length === 4) (w[p[2]] && typeof w[p[2]] === "object" ? w[p[2]] : (w[p[2]] = {}))[p[3]] = v;
      else if (p.length === 3) w[p[2]] = v;
      continue;
    }
    if (raiz === "blocos") {
      const b = (d.blocos[p[1]] ||= { hist: {} });
      if (p[2] === "hist") { if (p.length === 4) b.hist[p[3]] = v; } else if (p.length === 3) b[p[2]] = v;
      continue;
    }
    if (p.length === 2) d[raiz][p[1]] = v;
  }
  return d;
}
// o evento vale se for mais novo que o registro (horário; empate pelo aparelho)
const vence = (e, r) => !r || e.t > r.t || (e.t === r.t && e.a > r.a);
// relógio híbrido: nunca repete nem volta, e acompanha o maior horário visto (com teto de 7 dias à frente,
// para um relógio muito adiantado em outro aparelho não arrastar todos)
const Relogio = {
  _k: "estudos:plano-relogio", _u: null,
  get ultimo() { if (this._u === null) this._u = Number(lsGet(this._k) || 0); return this._u; },
  agora() { const t = Math.max(Date.now(), this.ultimo + 1); this._u = t; lsSet(this._k, String(t)); return t; },
  ver(t) { if (t > this.ultimo && t < Date.now() + 7 * 864e5) { this._u = t; lsSet(this._k, String(t)); } },
};
// registros e eventos ainda não enviados, no aparelho (IndexedDB), por conta
const BancoPlano = {
  _db: null,
  abrir() {
    if (!this._db) this._db = new Promise((ok, erro) => {
      const r = indexedDB.open("estudos-plano", 1);
      r.onupgradeneeded = () => ["registros", "fila"].forEach((s) => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); });
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    }).catch((e) => { this._db = null; throw e; });
    return this._db;
  },
  async todos(loja) {
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const st = db.transaction(loja).objectStore(loja), ks = st.getAllKeys(), vs = st.getAll();
      vs.onsuccess = () => ok(ks.result.map((k, i) => [k, vs.result[i]]));
      vs.onerror = () => erro(vs.error);
    });
  },
  // pares [[chave, valor]]; valor undefined apaga; limpar: esvazia a loja antes
  async gravar(loja, pares, limpar = false) {
    if (!pares.length && !limpar) return;
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const t = db.transaction(loja, "readwrite"), st = t.objectStore(loja);
      if (limpar) st.clear();
      pares.forEach(([k, v]) => (v === undefined ? st.delete(k) : st.put(v, k)));
      t.oncomplete = () => ok(); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error);
    });
  },
};
const LEGADO = "0legado";            // "aparelho" dos eventos vindos do documento das versões anteriores
const TAM_DOC = 700 * 1024;          // documento de eventos cheio: o próximo do dia ganha sufixo (_2, _3…)

const Sync = {
  status: "local", user: null, erro: "", pendente: false,
  _ouvintes: new Set(), _fb: null, _db: null, _auth: null, _unsubs: [],
  _aoReceber: null, _obterLocal: null,
  _uid: null, _conta: false, _mapa: new Map(), _fila: new Map(), _voando: new Set(),
  _pronto: false, _eventosOk: false, _legadoOk: false, _semBase: false,
  _ger: 0, _ultimo: null, _anterior: null, _falha: "", _tEnvio: null, _tEntrega: null, _tBase: null,
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _emit() { const s = { status: this.status, user: this.user, erro: this.erro, pendente: this.pendente };
    this._ouvintes.forEach((f) => f(s)); },
  _set(o) { Object.assign(this, o); this._emit(); },
  // a nuvem já foi lida nesta sessão (antes disso, decisões automáticas que dependem dela esperam)
  emDia() { return this.user ? this._pronto : this.status === "local" || this.status === "deslogado"; },
  _atualizarStatus() {
    if (!this.user) return;
    const pend = this._fila.size > 0;
    this._set({ pendente: pend, status: this._falha ? "erro" : !navigator.onLine ? "offline" : pend ? "enviando" : this._pronto ? "sincronizado" : "sincronizando",
      erro: this._falha || this.erro });
  },
  _ref(...p) { return this._fb.doc(this._db, "usuarios", this._uid, ...p); },
  _chaveBase() { return "estudos:base:" + (this._uid || ""); },

  async iniciar({ aoReceber, obterLocal }) {
    this._aoReceber = aoReceber; this._obterLocal = obterLocal;
    const conf = window.FIREBASE_CONFIG;
    if (!conf || !conf.apiKey) { this._set({ status: "local" }); return; }
    this._set({ status: "conectando" });
    try {
      const [app, auth, fs] = await Promise.all([import(FB_URL("app")), import(FB_URL("auth")), import(FB_URL("firestore"))]);
      this._fb = { ...app, ...auth, ...fs };
      const fbApp = app.initializeApp(conf);
      this._db = fs.initializeFirestore(fbApp, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      this._auth = auth.getAuth(fbApp);
      auth.onAuthStateChanged(this._auth, (u) => this._aoLogar(u));
      window.addEventListener("online", () => { this._falha = ""; this._agendarEnvio(0); this._atualizarStatus(); });
      window.addEventListener("pagehide", () => this._salvarBase(true));
    } catch (e) {
      this._set({ status: "indisponivel", erro: "Não foi possível carregar o Firebase. Abra o app uma vez com internet." });
    }
  },

  async _aoLogar(u) {
    this._unsubs.forEach((f) => { try { f(); } catch {} }); this._unsubs = [];
    this._salvarBase(true);
    Object.assign(this, { _conta: false, _pronto: false, _eventosOk: false, _legadoOk: false, _falha: "", _ultimo: null, _anterior: null });
    if (!u) { this._uid = null; this._set({ user: null, status: "deslogado", pendente: false }); return; }
    const uid = u.uid;
    this._uid = uid;
    this._set({ user: { uid, email: u.email || "", nome: u.displayName || "" }, status: "sincronizando", erro: "" });
    try { await this._abrirConta(uid); }
    catch { this._mapa = new Map(); this._fila = new Map(); this._voando = new Set(); lsSet("estudos:plano-cursor:" + uid, "0"); }   // sem IndexedDB: só na memória (lê tudo a cada abertura)
    if (this._uid !== uid) return;                       // saiu da conta enquanto lia o aparelho
    // o que mudou aqui sem sincronizar (sem login, ou numa versão anterior) vira evento agora
    const local = paraNuvem(this._obterLocal());
    let base = null; try { base = JSON.parse(lsGet(this._chaveBase()) || "null"); } catch {}
    this._semBase = !base;
    this._ultimo = local; this._anterior = local; this._conta = true;
    if (base) this._registrar(eventosDe(base, local));
    this._salvarBase(true);
    this._ouvirEventos(uid); this._ouvirLegado(uid);
    this._agendarEnvio(0);
    this._atualizarStatus();
  },
  // registros e fila desta conta (outra conta no mesmo aparelho começa do zero)
  async _abrirConta(uid) {
    const kConta = "estudos:plano-conta";
    if (lsGet(kConta) !== uid) {
      await Promise.all([BancoPlano.gravar("registros", [], true), BancoPlano.gravar("fila", [], true)]);
      lsSet("estudos:plano-cursor:" + uid, "0"); lsSet("estudos:plano-tam", "{}"); lsSet(kConta, uid);
    }
    const [regs, fila] = await Promise.all([BancoPlano.todos("registros"), BancoPlano.todos("fila")]);
    this._mapa = new Map(regs); this._fila = new Map(fila); this._voando = new Set();
    let maior = 0; this._mapa.forEach((r) => { if (r.t > maior) maior = r.t; }); Relogio.ver(maior);
    if (!this._mapa.size) lsSet("estudos:plano-cursor:" + uid, "0");   // aparelho sem os dados: lê tudo
  },

  // aplica eventos novos daqui; t e a fixos só para os eventos do documento antigo
  _registrar(ops, t, a) {
    if (!ops.length || !this._conta) return 0;
    const legado = a === LEGADO;
    t = t ?? Relogio.agora(); a = a ?? idAparelho();
    const regs = [], fila = [];
    let n = 0;
    const docs = this._docs();
    ops.forEach(([p, v]) => {
      const k = chaveDe(p), vj = v === undefined ? undefined : JSON.stringify(v), r = this._mapa.get(k);
      if (r ? r.v === vj : vj === undefined) return;          // nada muda (ou apagar o que nunca existiu)
      if (!vence({ t, a }, r)) return;                         // já há valor mais novo (só no documento antigo)
      const reg = { t, a, ...(vj !== undefined ? { v: vj } : {}) };
      const ev = { p: k, t, ...(vj !== undefined ? { v: vj } : {}), ...(legado ? { a } : {}) };
      this._mapa.set(k, reg); regs.push([k, reg]);
      const eid = t.toString(36) + "_" + (n++).toString(36) + (legado ? "l" : "");
      const item = { doc: docs.para(ev), ev };
      this._fila.set(eid, item); fila.push([eid, item]);
    });
    docs.salvar();
    if (regs.length) {
      BancoPlano.gravar("registros", regs).catch(() => {});
      BancoPlano.gravar("fila", fila).catch(() => {});
      this._agendarEnvio();
      this._atualizarStatus();
    }
    return regs.length;
  },
  // documento do dia deste aparelho; quando passa do tamanho seguro, o próximo do dia (_2, _3…)
  _docs() {
    const hoje = idAparelho() + "_" + diaDeEstudo(Date.now());
    let tam = {}; try { tam = JSON.parse(lsGet("estudos:plano-tam") || "{}"); } catch {}
    Object.keys(tam).forEach((k) => { if (k !== hoje && !k.startsWith(hoje + "_")) delete tam[k]; });
    return {
      para(ev) {
        const b = JSON.stringify(ev).length + 40;
        let id = hoje, i = 1;
        while ((tam[id] || 0) > 0 && (tam[id] || 0) + b > TAM_DOC) id = hoje + "_" + (++i);
        tam[id] = (tam[id] || 0) + b;
        return id;
      },
      salvar() { lsSet("estudos:plano-tam", JSON.stringify(tam)); },
    };
  },
  _agendarEnvio(ms = 600) { clearTimeout(this._tEnvio); this._tEnvio = setTimeout(() => this._despachar(), ms); },
  // manda a fila (um documento por gravação); cada evento sai da fila quando o servidor confirma
  _despachar() {
    if (!this._fb || !this.user || !this._conta) return;
    const uid = this._uid, porDoc = new Map();
    this._fila.forEach((it, eid) => { if (!this._voando.has(eid)) (porDoc.get(it.doc) || porDoc.set(it.doc, []).get(it.doc)).push([eid, it.ev]); });
    const F = this._fb;
    porDoc.forEach((lista, docId) => {
      for (let i = 0; i < lista.length; i += 2000) {
        const parte = lista.slice(i, i + 2000), ev = {};
        parte.forEach(([eid, e]) => { ev[eid] = e; this._voando.add(eid); });
        F.setDoc(this._ref("plano_eventos", docId), { a: idAparelho(), ev, atualizadoEm: F.serverTimestamp() }, { merge: true })
          .then(() => {
            if (this._uid !== uid) return;
            parte.forEach(([eid]) => { this._fila.delete(eid); this._voando.delete(eid); });
            BancoPlano.gravar("fila", parte.map(([eid]) => [eid, undefined])).catch(() => {});
            if (this._falha && !this._voando.size) this._falha = "";
            this._atualizarStatus();
          })
          .catch((e) => {
            parte.forEach(([eid]) => this._voando.delete(eid));
            this._falha = e.code || e.message || String(e); this._atualizarStatus();
            this._agendarEnvio(30e3);                     // tenta de novo (cota do dia, rede instável)
          });
      }
    });
  },

  // eventos de todos os aparelhos: só os documentos atualizados depois do último visto (o plano gratuito conta
  // leituras por documento); o cursor avança só depois que o recebido está gravado no aparelho
  _ouvirEventos(uid) {
    const F = this._fb, k = "estudos:plano-cursor:" + uid;
    const q = F.query(F.collection(this._db, "usuarios", uid, "plano_eventos"),
      F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
    this._unsubs.push(F.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      if (this._uid !== uid) return;
      let max = 0; const regs = [];
      snap.docChanges().forEach((ch) => {
        if (ch.type === "removed") return;
        const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
        Object.values(d.ev || {}).forEach((e) => {
          if (!e || typeof e.p !== "string" || typeof e.t !== "number") return;
          const reg = { t: e.t, a: e.a || d.a || "", ...(typeof e.v === "string" ? { v: e.v } : {}) };
          Relogio.ver(e.t);
          const r = this._mapa.get(e.p);
          if (r && r.t === reg.t && r.a === reg.a) return;
          if (vence(reg, r)) { this._mapa.set(e.p, reg); regs.push([e.p, reg]); }
        });
        if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis) max = Math.max(max, d.atualizadoEm.toMillis());
      });
      const servidor = !snap.metadata || !snap.metadata.fromCache;
      BancoPlano.gravar("registros", regs).then(() => {
        if (max) lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3)));
      }).catch(() => {});
      if (regs.length && this._pronto) this._agendarEntrega();
      if (servidor && !this._eventosOk) { this._eventosOk = true; this._talvezPronto(); }
    }, (e) => { this._falha = e.code || String(e); this._atualizarStatus(); }));
  },
  // documento das versões anteriores: o que mudou nele desde a última cópia incorporada vira eventos com o
  // horário da gravação dele (a cópia fica na nuvem, então só o primeiro aparelho a ver cada mudança a incorpora)
  _ouvirLegado(uid) {
    const F = this._fb;
    this._unsubs.push(F.onSnapshot(this._ref("estado", "app"), { includeMetadataChanges: true }, (snap) => {
      if (this._uid !== uid || (snap.metadata && snap.metadata.fromCache)) return;
      this._processarLegado(snap.exists() ? snap.data() : null, uid)
        .catch(() => {})
        .then(() => { if (this._uid === uid && !this._legadoOk) { this._legadoOk = true; this._talvezPronto(); } });
    }, () => { if (!this._legadoOk) { this._legadoOk = true; this._talvezPronto(); } }));
  },
  async _processarLegado(L, uid) {
    if (!L) return;
    const F = this._fb, tL = Number(L.atualizadoEm) || 1, mref = this._ref("plano_meta", "legado");
    const s = await F.getDoc(mref), m = s.exists() ? s.data() : null;
    if (this._uid !== uid || (m && m.t >= tL)) return;
    let M = VAZIO_NUVEM;
    if (m && m.copia) try { M = { ...VAZIO_NUVEM, ...JSON.parse(m.copia) }; } catch {}
    const Lc = { ...VAZIO_NUVEM, ...L }; delete Lc.atualizadoEm;
    Relogio.ver(tL);
    if (this._registrar(eventosDe(M, Lc), tL, LEGADO) && this._pronto) this._agendarEntrega();
    this._despachar();                                   // os eventos saem antes da cópia (o Firestore mantém a ordem)
    await F.setDoc(mref, { copia: JSON.stringify(Lc), t: tL });
  },
  // primeira leitura completa da nuvem nesta sessão
  _talvezPronto() {
    if (this._pronto || !this._eventosOk || !this._legadoOk || !this._conta) return;
    this._pronto = true;
    const local = paraNuvem(this._obterLocal());
    const vivos = [...this._mapa.values()].some((r) => r.v !== undefined);
    if (!vivos) this._registrar(eventosDe(VAZIO_NUVEM, local));          // conta nova: este aparelho é o ponto de partida
    else if (this._semBase) {
      // aparelho entrando numa conta que já tem progresso
      const nuvem = paraNuvem(daNuvem(materializar(this._mapa)));
      if (!igual(paraNuvem(daNuvem(local)), nuvem) && !window.confirm(
        "Esta conta já tem progresso salvo na nuvem.\n\nOK: usar o progresso da nuvem neste aparelho.\n" +
        "Cancelar: substituir a nuvem pelo progresso deste aparelho.")) this._registrar(eventosDe(nuvem, local));
    }
    this._semBase = false;
    this._entregar();
  },
  _agendarEntrega(ms = 250) { clearTimeout(this._tEntrega); this._tEntrega = setTimeout(() => this._entregar(), ms); },
  // estado montado dos eventos → app (a geração marca o que o app recebeu daqui; ver enviar)
  _entregar() {
    clearTimeout(this._tEntrega);
    if (!this._pronto || !this._conta) return;
    const est = daNuvem(materializar(this._mapa)), n = paraNuvem(est);
    if (igual(n, paraNuvem(this._obterLocal()))) { this._ultimo = n; this._anterior = n; }
    else { this._ger++; this._ultimo = n; this._aoReceber(est, this._ger); }
    this._salvarBase();
    this._atualizarStatus();
  },
  // alteração feita no app → eventos. ger: geração do último estado entregue que o app já tinha ao mudar. Um
  // estado de antes da última entrega (efeito atrasado) leva só o que mudou nele, e o app recebe tudo de novo.
  enviar(estado, ger = this._ger) {
    if (!this._conta) return;          // sem conta ainda: a diferença vai pela base no próximo login
    const n = paraNuvem(estado);
    let ops;
    if (ger === this._ger) { ops = eventosDe(this._ultimo, n); this._ultimo = n; }
    else { ops = eventosDe(this._anterior, n); this._agendarEntrega(0); }
    this._anterior = n;
    this._registrar(ops);
    this._salvarBase();
  },
  // último estado cujas mudanças já viraram eventos: base para o que mudar sem sincronização
  _salvarBase(agora = false) {
    clearTimeout(this._tBase);
    const f = () => { if (this._uid && this._conta && this._anterior) lsSet(this._chaveBase(), JSON.stringify(this._anterior)); };
    if (agora) f(); else this._tBase = setTimeout(f, 1000);
  },

  async entrarGoogle() {
    const F = this._fb; if (!F) return;
    try { await F.signInWithPopup(this._auth, new F.GoogleAuthProvider()); }
    catch (e) { this._set({ erro: traduzErro(e) }); }
  },
  async entrarEmail(email, senha, criar) {
    const F = this._fb; if (!F) return;
    try {
      if (criar) await F.createUserWithEmailAndPassword(this._auth, email, senha);
      else await F.signInWithEmailAndPassword(this._auth, email, senha);
    } catch (e) { this._set({ erro: traduzErro(e) }); }
  },
  async sair() { if (this._auth) await this._fb.signOut(this._auth); },
};
function traduzErro(e) {
  const c = e && e.code || "";
  const m = {
    "auth/popup-blocked": "O navegador bloqueou a janela de login. Permita pop-ups ou use e-mail e senha.",
    "auth/popup-closed-by-user": "Janela de login fechada antes de concluir.",
    "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Conta não encontrada. Use \"Criar conta\".",
    "auth/email-already-in-use": "Já existe conta com este e-mail. Use \"Entrar\".",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
    "auth/network-request-failed": "Sem conexão. O login precisa de internet uma única vez.",
    "auth/operation-not-allowed": "Este método de login não está ativado no Firebase.",
  };
  return m[c] || (c ? `Erro: ${c}` : "Erro desconhecido.");
}
function useSync() {
  const [s, setS] = useState({ status: Sync.status, user: Sync.user, erro: Sync.erro, pendente: Sync.pendente });
  useEffect(() => Sync.on(setS), []);
  useEffect(() => {
    const f = () => Sync._atualizarStatus();
    window.addEventListener("online", f); window.addEventListener("offline", f);
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
  }, []);
  return s;
}
