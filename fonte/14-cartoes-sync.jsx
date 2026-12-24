/* ---------- sincronização dos flashcards (Firestore) ---------- */
// liga e desliga a sincronização dos cartões junto com o login
Sync.on(() => CartoesSync.talvezLigar());
// o Firestore recusa valores undefined (e listas dentro de listas, que o app não usa): ida e volta em JSON
const paraNuvemJSON = (v) => JSON.parse(JSON.stringify(v));
// o que foi alterado sem login vai na primeira conexão; o resto já está na nuvem (não sobrescreve edições mais novas)
const Pendentes = {
  _k: (t) => "estudos:cartoes-pendentes:" + t,
  ler(t) { try { return new Set(JSON.parse(lsGet(this._k(t)) || "[]")); } catch { return new Set(); } },
  somar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.add(i)); lsSet(this._k(t), JSON.stringify([...s])); },
  limpar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.delete(i)); lsSet(this._k(t), JSON.stringify([...s])); },
};
const CartoesSync = {
  _uid: null, _unsubs: [], _fila: Promise.resolve(), status: "", _ouvintes: new Set(),
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _set(s) { this.status = s; this._ouvintes.forEach((f) => f(s)); },
  pronto() { return !!(Sync._fb && Sync._db && Sync.user); },
  _col(nome) { return Sync._fb.collection(Sync._db, "usuarios", Sync.user.uid, nome); },
  _doc(nome, id) { return Sync._fb.doc(Sync._db, "usuarios", Sync.user.uid, nome, id); },
  talvezLigar() {
    if (!this.pronto() || !Cartoes.pronto) { this.desligar(); return; }
    if (this._uid === Sync.user.uid) return;
    this.desligar(); this._uid = Sync.user.uid;
    const F = Sync._fb;
    const erro = (e) => this._set("erro: " + (e.code || e.message));
    // Notas e revisões: só os documentos atualizados depois do último visto (pelo horário do servidor), para que
    // abrir o app não releia tudo a cada vez (o plano gratuito conta leituras por documento).
    const ouvir = (colecao, tipo, aplicar, vazio) => {
      const k = `estudos:cartoes-cursor-${tipo}:${this._uid}`;
      if (vazio) lsSet(k, "0");   // aparelho sem os dados (primeira vez, ou o navegador apagou): lê tudo
      const q = F.query(this._col(colecao), F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
      this._unsubs.push(F.onSnapshot(q, (snap) => {
        let max = 0; const gravacoes = [];
        snap.docChanges().forEach((ch) => {
          if (ch.type === "removed") return;
          const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
          gravacoes.push(aplicar(ch.doc.id, d));
          if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis) max = Math.max(max, d.atualizadoEm.toMillis());
        });
        // o cursor só avança depois que o recebido está gravado no aparelho (fechar o app no meio não perde nada);
        // margem de 1 min: um documento gravado quase junto não fica para trás
        Promise.all(gravacoes).then(() => { if (max) lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3))); }).catch(() => {});
      }, erro));
    };
    ouvir("cartoes_notas", "notas", (id, d) => Cartoes.mesclarNotas(d.notas), !Cartoes.notas.size);
    ouvir("cartoes_revisoes", "revisoes", (id, d) => Cartoes.mesclarRevisoes(id, d.revs || {}), !Cartoes.revisoes.size);
    this._unsubs.push(F.onSnapshot(this._doc("cartoes_meta", "modelos"), (snap) => {
      if (snap.exists()) Cartoes.mesclarModelos((snap.data() || {}).modelos);
    }, erro));
    this.baixarFaltantes();
    this._set("ligado");
    this.enviarPendentes();
  },
  desligar() { this._unsubs.forEach((u) => { try { u(); } catch {} }); this._unsubs = []; this._uid = null; },
  _enfileirar(fn) { this._fila = this._fila.then(fn).catch((e) => this._set("erro: " + (e.code || e.message))); return this._fila; },
  // Fica marcado como pendente até o servidor confirmar: sem login, sem conexão, cota do dia esgotada ou app fechado
  // no meio do envio, a gravação é refeita na próxima conexão (todas podem ser repetidas sem efeito colateral).
  // o status mostra erro enquanto alguma gravação continuar falhando (uma que dá certo não esconde a outra)
  _falhas: new Map(),
  _gravar(tipo, ids, fn) {
    Pendentes.somar(tipo, ids);
    if (!this.pronto()) return Promise.resolve();
    const chave = tipo + ":" + ids.slice(0, 3).join(",");
    return this._enfileirar(async () => {
      try {
        await fn(Sync._fb); Pendentes.limpar(tipo, ids);
        if (this._falhas.delete(chave)) this._set(this._falhas.size ? "erro: " + [...this._falhas.values()][0] : "ligado");
      } catch (e) { Pendentes.somar(tipo, ids); this._falhas.set(chave, e.code || e.message); throw e; }
    });
  },
  // o que foi gravado sem login vai quando a conexão existir: as revisões deste aparelho (documentos só dele) e as
  // notas, tipos de nota e imagens alterados nesse período
  async enviarPendentes() {
    const ms = Pendentes.ler("modelos"), ns = Pendentes.ler("notas"), rs = Pendentes.ler("revisoes"), im = Pendentes.ler("midia");
    const sumiu = (tipo, ids, existe) => Pendentes.limpar(tipo, [...ids].filter((i) => !existe(i)));
    sumiu("modelos", ms, (i) => Cartoes.modelos.has(i)); sumiu("notas", ns, (i) => Cartoes.notas.has(i)); sumiu("revisoes", rs, (i) => Cartoes.revisoes.has(i));
    if (ms.size) this.gravarModelos([...ms].map((id) => Cartoes.modelos.get(id)).filter(Boolean));
    if (ns.size) this.gravarNotas([...ns].map((id) => Cartoes.notas.get(id)).filter(Boolean));
    rs.forEach((docId) => { const revs = Cartoes.revisoes.get(docId); if (revs)
      this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId), { revs: paraNuvemJSON(revs), atualizadoEm: F.serverTimestamp() }, { merge: true })); });
    im.forEach((nome) => this.gravarMidia(nome));
    await this._fila;
  },
  // cada lote é uma gravação independente: um lote com problema não segura os outros
  gravarNotas(notas) {
    if (!notas.length) return Promise.resolve();
    const porLote = new Map();
    notas.forEach((n) => { const l = loteDaNota(n.id); (porLote.get(l) || porLote.set(l, []).get(l)).push(n); });
    const tamanhos = new Map();
    Cartoes.notas.forEach((n) => { const l = loteDaNota(n.id); if (porLote.has(l)) tamanhos.set(l, (tamanhos.get(l) || 0) + JSON.stringify(n).length); });
    return Promise.all([...porLote].map(([lote, l]) => this._gravar("notas", l.map((n) => n.id), async (F) => {
      const tam = tamanhos.get(lote) || 0;
      if (tam > 900e3) throw new Error(`lote ${lote} de notas com ${fmtTam(tam)}, acima do limite de 1 MiB do Firestore`);
      // cada nota substituída inteira (mergeFields): um campo removido não sobrevive na nuvem
      for (let i = 0; i < l.length; i += 400) {
        const parte = l.slice(i, i + 400), dados = { notas: {}, atualizadoEm: F.serverTimestamp() };
        parte.forEach((n) => { dados.notas[n.id] = paraNuvemJSON(n); });
        await F.setDoc(this._doc("cartoes_notas", lote), dados, { mergeFields: [...parte.map((n) => new F.FieldPath("notas", n.id)), "atualizadoEm"] });
      }
    })));
  },
  gravarModelos(lista) {
    if (!lista.length) return Promise.resolve();
    const dados = { modelos: {} }; lista.forEach((m) => { dados.modelos[m.id] = paraNuvemJSON(m); });
    return this._gravar("modelos", lista.map((m) => m.id), (F) => F.setDoc(this._doc("cartoes_meta", "modelos"), dados,
      { mergeFields: lista.map((m) => new F.FieldPath("modelos", m.id)) }));
  },
  gravarRevisao(docId, rid, valor) {
    return this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId),
      { revs: { [rid]: valor === null ? F.deleteField() : paraNuvemJSON(valor) }, atualizadoEm: F.serverTimestamp() }, { merge: true }));
  },
  // imagem em um documento (ou em partes de até ~900 KB, se for maior)
  // a imagem é lida do aparelho na hora do envio: milhares de imagens na fila não ficam todas na memória
  gravarMidia(nome) {
    const id = idMidia(nome);
    return this._gravar("midia", [nome], async (F) => {
      const m = await BancoCartoes.ler("midia", nome); if (!m) return;
      const blob = m.blob;
      const b = new Uint8Array(await blob.arrayBuffer()), PARTE = 900 * 1024, n = Math.ceil(b.length / PARTE) || 1;
      if (n === 1) { await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), dados: F.Bytes.fromUint8Array(b) }); return; }
      for (let i = 0; i < n; i++) await F.setDoc(this._doc("cartoes_midia", id + "_p" + i), { dados: F.Bytes.fromUint8Array(b.subarray(i * PARTE, (i + 1) * PARTE)) });
      await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), partes: n });
    });
  },
  // imagens citadas nas notas que ainda não estão neste aparelho (para estudar sem internet depois)
  baixarFaltantes() {
    clearTimeout(this._tFaltantes);
    this._tFaltantes = setTimeout(async () => {
      if (!this.pronto() || this._baixando) return;
      // em dados móveis ou com economia de dados ligada, as imagens vêm só quando o cartão aparece
      if (dadosMoveis()) return;
      this._baixando = true;
      try {
        const nomes = new Set();
        Cartoes.notas.forEach((n) => { if (!n.apagada) n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => nomes.add(x))); });
        const tem = new Set(await BancoCartoes.chaves("midia").catch(() => []));
        for (const nome of nomes) {
          if (tem.has(nome) || !this.pronto()) continue;
          const b = await this.baixarMidia(nome);
          if (b) await Cartoes.guardarMidia(nome, b, false);
        }
      } finally { this._baixando = false; }
    }, 5000);
  },
  _ausentes: new Set(),   // imagens que a nuvem não tem (nesta sessão): não pergunta de novo a cada exibição
  async baixarMidia(nome) {
    if (!this.pronto() || this._ausentes.has(nome)) return null;
    const F = Sync._fb, id = idMidia(nome);
    try {
      const s = await F.getDoc(this._doc("cartoes_midia", id)); if (!s.exists()) { this._ausentes.add(nome); return null; }
      const d = s.data();
      if (d.dados) return new Blob([d.dados.toUint8Array()], { type: d.tipo });
      const partes = [];
      for (let i = 0; i < d.partes; i++) { const p = await F.getDoc(this._doc("cartoes_midia", id + "_p" + i)); if (!p.exists()) return null; partes.push(p.data().dados.toUint8Array()); }
      return new Blob(partes, { type: d.tipo });
    } catch { return null; }
  },
};
