/* ---------- estado em memória ---------- */
const Cartoes = {
  pronto: false, versao: 0, ctx: null,
  notas: new Map(), modelos: new Map(), revisoes: new Map(),   // revisoes: docId -> { revId: [cartaoId, ts, nota, ms] }
  porCartao: new Map(), estados: new Map(), nucleos: new Map(), urls: new Map(), _ouvintes: new Set(), _desfazer: [], _sujos: new Set(),
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _emit() { this.versao++; this._em = Date.now(); this._ouvintes.forEach((f) => f(this.versao)); },
  vNotas: 0,
  _notasMudaram(avisar = true) { this.vNotas++; if (avisar) this._emit(); },
  aparelho: () => idAparelho(),
  // configuração que entra no agendamento (retenção, data da prova, internato e escala): mudou, recalcula tudo
  definirContexto(cfg, escala) {
    const cc = cfgCartoes(cfg), esc = escala || {};
    // (o tempo de estudo dos roteiros dos rodízios muda a capacidade dos dias: entra na chave)
    const assin = typeof ASSIN_ESTUDO === "string" && ASSIN_ESTUDO ? [ASSIN_ESTUDO] : [];
    const chaveCfg = estavel([cc.retencao, cfg.dataProva, cfg.internato, cfg.pontosSemana, cfg.minPorPonto, ...assin]);
    const c0 = this.ctx;
    if (c0 && c0.chaveCfg === chaveCfg) {
      c0.cfg = cfg;
      if (c0.escala === esc) return;
      // só a escala mudou (um dia marcado): refaz apenas os cartões cuja data foi sorteada entre os dias alterados
      const dias = new Set();
      new Set([...Object.keys(c0.escala), ...Object.keys(esc)]).forEach((k) => {
        if (c0.escala[k] === esc[k]) return;
        if (k.length === 7) { const n0 = numDeData(k + "-01"); for (let i = 0; i < 31; i++) if (dataDeNum(n0 + i).startsWith(k)) dias.add(n0 + i); }
        else { const n = numDeData(k); dias.add(n); dias.add(n + 1); }   // o dia seguinte a um plantão noturno é pós-plantão
      });
      c0.escala = esc; c0.chave = chaveCfg + estavel(esc);
      if (!dias.size) return;
      dias.forEach((n) => c0.capMemo.delete(n));
      this.estados.forEach((e, id) => { if (e.janela && [...dias].some((n) => n >= e.janela[0] && n <= e.janela[1])) this.estados.delete(id); });
      if (this.pronto) this._emit();
      return;
    }
    this.ctx = { cfg, escala: esc, blocosInt: blocosInternato(cfg), capMemo: new Map(), chaveCfg, chave: chaveCfg + estavel(esc) };
    this.estados = new Map();
    if (this.pronto) this._emit();
  },
  async iniciar() {
    if (this._iniciando) return this._iniciando;
    this._iniciando = (async () => {
      try {
        const [notas, modelos, revisoes, nucleos] = await Promise.all(["notas", "modelos", "revisoes", "estados"].map((l) => BancoCartoes.todos(l)));
        notas.forEach(([k, v]) => this.notas.set(k, v));
        modelos.forEach(([k, v]) => this.modelos.set(k, v));
        revisoes.forEach(([k, v]) => this.revisoes.set(k, v));
        nucleos.forEach(([k, v]) => { if (v && v.antes) this.nucleos.set(k, nucleoDoGravado(v)); });
      } catch (e) { this.erro = "Armazenamento do aparelho indisponível: " + (e && e.message); }
      Object.values(MODELOS_APP).forEach((m) => { if (!this.modelos.has(m.id)) this.modelos.set(m.id, m); });
      this._indexar(); this.pronto = true; this._notasMudaram();
      CartoesSync.talvezLigar();
    })();
    return this._iniciando;
  },
  // revisões por cartão, em ordem de horário
  _indexar() {
    const p = new Map();
    this.revisoes.forEach((doc) => Object.entries(doc || {}).forEach(([rid, r]) => {
      if (!Array.isArray(r)) return;
      const l = p.get(r[0]) || []; l.push([r[1], r[2], rid, r[3] || 0]); p.set(r[0], l);
    }));
    p.forEach((l) => l.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1)));
    this.porCartao = p; this.estados = new Map(); this._tempos = null;
  },
  // todos os cartões existentes: [{ id, nota, ord, modelo }]
  cartoes() {
    if (this._listaVer === this.vNotas && this._lista) return this._lista;
    const out = [];
    this.notas.forEach((n) => {
      if (n.apagada) return;
      const m = this.modelos.get(n.modelo);
      ordsDaNota(n, m).forEach((o) => out.push({ id: n.id + ":" + o, nota: n, ord: o, modelo: m }));
    });
    this._lista = out; this._listaVer = this.vNotas;
    return out;
  },
  // Estado de memória refeito a partir do estado importado e das revisões, em ordem de horário. Só o vencimento
  // da última resposta depende da configuração (retenção, prova, escala): a estabilidade e a dificuldade dependem
  // só das datas das respostas. Por isso o "núcleo" (estado antes da última resposta) fica guardado no aparelho e
  // uma mudança de configuração refaz apenas um passo por cartão.
  nucleo(c) {
    const b0 = c.nota.base && c.nota.base[c.ord], desde = b0 && b0.state !== FSRSLIB.State.New && b0.last_review ? Number(b0.last_review) : 0;
    // respostas anteriores ao estado importado já estão nele (reimportação do Anki): não contam de novo
    const revs = (this.porCartao.get(c.id) || []).filter((r) => r[1] >= 1 && r[1] <= 4 && r[0] > desde);
    const ult = revs.length ? revs[revs.length - 1] : null, assinatura = revs.length + ":" + (ult ? ult[0] + ":" + ult[1] : 0);
    const memo = this.nucleos.get(c.id);
    if (memo && memo.assinatura === assinatura && memo.base === c.nota.atualizadaEm) return memo;
    const b = c.nota.base && c.nota.base[c.ord], ag = agendador(0.9, 36500, false);
    let card = b ? doGravado(b) : cartaoVazio(c.nota.criadaEm || 0);
    for (let i = 0; i < revs.length - 1; i++) card = ag.next(card, new Date(revs[i][0]), revs[i][1]).card;
    const n = { assinatura, base: c.nota.atualizadaEm, antes: card, ultimo: ult ? [ult[0], ult[1]] : null };
    this.nucleos.set(c.id, n); this._sujos.add(c.id); this._agendarGravacao();
    return n;
  },
  // (atalho: a mesma nota e a mesma lista de respostas, do mesmo tamanho, dão o mesmo estado; as respostas novas entram
  // no fim da lista e as removidas trocam a lista, então não é preciso refazer o núcleo a cada consulta)
  estado(c) {
    const lista = this.porCartao.get(c.id), tam = lista ? lista.length : 0, memo = this.estados.get(c.id);
    if (memo && memo.nota === c.nota && memo.lista === lista && memo.tam === tam) return memo;
    const n = this.nucleo(c);
    if (memo && memo.n === n) { memo.nota = c.nota; memo.lista = lista; memo.tam = tam; return memo; }
    const b = c.nota.base && c.nota.base[c.ord];
    // o último passo (vencimento) depende da configuração e da escala: fica guardado com a chave delas e, na abertura
    // seguinte com a mesma chave, não é refeito
    let card, janela;
    if (n.ultimo && this.ctx && n.fim && n.fim.chave === this.ctx.chave) ({ card, janela } = n.fim);
    else {
      if (this.ctx) this.ctx.janela = null;
      card = n.ultimo ? aplicarResposta(n.antes, n.ultimo[0], n.ultimo[1], this.ctx, c.id) : n.antes;
      janela = this.ctx ? this.ctx.janela : null;
      if (n.ultimo && this.ctx) { n.fim = { chave: this.ctx.chave, card, janela }; this._sujos.add(c.id); this._agendarGravacao(); }
    }
    const e = { card, n, suspenso: !!(b && b.suspenso), janela, nota: c.nota, lista, tam };
    this.estados.set(c.id, e);
    return e;
  },
  _agendarGravacao() {
    if (this._tGravar) return;
    this._tGravar = setTimeout(async () => {
      this._tGravar = null;
      const ids = [...this._sujos]; this._sujos.clear();
      const pares = ids.map((id) => { const n = this.nucleos.get(id); return [id, n ? nucleoParaGravar(n) : undefined]; });
      try { await BancoCartoes.gravar("estados", pares); } catch { /* só acelera a próxima abertura */ }
    }, 3000);
  },

  /* contagens para o plano, a aba Cartões e a reserva de tempo de cada dia */
  resumo(agora = Date.now(), filtro = null) {
    const fim = fimDoDia(agora), hojeD = diaDeEstudo(agora), cc = cfgCartoes(this.ctx && this.ctx.cfg);
    const r = { vencidos: 0, aprendendo: 0, novos: 0, novosHoje: 0, total: 0, porBaralho: new Map(), feitosHoje: 0 };
    const novosFeitos = this.novosIntroduzidos(hojeD);
    this.cartoes().forEach((c) => {
      if (filtro && !filtro(c)) return;
      const e = this.estado(c); if (e.suspenso) return;
      const st = e.card.state, b = c.nota.baralho || "Sem baralho";
      const pb = r.porBaralho.get(b) || { vencidos: 0, novos: 0, total: 0 }; pb.total++; r.total++;
      if (st === FSRSLIB.State.New) { r.novos++; pb.novos++; }
      else if (e.card.due.getTime() < fim) { r.vencidos++; pb.vencidos++; if (st !== FSRSLIB.State.Review) r.aprendendo++; }
      r.porBaralho.set(b, pb);
    });
    r.novosHoje = Math.max(0, Math.min(r.novos, cc.novosPorDia - novosFeitos));
    this.revisoesDoDia(hojeD).forEach(() => r.feitosHoje++);
    return r;
  },
  revisoesDoDia(dia) {
    const out = [];
    this.revisoes.forEach((doc, k) => { if (k.endsWith("_" + dia)) Object.entries(doc || {}).forEach(([rid, r]) => Array.isArray(r) && out.push([rid, ...r])); });
    return out;
  },
  // cartões novos que receberam a primeira resposta hoje (limite diário de novos)
  novosIntroduzidos(dia) {
    if (this._novMemo && this._novMemo[0] === this.versao && this._novMemo[1] === dia && this._novMemo[2] === this.porCartao) return this._novMemo[3];
    const n = this._novosIntroduzidos(dia); this._novMemo = [this.versao, dia, this.porCartao, n]; return n;
  },
  _novosIntroduzidos(dia) {
    const ini = inicioDoDia(dia); let n = 0;
    this.porCartao.forEach((l, id) => { if (l.length && l[0][0] >= ini && l[0][0] < ini + 86400e3) {
      const [nid, ord] = id.split(":"); const nota = this.notas.get(nid);
      if (nota && !(nota.base && nota.base[ord] && nota.base[ord].state !== FSRSLIB.State.New)) n++; } });
    return n;
  },
  // respostas por dia de estudo: novo (primeira resposta do cartão), reforço (outra resposta no mesmo dia da anterior)
  // e revisão (resposta em dia posterior, ou a primeira de um cartão que já veio estudado do Anki); com o tempo gasto
  historicoDiario() {
    if (this._histMemo && this._histMemo[0] === this.versao) return this._histMemo[1];
    // dia como número inteiro (o mesmo de diaDeEstudo, sem criar uma data por resposta): rápido com dezenas de milhares
    const porNum = new Map(), MS = { novo: "msNovo", reforco: "msReforco", revisao: "msRevisao" };
    this.porCartao.forEach((l, id) => {
      const [nid, ord] = id.split(":"), nota = this.notas.get(nid), b = nota && nota.base && nota.base[ord];
      const jaEstudado = !!(b && b.state !== undefined && b.state !== FSRSLIB.State.New);
      let diaAnt = null;
      for (let i = 0; i < l.length; i++) {
        const [ts, n, , ms] = l[i];
        if (!(n >= 1 && n <= 4)) continue;
        const dia = numDia(ts), tipo = i === 0 && !jaEstudado ? "novo" : dia === diaAnt ? "reforco" : "revisao";
        let d = porNum.get(dia);
        if (!d) { d = { novo: 0, reforco: 0, revisao: 0, msNovo: 0, msReforco: 0, msRevisao: 0, erros: 0 }; porNum.set(dia, d); }
        d[tipo]++; d[MS[tipo]] += Math.min(ms || 0, 120e3); if (n === 1) d.erros++;
        diaAnt = dia;
      }
    });
    const dias = new Map([...porNum].map(([k, d]) => [dataDeNum(k), d]));
    this._histMemo = [this.versao, dias];
    return dias;
  },
  // tempo médio por cartão (últimas 500 respostas; 10 s até haver histórico). _tempos: [horário, ms] de todas as
  // respostas com tempo válido, em ordem de horário; a resposta nova entra no fim, e o resto refaz a lista
  segundosPorCartao() {
    if (!this._tempos) {
      const d = []; this.revisoes.forEach((doc) => Object.values(doc || {}).forEach((r) => { if (Array.isArray(r) && r[3] > 0 && r[3] < 120e3) d.push([r[1], r[3]]); }));
      this._tempos = d.sort((x, y) => x[0] - y[0]);
    }
    const d = this._tempos;
    if (d.length < 20) return cfgCartoes(this.ctx && this.ctx.cfg).segundosPorCartao;
    let s = 0; const ini = Math.max(0, d.length - 500);
    for (let i = ini; i < d.length; i++) s += d[i][1];
    return Math.max(4, Math.round(s / (d.length - ini) / 1000));
  },
  // minutos de flashcards previstos para cada dia: vencidos daquele dia (hoje inclui o que já foi feito hoje) + novos
  previsaoMinutos(diaIni, nDias, filtro = null) {
    const seg = this.segundosPorCartao(), cc = cfgCartoes(this.ctx && this.ctx.cfg), cont = {};
    const ini = inicioDoDia(diaIni), fim = ini + nDias * 86400e3;
    let novos = 0;
    this.cartoes().forEach((c) => {
      if (filtro && !filtro(c)) return;
      const e = this.estado(c); if (e.suspenso) return;
      if (e.card.state === FSRSLIB.State.New) { novos++; return; }
      const revs = this.porCartao.get(c.id) || [];
      // revisado hoje: conta no dia de hoje (para a reserva não mudar a cada resposta); a lista está em ordem de horário
      let deHoje = false;
      for (let i = revs.length - 1; i >= 0; i--) { const ts = revs[i][0]; if (ts < ini) break; if (ts < ini + 86400e3) { deHoje = true; break; } }
      const t = deHoje ? ini : Math.max(e.card.due.getTime(), ini);
      if (t >= fim) return;
      const d = numDia(Math.max(t, ini) + 1); cont[d] = (cont[d] || 0) + 1;
    });
    // novos: até o limite do dia (hoje, descontando os já começados), enquanto houver; cada novo rende ~3 respostas
    const out = {};
    let resta = novos;
    for (let i = 0; i < nDias; i++) {
      const d = addDays(diaIni, i), lim = i === 0 ? Math.max(0, cc.novosPorDia - this.novosIntroduzidos(diaIni)) : cc.novosPorDia;
      const nv = Math.min(resta, lim); resta -= nv;
      const n = (cont[numDeData(d)] || 0) + nv * 3;
      if (n) out[d] = Math.round((n * seg) / 60);
    }
    return out;
  },
  // por aula do cronograma (ankiMapa: aula → baralhos), no mesmo formato da leitura do Anki
  porAula(mapa, segAtual) {
    const inicio = inicioDoDia(segAtual), agora = Date.now(), fim = fimDoDia(agora), out = {}, em = this._em || agora;
    const aulasDe = new Map(); Object.entries(mapa || {}).forEach(([aula, decks]) => (decks || []).forEach((d) => { (aulasDe.get(d) || aulasDe.set(d, []).get(d)).push(aula); }));
    this.cartoes().forEach((c) => {
      const aulas = aulasDe.get(c.nota.baralho); if (!aulas) return;
      const e = this.estado(c); if (e.suspenso) return;
      const revs = this.porCartao.get(c.id) || [];
      const venc = e.card.state !== FSRSLIB.State.New && e.card.due.getTime() < fim ? 1 : 0;
      let rev = 0; for (let i = revs.length - 1; i >= 0 && revs[i][0] >= inicio; i--) rev++;
      aulas.forEach((a) => { const o = out[a] || (out[a] = { total: 0, pend: 0, rev: 0, em, app: true }); o.total++; o.pend += venc; o.rev += rev; });
    });
    return out;
  },
  // fila de estudo: aprendendo (vencidos até daqui a 20 min), revisões do dia e novos até o limite
  fila(filtro, agora = Date.now()) {
    const fim = fimDoDia(agora), aprend = [], revs = [], novos = [], cc = cfgCartoes(this.ctx && this.ctx.cfg);
    this.cartoes().forEach((c) => {
      if (filtro && !filtro(c)) return;
      const e = this.estado(c); if (e.suspenso) return;
      const st = e.card.state, due = e.card.due.getTime();
      if (st === FSRSLIB.State.New) novos.push(c);
      else if (st === FSRSLIB.State.Review) { if (due < fim) revs.push([due, c]); }
      else if (due < agora + 20 * 60e3) aprend.push([due, c]);
      else if (due < fim) aprend.push([due, c]);
    });
    const limiteNovos = Math.max(0, cc.novosPorDia - this.novosIntroduzidos(diaDeEstudo(agora)));
    ordenarNovos(novos, this.postoDasAulas(agora));
    return { aprendendo: aprend.sort((a, b) => a[0] - b[0]).map((x) => x[1]), revisoes: revs.sort((a, b) => a[0] - b[0]).map((x) => x[1]),
      novos: novos.slice(0, limiteNovos) };
  },
  // aulas do plano (com a data em que foram assistidas) e a associação aula → baralhos, para a ordem dos novos
  definirAulas(blocos, mapa) { this._aulas = { blocos: blocos || [], mapa: mapa || {} }; this._postoMemo = null; },
  postoDasAulas(agora = Date.now()) {
    const dia = diaDeEstudo(agora), a = this._aulas;
    if (!a) return new Map();
    if (this._postoMemo && this._postoMemo[0] === dia && this._postoMemo[1] === a) return this._postoMemo[2];
    const p = postoDosBaralhos(a.blocos, a.mapa, dia);
    this._postoMemo = [dia, a, p];
    return p;
  },
  previa(c, agora = Date.now()) {
    const e = this.estado(c), out = {};
    NOTAS_RESPOSTA.forEach(([n]) => { out[n] = aplicarResposta(e.card, agora, n, this.ctx, c.id).due.getTime() - agora; });
    return out;
  },

  /* ---------- alterações ---------- */
  async responder(c, nota, ms) {
    const ts = Date.now(), dia = diaDeEstudo(ts), docId = this.aparelho() + "_" + dia, rid = novoId("r");
    const doc = { ...(this.revisoes.get(docId) || {}), [rid]: [c.id, ts, nota, Math.round(ms || 0)] };
    this.revisoes.set(docId, doc);
    const l = this.porCartao.get(c.id) || []; l.push([ts, nota, rid, Math.round(ms || 0)]); this.porCartao.set(c.id, l);
    const msR = Math.round(ms || 0);
    if (this._tempos && msR > 0 && msR < 120e3) { if (this._tempos.length && this._tempos[this._tempos.length - 1][0] > ts) this._tempos = null; else this._tempos.push([ts, msR]); }
    this._desfazer.push({ docId, rid, cartao: c.id }); if (this._desfazer.length > 20) this._desfazer.shift();
    this._emit();
    await BancoCartoes.gravar("revisoes", [[docId, doc]]).catch(() => {});
    CartoesSync.gravarRevisao(docId, rid, doc[rid]);
  },
  async desfazer() {
    const u = this._desfazer.pop(); if (!u) return null;
    const doc = { ...(this.revisoes.get(u.docId) || {}) }; delete doc[u.rid];
    this.revisoes.set(u.docId, doc);
    const l = (this.porCartao.get(u.cartao) || []).filter((x) => x[2] !== u.rid); this.porCartao.set(u.cartao, l); this._tempos = null;
    this._emit();
    await BancoCartoes.gravar("revisoes", [[u.docId, doc]]).catch(() => {});
    CartoesSync.gravarRevisao(u.docId, u.rid, null);
    return u.cartao;
  },
  podeDesfazer() { return this._desfazer.length > 0; },
  // manterData: a nota guarda o horário de edição que já tinha (restauração de backup), para não passar à frente
  // de uma edição mais nova feita em outro aparelho
  async salvarNotas(lista, sincronizar = true, avisar = true, manterData = false) {
    const agora = Date.now();
    const notas = lista.map((n) => ({ ...n, atualizadaEm: n.atualizadaEm && (!sincronizar || manterData) ? n.atualizadaEm : agora }));
    notas.forEach((n) => this.notas.set(n.id, n));
    this._notasMudaram(avisar);
    await BancoCartoes.gravar("notas", notas.map((n) => [n.id, n]));
    if (sincronizar) CartoesSync.gravarNotas(notas);
  },
  async salvarModelos(lista, sincronizar = true) {
    lista.forEach((m) => this.modelos.set(m.id, m));
    this._notasMudaram();
    await BancoCartoes.gravar("modelos", lista.map((m) => [m.id, m]));
    if (sincronizar) CartoesSync.gravarModelos(lista);
  },
  async ocultar(nota, v) {
    const n = this.notas.get(nota.id); if (!n) return;
    await this.salvarNotas([{ ...n, base: baseOculta(n, this.modelos.get(n.modelo), v) }]);
  },
  async suspender(c, v) {
    const n = this.notas.get(c.nota.id); if (!n) return;
    const base = { ...(n.base || {}) }, b = base[c.ord] ? { ...base[c.ord] } : paraGravar(cartaoVazio(n.criadaEm || 0));
    b.suspenso = !!v; base[c.ord] = b;
    // a base passa a existir para todos os cartões da nota (senão os outros sumiriam ao criar a base de um só)
    ordsDaNota(n, this.modelos.get(n.modelo)).forEach((o) => { if (!base[o]) base[o] = paraGravar(cartaoVazio(n.criadaEm || 0)); });
    await this.salvarNotas([{ ...n, base }]);
  },
  // avaliação do usuário (👍/👎) guardada na nota, sincronizada como o resto; ocultar = suspender todos os cartões dela
  async avaliar(nota, feedback, ocultar) {
    const n = this.notas.get(nota.id); if (!n) return;
    const novo = { ...n };
    if (feedback) novo.feedback = { ...feedback, em: Date.now(), hash: hashConteudo(n) }; else delete novo.feedback;
    if (ocultar !== undefined) novo.base = baseOculta(n, this.modelos.get(n.modelo), ocultar);
    await this.salvarNotas([novo]);
  },
  // Cards antigos: os importados do Anki ou de texto, de antes dos lotes do Claude. Os criados no app nunca entram.
  antigos() { return [...this.notas.values()].filter((n) => !n.apagada && n.origem !== "app" && !String(n.origem || "").startsWith("lote:")); },
  // Retirar = apagar sem perder nada: a nota e as respostas continuam guardadas, marcadas com a hora da retirada,
  // e "restaurar" desfaz (em qualquer aparelho, porque a marca sincroniza com a nota)
  async retirarAntigos(lista, progresso = (_m) => {}) {
    const em = Date.now(), notas = lista.map((n) => ({ ...n, apagada: true, retirada: em }));
    for (let i = 0; i < notas.length; i += 500) {
      progresso(`Retirando ${Math.min(i + 500, notas.length)} de ${notas.length}…`);
      await this.salvarNotas(notas.slice(i, i + 500), true, false);
    }
    this._emit();
    return { em, n: notas.length };
  },
  retiradas() {
    const g = new Map();
    this.notas.forEach((n) => { if (n.apagada && n.retirada) g.set(n.retirada, (g.get(n.retirada) || 0) + 1); });
    return [...g].sort((a, b) => b[0] - a[0]);
  },
  async restaurarRetirados(em) {
    const notas = [...this.notas.values()].filter((n) => n.apagada && n.retirada === em).map((n) => { const x = { ...n, apagada: false }; delete x.retirada; return x; });
    for (let i = 0; i < notas.length; i += 500) await this.salvarNotas(notas.slice(i, i + 500), true, false);
    this._emit();
    return notas.length;
  },
  // lote: id da imagem nos lotes do Claude (formato v2), para saber depois se a imagem deste aparelho é a atual
  async guardarMidia(nome, blob, sincronizar = true, lote = "") {
    await BancoCartoes.gravar("midia", [[nome, { tipo: blob.type || tipoPeloNome(nome), blob, tam: blob.size, ...(lote ? { lote } : {}) }]]);
    if (this.urls.has(nome)) { URL.revokeObjectURL(this.urls.get(nome)); this.urls.delete(nome); }
    if (sincronizar) CartoesSync.gravarMidia(nome);
  },
  // nome livre para uma imagem nova: mantém o nome original; se já existir outra com o mesmo nome, numera
  async nomeLivre(nome) {
    const limpo = String(nome || "imagem").replace(/[\\/:*?"<>|]/g, "_");
    if (!(await BancoCartoes.ler("midia", limpo))) return limpo;
    const i = limpo.lastIndexOf("."), raiz = i > 0 ? limpo.slice(0, i) : limpo, ext = i > 0 ? limpo.slice(i) : "";
    for (let k = 2; ; k++) { const n = `${raiz}-${k}${ext}`; if (!(await BancoCartoes.ler("midia", n))) return n; }
  },
  async urlMidia(nome) {
    if (this.urls.has(nome)) return this.urls.get(nome);
    let m = await BancoCartoes.ler("midia", nome).catch(() => null);
    if (!m) { const b = await CartoesSync.baixarMidia(nome); if (b) { await this.guardarMidia(nome, b, false); m = { blob: b }; } }
    if (!m) return null;
    const u = URL.createObjectURL(m.blob); this.urls.set(nome, u); return u;
  },
  // Restaura o arquivo de "Exportar cartões": tipos de nota, notas (a do arquivo entra se for mais nova ou se não
  // existir aqui) e revisões (união por documento; nada se perde). O que mudou vai para a nuvem.
  async restaurar(d) {
    if (!d || !Array.isArray(d.notas) || typeof d.revisoes !== "object") throw new Error("o arquivo não é um backup de cartões");
    const modelos = (d.modelos || []).filter((m) => m && m.id && !MODELOS_APP[m.id] && Array.isArray(m.modelos));
    if (modelos.length) await this.salvarModelos(modelos);
    const notas = d.notas.filter((n) => n && n.id && Array.isArray(n.campos)
      && (!this.notas.has(n.id) || (n.atualizadaEm || 0) > (this.notas.get(n.id).atualizadaEm || 0)));
    for (let i = 0; i < notas.length; i += 500) await this.salvarNotas(notas.slice(i, i + 500), true, false, true);
    const pares = [];
    Object.entries(d.revisoes || {}).forEach(([docId, revs]) => {
      if (!revs || typeof revs !== "object") return;
      const atual = this.revisoes.get(docId) || {}, uniao = { ...revs, ...atual };
      if (!igual(uniao, atual)) { this.revisoes.set(docId, uniao); pares.push([docId, uniao]); }
    });
    await BancoCartoes.gravar("revisoes", pares);
    this._indexar(); this._notasMudaram();
    pares.forEach(([docId, revs]) => CartoesSync._gravar("revisoes", [docId], (F) => F.setDoc(CartoesSync._doc("cartoes_revisoes", docId),
      { revs: paraNuvemJSON(revs), atualizadoEm: F.serverTimestamp() }, { merge: true })));
    return { notas: notas.length, modelos: modelos.length, revisoes: pares.reduce((a, [, r]) => a + Object.keys(r).length, 0) };
  },
  // dados vindos da nuvem
  async mesclarNotas(obj) {
    const novas = [], reenviar = [];
    Object.values(obj || {}).forEach((n) => { if (!n || !n.id) return; const a = this.notas.get(n.id);
      if (!a || (n.atualizadaEm || 0) > (a.atualizadaEm || 0)) novas.push(n);
      // a nuvem ficou com uma versão mais antiga (gravação atrasada de outro aparelho): a daqui volta para lá
      else if ((a.atualizadaEm || 0) > (n.atualizadaEm || 0)) reenviar.push(a); });
    if (reenviar.length) CartoesSync.gravarNotas(reenviar);
    if (!novas.length) return;
    novas.forEach((n) => this.notas.set(n.id, n));
    this._notasMudaram();
    await BancoCartoes.gravar("notas", novas.map((n) => [n.id, n])).catch(() => {});
    CartoesSync.baixarFaltantes();
  },
  async mesclarModelos(obj) {
    const l = Object.values(obj || {}).filter((m) => m && m.id && !igual(this.modelos.get(m.id), m));
    if (!l.length) return;
    l.forEach((m) => this.modelos.set(m.id, m)); this._notasMudaram();
    await BancoCartoes.gravar("modelos", l.map((m) => [m.id, m])).catch(() => {});
  },
  async mesclarRevisoes(docId, revs) {
    const atual = this.revisoes.get(docId) || {};
    // documentos deste aparelho: o que está aqui é o mais novo (a nuvem pode trazer um eco antigo), salvo se o
    // documento não existir mais aqui (o navegador apagou os dados do app): aí vale o da nuvem
    if (docId.startsWith(this.aparelho() + "_") && this.revisoes.has(docId)) return;
    const novo = revs || {};
    if (igual(atual, novo)) return;
    // só os cartões com respostas novas ou removidas são refeitos
    const mudou = new Set();
    Object.entries(atual).forEach(([rid, r]) => { if (!(rid in novo) && Array.isArray(r)) {
      mudou.add(r[0]); this.porCartao.set(r[0], (this.porCartao.get(r[0]) || []).filter((x) => x[2] !== rid)); } });
    Object.entries(novo).forEach(([rid, r]) => { if (!(rid in atual) && Array.isArray(r)) {
      mudou.add(r[0]);
      const l = (this.porCartao.get(r[0]) || []).concat([[r[1], r[2], rid, r[3] || 0]]);
      l.sort((a, b) => a[0] - b[0] || (a[2] < b[2] ? -1 : 1)); this.porCartao.set(r[0], l); } });
    this.revisoes.set(docId, novo); this._tempos = null;
    mudou.forEach((id) => this.estados.delete(id));
    this._emit();
    await BancoCartoes.gravar("revisoes", [[docId, novo]]).catch(() => {});
  },
};
// sempre = false: durante uma sessão de estudo, o que fica por baixo dela (aba Cartões, plano, gráfico) não se refaz a
// cada resposta; atualiza uma vez quando a sessão fecha. A sessão usa sempre = true.
function useCartoes(sempre = false) {
  const [v, setV] = useState(Cartoes.versao);
  useEffect(() => Cartoes.on((x) => { if (sempre || !Cartoes.emSessao) setV(x); }), [sempre]);
  return v;
}
