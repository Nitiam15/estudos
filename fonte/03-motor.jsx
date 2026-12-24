/* ============================================================
   MOTOR — capacidade em pontos, alocação semanal
   ============================================================ */
function fatorCarga(seg, cfg) {
  if (seg < cfg.fimPrimario) return 1;
  if (seg < cfg.fimReduzido) return 1 - cfg.reducao;
  return 1;
}

// vencimento de uma etapa: os marcos da escada contam a partir da aula ("Revisão 4 meses" = 4 meses depois da
// aula); se a etapa anterior foi feita com atraso, a seguinte espera um intervalo mínimo depois dela
function vencimento(b, e, hoje) {
  const aula = b.dataAula || b.dataUltima || hoje, ult = b.dataUltima || aula;
  const marco = addDays(aula, ESCADA[e].dias), minimo = addDays(ult, e >= 3 ? 7 : 1);
  return e <= 1 ? marco : (marco > minimo ? marco : minimo);
}

// jaFeito: pontos e quantidades já cumpridos na semana atual, que continuam ocupando a capacidade dela
// manter: assuntos que você escolheu manter na semana atual (entram nela logo depois das aulas da semana)
function construir(blocos, bonus, cfg, hoje, adiados, fora = new Set(), bonusAdiado = {}, jaFeito = null, manter = null, escala = {}) {
  const seg0 = sabado(hoje);
  const nAdi = (id) => adiados[id] || 0;
  const blocosInt = blocosInternato(cfg);
  // curso que ainda não começou: a semana 1 cai na semana do início, não na atual
  const espera = cfg.semanaBaseSeg && cfg.semanaBaseSeg > seg0 ? Math.round(diffDays(seg0, cfg.semanaBaseSeg) / 7) : 0;

  const aulas = [], questoes = [], revisoes = [];
  const mk = (b, e, extra) => ({ ...b, id: b.id + ":" + e, blocoId: b.id, etapaItem: e,
    rotulo: ESCADA[e].nome, questoes: qEtapa(b.tier, e), ...extra });
  blocos.forEach((b) => {
    if (b.etapa >= CONCLUIDO) return;
    if (b.etapa === 0) {
      // a aula e as suas questões entram juntas na mesma semana
      aulas.push(mk(b, 0, { tipo: "aula", peso: PESO.aula, ordem: Number(b.semana), questoes: 0,
        atrasada: Number(b.semana) < cfg.semanaAtual,
        par: mk(b, 1, { tipo: "questoes", peso: PESO.questoes, adiado: nAdi(b.id + ":1"), comAula: true }) }));
    } else {
      const p = ESCADA[b.etapa];
      const venc = vencimento(b, b.etapa, hoje);
      const it = mk(b, b.etapa, { venc, atraso: Math.max(0, diffDays(venc, hoje)) });
      if (p.tipo === "questoes") questoes.push({ ...it, tipo: "questoes", peso: PESO.questoes });
      else revisoes.push({ ...it, tipo: "revisao", peso: PESO.revisao });
    }
  });

  const bns = bonus.filter((x) => !x.feito && (cfg.incluirBaixaPrioridade || pesoBonus(x, cfg) >= 2))
    .map((x) => { const e = pesoBonus(x, cfg);
      return { ...x, tipo: "bonus", peso: PESO.bonus, tema: x.nome, area: "CLÍNICA", estrelas: e, baixa: e <= 1,
        rotulo: e >= 2 ? "Aula bônus " + "★".repeat(e) : "Aula bônus · baixa prioridade" }; })
    .sort((a, b) => b.estrelas - a.estrelas || Number(a.semana) - Number(b.semana));

  const marcar = (l) => l.map((i) => ({ ...i, adiado: nAdi(i.id) }));
  const todos = [...marcar(aulas), ...marcar(questoes), ...marcar(revisoes), ...marcar(bns)];
  const adiada = todos.filter((i) => i.adiado > 0).sort((a, b) => b.adiado - a.adiado || b.peso - a.peso);
  const rest = todos.filter((i) => i.adiado === 0);
  const fAulas = rest.filter((i) => i.tipo === "aula").sort((a, b) => (b.atrasada - a.atrasada) || a.ordem - b.ordem);
  const fQuest = rest.filter((i) => i.tipo === "questoes").sort((a, b) => a.venc.localeCompare(b.venc));
  const fRev = rest.filter((i) => i.tipo === "revisao").sort((a, b) => a.venc.localeCompare(b.venc));
  const fBonus = rest.filter((i) => i.tipo === "bonus");

  // cada aula pertence à sua semana do extensivo; as pendentes de semanas anteriores caem na semana 0
  const idxSemana = indiceSemana;
  const baseIdx = idxSemana(cfg.semanaAtual);
  const alvoDaAula = (b) => Math.max(0, idxSemana(b.semana) - baseIdx) + espera;

  const semanas = [];
  const bucket = (i) => {
    while (semanas.length <= i) {
      const seg = addDays(seg0, 7 * semanas.length);
      const c = capacidadeSemana(seg, cfg, escala, blocosInt), f = c.f;
      semanas.push({ seg, cap: c.cap, fator: f, minutos: c.minutos, plano: c.plano, provisoria: c.provisoria, fixa: c.fixa, flash: c.flash, flashDesc: c.flashDesc,
        maxRev: Math.max(1, Math.round(cfg.maxRevisoes * f)), maxBns: Math.max(1, Math.round(cfg.maxBonus * f)),
        itens: [], pontos: 0, pAdi: 0, nRev: 0, nBns: 0 });
    }
    return semanas[i];
  };
  const s0 = bucket(0);
  if (jaFeito) {
    s0.pontos = jaFeito.pontos; s0.nRev = jaFeito.nRev; s0.nBns = jaFeito.nBns; s0.feito = jaFeito.pontos;
    // 2.9.2: a semana em andamento conta só o tempo dos dias que restam (de hoje em diante, menos o já feito hoje), mais
    // o já feito: dias que passaram sem estudo não seguram na meta o que já não cabe nos dias seguintes. Nunca acima da
    // capacidade da semana. As partes já feitas dos itens começados contam a favor deles (ver 1º-c).
    if (jaFeito.hojeMin !== undefined) {
      const k = Math.max(0, Math.min(7, diffDays(seg0, hoje)));
      s0.capCheia = s0.cap;
      s0.restaMin = Math.max(0, s0.plano.slice(k).reduce((a, x) => a + x, 0) - jaFeito.hojeMin);
      s0.cap = Math.min(s0.capCheia, jaFeito.pontos + Math.floor(s0.restaMin / Math.max(1, cfg.minPorPonto) + 1e-9));
    }
  }
  const semanaDe = (data) => Math.max(0, Math.floor(diffDays(seg0, sabado(data)) / 7));

  const colocar = (it, i, adi, fixavel = podeFixar(it)) => {
    const b = bucket(i);
    const { par, ...limpo } = it;
    b.itens.push({ ...limpo, seg: b.seg, fixavel, fixado: fixados.has(it.id) });
    b.pontos += it.peso; if (adi) b.pAdi += it.peso;
    if (it.tipo === "revisao") b.nRev++; if (it.tipo === "bonus") b.nBns++;
    return i;
  };
  // semana sem nenhum minuto (só dias sem estudo) não recebe nada; as aulas da própria semana entram mesmo assim.
  // O item só entra se couber inteiro na capacidade (2.9.2: antes, o primeiro item de uma semana vazia entrava mesmo
  // maior que ela, e a meta passava do tempo dos dias)
  const cabe = (b, it, adi) => b.cap > 0 && b.pontos + it.peso <= b.cap + 0.01
    // metas adiadas: até o teto da semana, mas sempre ao menos uma (uma aula de 5 pts nunca fica sem lugar)
    && (!adi || b.pAdi === 0 || b.pAdi + it.peso <= b.cap * cfg.tetoAdiado + 0.01)
    && (it.tipo !== "revisao" || b.nRev < b.maxRev) && (it.tipo !== "bonus" || b.nBns < b.maxBns);
  const LIMITE = 400;
  const por = (it, iMin, adi, fixavel) => {
    for (let i = iMin; i < iMin + LIMITE; i++) if (cabe(bucket(i), it, adi)) return colocar(it, i, adi, fixavel);
    // nenhuma semana tem capacidade para o item inteiro (todas menores que ele): a primeira semana vazia com tempo
    for (let i = iMin; i < semanas.length; i++) { const b = semanas[i]; if (b.cap > 0 && !b.itens.length && b.pontos === 0) return colocar(it, i, adi, fixavel); }
    return colocar(it, iMin, adi, fixavel);
  };

  const janela = Math.max(1, cfg.janelaRedistribuicao);
  // questões pós-aula nunca aparecem antes da semana da própria aula, mesmo que ela tenha sido vista antes
  // bônus trocada só volta a partir da data escolhida, inclusive quando também estava entre as adiadas
  const voltaBonus = (it) => { const ate = it.tipo === "bonus" && bonusAdiado[it.id];
    return ate ? Math.max(0, Math.ceil(diffDays(seg0, ate) / 7)) : 0; };
  // num curso importado, a bônus só entra a partir da semana em que é liberada (no MEDCURSO 2026, já todas liberadas)
  const liberacao = (it) => (PREFIXO && it.tipo === "bonus" ? alvoDaAula(it) : 0);
  const min0 = (it) => Math.max(fora.has(it.id) ? 1 : 0, voltaBonus(it), liberacao(it),
    it.tipo === "questoes" && it.etapaItem === 1 ? alvoDaAula(it) : 0);
  // pode ser mantido na semana atual: não é aula de semana futura (essas já têm semana), nem questões
  // antes da aula, nem bônus que você trocou. Questões de uma aula ainda não vista dependem dela (ver pares).
  const aulaDoPar = new Map(aulas.map((a) => [a.par.id, a]));
  const podeFixar = (it) => !fora.has(it.id) && !(it.tipo === "aula" && alvoDaAula(it) > 0) && liberacao(it) === 0
    && voltaBonus(it) === 0 && !(it.tipo === "questoes" && it.etapaItem === 1 && alvoDaAula(it) > 0)
    && (!aulaDoPar.has(it.id) || podeFixar(aulaDoPar.get(it.id)));
  const fixados = new Set();

  // A aula de uma semana do extensivo nunca sai da sua semana: entra primeiro e reserva os pontos dela.
  // Pendências e revisões é que escorrem para as semanas seguintes.
  const fixar = (it, i) => colocar(it, i, false);
  const naPropriaSemana = (a) => idxSemana(a.semana) - baseIdx >= 0;
  const pares = [];   // [questões, semana mínima] — nunca antes da semana da própria aula

  // 1º) as aulas de cada semana ocupam o seu lugar e reservam os pontos delas
  [...fAulas, ...adiada.filter((it) => it.tipo === "aula")].filter(naPropriaSemana)
    .forEach((a) => { const i = fixar(a, Math.max(min0(a), alvoDaAula(a))); if (a.par) pares.push([a.par, i]); });

  // 1º-b) o que você escolheu manter nesta semana entra já, antes das demais pendências (mesmo acima dos limites)
  // mantidos não entram na cota de metas adiadas: a sua escolha não tira da semana outras pendências da semana
  // passada que já estavam nela; quem cede espaço é o que tem menos prioridade (bônus, questões ainda no prazo)
  const fixaAgora = (it) => { fixados.add(it.id); return colocar(it, 0, false, true); };
  if (manter && manter.size) {
    // manter as questões de uma aula atrasada ainda não vista leva a aula junto (questões nunca vêm antes dela)
    todos.filter((it) => (manter.has(it.id) || (it.par && manter.has(it.par.id))) && podeFixar(it)
      && !(it.tipo === "aula" && naPropriaSemana(it)))
      .forEach((it) => { fixaAgora(it); if (it.par) pares.push([it.par, 0]); });
    pares.forEach(([q, iAula]) => { if (iAula === 0 && manter.has(q.id) && podeFixar(q)) fixaAgora(q); });
  }
  const postos = new Set();   // já colocados antes da hora (itens começados, 1º-c)
  const livre = (it) => !fixados.has(it.id) && !postos.has(it.id);

  // 1º-c) semana em andamento: um item começado (partes já feitas) só precisa do que falta dele. As partes contam a favor
  // do tempo que resta, e os começados entram antes das demais pendências, se couberem (senão, sem crédito)
  if (s0.restaMin !== undefined) {
    const partes = (jaFeito && jaFeito.partes) || {}, mpp = Math.max(1, cfg.minPorPonto);
    const capCom = (c) => Math.min(s0.capCheia, s0.feito + Math.floor((s0.restaMin + c) / mpp + 1e-9));
    let credito = s0.itens.reduce((a, i) => a + (partes[i.id] || 0), 0);   // aulas da semana e mantidos já começados
    s0.cap = capCom(credito);
    const jaPostos = new Set(semanas.flatMap((s) => s.itens.map((x) => x.id)));   // aulas da semana já têm lugar
    todos.filter((i) => partes[i.id] && livre(i) && min0(i) === 0 && !jaPostos.has(i.id))
      .sort((x, y) => partes[y.id] - partes[x.id]).forEach((i) => {
        const cap = capCom(credito + partes[i.id]);
        if (s0.pontos + i.peso > cap + 0.01 || (i.tipo === "revisao" && s0.nRev >= s0.maxRev) || (i.tipo === "bonus" && s0.nBns >= s0.maxBns)) return;
        credito += partes[i.id]; s0.cap = cap; postos.add(i.id);
        colocar(i, 0, i.adiado > 0);
        if (i.par) pares.push([i.par, 0]);
      });
  }

  // 2º) aulas atrasadas de semanas anteriores, que disputam espaço como as demais pendências
  [...adiada.filter((it) => it.tipo === "aula" && !naPropriaSemana(it)), ...fAulas.filter((a) => !naPropriaSemana(a))]
    .filter(livre).forEach((a) => { const i = por(a, min0(a), !!a.adiado); if (a.par) pares.push([a.par, i]); });

  // 3º) revisões e questões já vencidas vêm antes do que ainda nem foi visto
  fRev.filter(livre).forEach((r) => por(r, Math.max(min0(r), r.venc <= hoje ? 0 : semanaDe(r.venc)), false));
  fQuest.filter(livre).forEach((q) => por(q, Math.max(min0(q), q.venc <= hoje ? 0 : semanaDe(q.venc)), false));
  adiada.filter((it) => it.tipo !== "aula")
    .forEach((it, k) => { if (livre(it)) por(it, Math.max(min0(it), k % janela), true); });

  // 4º) as questões das aulas novas, a partir da semana em que a aula acontece
  pares.filter(([q]) => livre(q)).forEach(([q, iAula]) => por(q, Math.max(min0(q), iAula), q.adiado > 0));
  fBonus.filter(livre).forEach((b) => por(b, min0(b), false));

  if (s0.capCheia !== undefined && s0.cap < s0.capCheia) s0.capSemana = s0.capCheia;
  const ordem = { aula: 0, questoes: 1, revisao: 2, bonus: 3 };
  semanas.forEach((s) => s.itens.sort((a, b) => b.adiado - a.adiado || ordem[a.tipo] - ordem[b.tipo]
    || Number(a.semana) - Number(b.semana)));

  let terminoAulas = seg0;
  semanas.forEach((s) => { if (s.itens.some((x) => x.tipo === "aula")) terminoAulas = addDays(s.seg, 6); });

  return { semanas, aulas: fAulas.concat(adiada.filter((a) => a.tipo === "aula")), terminoAulas,
    atrasadas: todos.filter((r) => (r.tipo === "questoes" || r.tipo === "revisao") && (r.atraso > 0 || r.adiado > 0)).length,
    totalAdiadas: adiada.length };
}
