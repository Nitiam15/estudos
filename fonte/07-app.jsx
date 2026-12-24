/* ============================================================
   ATUALIZAÇÃO — service worker + version.json
   ============================================================ */
const Atualizador = {
  reg: null, esperando: null, _ouvintes: new Set(),
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _emit() { this._ouvintes.forEach((f) => f(!!this.esperando)); },
  async registrar() {
    if (!("serviceWorker" in navigator)) return;
    try {
      this.reg = await navigator.serviceWorker.register("./sw.js");
      const vigiar = (w) => w && w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) { this.esperando = w; this._emit(); }
      });
      if (this.reg.waiting && navigator.serviceWorker.controller) { this.esperando = this.reg.waiting; this._emit(); }
      this.reg.addEventListener("updatefound", () => vigiar(this.reg.installing));
      let recarregou = false;
      const tinhaVersao = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if ((tinhaVersao || this.pediu) && !recarregou) { recarregou = true; location.reload(); } });
      setInterval(() => this.reg && this.reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch {}
  },
  aplicar() { if (this.esperando) { this.pediu = true; this.esperando.postMessage("PULAR_ESPERA"); } },
  async verificar() {
    let remota = null;
    try { remota = await (await fetch("./version.json?t=" + Date.now(), { cache: "no-store" })).json(); } catch {}
    try { if (this.reg) await this.reg.update(); } catch {}
    return remota;
  },
};
function useAtualizacao() {
  const [tem, setTem] = useState(!!Atualizador.esperando);
  useEffect(() => Atualizador.on(setTem), []);
  return tem;
}

// data de hoje (São Paulo) que se atualiza sozinha: ao voltar para o app e a cada minuto
function useHoje() {
  const [h, setH] = useState(hojeISO);
  useEffect(() => {
    const f = () => setH(hojeISO());
    const t = setInterval(f, 60 * 1000);
    document.addEventListener("visibilitychange", f);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); };
  }, []);
  return h;
}
const paraRegistro = (i) => ({ id: i.id, tipo: i.tipo, tema: i.tema, rotulo: i.rotulo, peso: i.peso, semana: i.semana });
// baixa um arquivo de texto (backup, CSV); em navegador que não permite, não faz nada
function baixar(nome, texto) {
  try { const b = new Blob([texto], { type: "text/plain;charset=utf-8" }); const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); } catch {}
}

/* ============================================================ */
function App() {
  const [pronto, setPronto] = useState(false);
  const [blocos, setBlocos] = useState([]);
  const [bonus, setBonus] = useState([]);
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [registro, setRegistro] = useState({});
  const [adiados, setAdiados] = useState({});
  const [excluidos, setExcluidos] = useState({});
  const [anki, setAnki] = useState({});
  const [bonusAdiado, setBonusAdiado] = useState({});
  const [escala, setEscala] = useState({});        // marcas da escala por dia e meses com escala lançada
  const [questoes, setQuestoes] = useState({});    // registro de questões: id → { em, blocoId, tema, area, banca, feitas, acertos }
  const [curso, setCurso] = useState(null);        // curso importado (null = MEDCURSO 2026, do código)
  const [ger, setGer] = useState(0);               // geração do estado recebido da sincronização (ver Sync.enviar)
  const [aba, setAba] = useState("semana");
  // botão + some ao rolar para baixo e volta ao rolar para cima (2.9.3): não fica por cima do texto que se está lendo
  const [fabOculto, setFabOculto] = useState(false);
  useEffect(() => {
    let y0 = window.scrollY;
    const f = () => { const y = window.scrollY; if (y < 80 || y < y0 - 6) setFabOculto(false); else if (y > y0 + 6) setFabOculto(true); y0 = y; };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const hoje = useHoje();
  const segAtual = sabado(hoje);

  const sync = useSync();
  const temAtualizacao = useAtualizacao();
  const atual = useRef(null);
  const ankiRef = useRef({});   // contagens por aula em uso (Anki ou flashcards do app), para os callbacks
  atual.current = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };

  const aplicarEstado = useCallback((d, g) => {
    if (g !== undefined) setGer(g);
    ativarCurso(d.curso || null);
    setCurso(d.curso || null);
    setCfg(d.cfg); setBlocos(d.blocos); setBonus(d.bonus);
    setRegistro(d.registro); setAdiados(d.adiados); setExcluidos(d.excluidos); setAnki(d.anki || {});
    setBonusAdiado(d.bonusAdiado || {}); setEscala(d.escala || {}); setQuestoes(d.questoes || {});
  }, []);

  useEffect(() => {
    (async () => {
      const d = await load(KEY, null);
      const c = { ...DEFAULT_CFG, ...(d?.cfg || {}) };
      // data de prova nunca editada (ainda a provisória antiga): passa para a provisória da Unifesp
      if (c.provisorio && c.dataProva === "2027-10-24") { c.dataProva = DEFAULT_CFG.dataProva; c.nomeProva = DEFAULT_CFG.nomeProva; }
      const cur = lerCurso(d?.curso); ativarCurso(cur);
      setCurso(cur); setCfg(c);
      setBlocos(d?.blocos?.length ? d.blocos : seed(c, hoje));
      setBonus(d?.bonus?.length ? d.bonus : seedBonus());
      setRegistro(d?.registro || {}); setAdiados(d?.adiados || {}); setExcluidos(d?.excluidos || {}); setAnki(d?.anki || {}); setBonusAdiado(d?.bonusAdiado || {});
      setEscala(d?.escala || {}); setQuestoes(d?.questoes || {});
      setPronto(true);
    })();
    Atualizador.registrar();
  }, []);
  useEffect(() => {
    if (!pronto) return;
    Sync.iniciar({ aoReceber: aplicarEstado, obterLocal: () => atual.current });
  }, [pronto]);
  useEffect(() => {
    if (!pronto) return;
    const est = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };
    save(KEY, est);
    Sync.enviar(est, ger);
  }, [blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso, ger, pronto]);
  // o cronograma ativo (variáveis do módulo) acompanha o curso do estado antes de qualquer cálculo do plano
  const cursoAtivo = useMemo(() => ativarCurso(curso), [curso]);

  // Fechar a semana e montar a nova são decisões automáticas: com login, esperam a primeira leitura da nuvem
  // (senão um aparelho que ficou dias fechado fecharia a semana com marcações que outro já sincronizou).
  // Sem internet, ou se a nuvem demorar mais de 15 s, seguem com o que há no aparelho.
  const [esperaVencida, setEsperaVencida] = useState(false);
  useEffect(() => { const id = setTimeout(() => setEsperaVencida(true), 15000); return () => clearTimeout(id); }, []);
  const nuvemPronta = !sync.user || sync.status === "offline" || esperaVencida || Sync.emDia();
  useEffect(() => {
    if (!pronto || !nuvemPronta) return;
    const abertas = Object.keys(registro).filter((k) => k < segAtual && !registro[k].fechada);
    if (!abertas.length) return;
    const nAd = { ...adiados }, nReg = { ...registro };
    abertas.forEach((k) => {
      const faltam = registro[k].planejados.filter((p) => !registro[k].feitos.includes(p.id));
      faltam.forEach((p) => { nAd[p.id] = (nAd[p.id] || 0) + 1; });
      nReg[k] = { ...registro[k], fechada: true, revisar: faltam.length > 0 };
    });
    setAdiados(nAd); setRegistro(nReg);
  }, [pronto, nuvemPronta, segAtual, registro, adiados]);

  const fora = useMemo(() => new Set(excluidos[segAtual] || []), [excluidos, segAtual]);
  const regAtual = registro[segAtual];
  const jaFeito = useMemo(() => {
    const f = new Set(regAtual ? regAtual.feitos : []), l = regAtual ? regAtual.planejados.filter((p) => f.has(p.id)) : [];
    return { pontos: l.reduce((a, p) => a + (p.peso || 0), 0), nRev: l.filter((p) => p.tipo === "revisao").length,
      nBns: l.filter((p) => p.tipo === "bonus").length, ...tempoFeito(regAtual, cfg, hoje) };
  }, [regAtual, cfg.minPorPonto, hoje]);
  const manterSet = useMemo(() => new Set((regAtual && regAtual.manter) || []), [regAtual]);
  // roteiros dos rodízios: a cópia guardada (ou a reserva embutida) já na abertura; o arquivo do repositório é buscado ao
  // abrir, ao voltar ao app (no máximo a cada 10 min) e quando a rede volta
  const [roteiros, setRoteiros] = useState(roteirosGuardados);
  // os cálculos de minutos passam a usar estes roteiros (o tempo livre do campo estudo); a assinatura entra nas
  // dependências do plano, do plano do dia e do motor de cartões, que se refazem quando chega um roteiro com tempo novo
  const assinRoteiros = useMemo(() => definirRoteirosVigentes(roteiros.lista), [roteiros]);
  useEffect(() => {
    let vivo = true, ultima = 0;
    const buscar = async () => {
      if (Date.now() - ultima < 10 * 60e3) return; ultima = Date.now();
      const r = await buscarRoteiros();
      if (!vivo || !r) return;
      setRoteiros((atual) => (r.erro ? { ...atual, erro: r.erro } : r));
    };
    buscar();
    const aoVoltar = () => { if (document.visibilityState === "visible") buscar(); };
    const aoReconectar = () => { ultima = 0; buscar(); };
    document.addEventListener("visibilitychange", aoVoltar); window.addEventListener("online", aoReconectar);
    return () => { vivo = false; document.removeEventListener("visibilitychange", aoVoltar); window.removeEventListener("online", aoReconectar); };
  }, []);

  const plano = useMemo(() => construir(blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala),
    [blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala, cursoAtivo, assinRoteiros]);
  const sem0 = plano.semanas[0];
  // Flashcards no app: abrem do armazenamento do aparelho; o agendamento acompanha retenção, prova, internato e escala
  const vCartoes = useCartoes();
  useEffect(() => { Cartoes.iniciar(); }, []);
  useEffect(() => { Cartoes.definirContexto(cfg, escala); }, [cfg, escala, assinRoteiros]);
  // imagens dos lotes já importados: conferidas com o formato v2 em segundo plano, 15 s depois de abrir (ver Lotes)
  const chaveLotes = cfgCartoes(cfg).chaveLotes || "", assinLotes = JSON.stringify(cfgCartoes(cfg).lotes || {});
  useEffect(() => {
    if (!chaveLotes) return;
    const t = setTimeout(() => Lotes.conferirImagens(chaveLotes, JSON.parse(assinLotes)), 15000);
    return () => clearTimeout(t);
  }, [chaveLotes, assinLotes]);
  const cartoesAtivos = cfgCartoes(cfg).ativo && Cartoes.pronto;
  // baralhos do app (para a associação aula → baralho); só muda quando a lista de baralhos muda
  const assinaturaBaralhos = useMemo(() => (cartoesAtivos
    ? [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho))].sort().join("\n") : ""), [cartoesAtivos, vCartoes]);
  const baralhosApp = useMemo(() => (assinaturaBaralhos ? assinaturaBaralhos.split("\n") : []), [assinaturaBaralhos]);
  // baralhos novos dos lotes do Claude: associação automática às aulas, uma vez para cada conjunto de baralhos (vale também
  // para lotes importados antes da 2.6 e para quem não tinha cards antigos no app); só acrescenta, nunca tira
  useEffect(() => {
    if (!pronto || !nuvemPronta || !cartoesAtivos) return;
    const decks = [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada && String(n.origem || "").startsWith("lote:")).map((n) => n.baralho))].sort();
    if (!decks.length) return;
    // (a assinatura inclui o mapa: um slug novo no mapa refaz a associação uma vez, mesmo com os baralhos já importados)
    const assin = "v3:" + fnv(decks.join("\n") + "\n" + JSON.stringify(AULAS_DOS_LOTES)).toString(36);
    if (cfgCartoes(cfg).lotesAssociados === assin) return;
    setCfg((c) => ({ ...c, ankiMapa: remapearBaralhos(c.ankiMapa || {}, blocos, baralhosDoApp(), slugsDosBaralhos()), cartoes: { ...cfgCartoes(c), lotesAssociados: assin } }));
  }, [pronto, nuvemPronta, cartoesAtivos, assinaturaBaralhos]);
  const mapaEfetivo = useMemo(() => {
    const m = cfg.ankiMapa || {};
    if (!cartoesAtivos || Object.values(m).some((l) => (l || []).length)) return m;
    return associarBaralhos(blocos, baralhosApp, slugsDosBaralhos());
  }, [cfg.ankiMapa, cartoesAtivos, blocos, baralhosApp]);
  // ordem dos cartões novos: aulas assistidas há pouco primeiro (datas das aulas + associação aula → baralhos)
  useEffect(() => { Cartoes.definirAulas(blocos, mapaEfetivo); }, [blocos, mapaEfetivo]);
  // contagens por aula no mesmo formato da leitura do Anki (marcação automática das revisões do plano)
  const ankiEfetivo = useMemo(() => (cartoesAtivos ? Cartoes.porAula(mapaEfetivo, segAtual) : anki),
    [cartoesAtivos, vCartoes, mapaEfetivo, segAtual, anki, hoje]);
  ankiRef.current = ankiEfetivo;
  // reserva do dia: cartões que não pertencem às revisões planejadas nesta semana (essas já contam como itens)
  const reservaCartoes = useMemo(() => {
    if (!cartoesAtivos) return null;
    const cobertos = new Set();
    (regAtual ? regAtual.planejados : (sem0 ? sem0.itens : [])).forEach((p) => {
      if (p.tipo === "revisao") (mapaEfetivo[p.blocoId || String(p.id).split(":")[0]] || []).forEach((d) => cobertos.add(d)); });
    return Cartoes.previsaoMinutos(hoje, 7, (c) => !cobertos.has(c.nota.baralho));
  }, [cartoesAtivos, vCartoes, regAtual, sem0, mapaEfetivo, hoje]);
  const dias = useMemo(() => planoDosDias(sem0, cfg, escala, hoje, regAtual), [sem0, cfg, escala, hoje, regAtual, assinRoteiros]);
  // tempo diário de flashcards fora das revisões do plano, descontado da meta da semana: a média prevista para os
  // próximos 7 dias (múltiplo de 5 min), revista uma vez por semana, para a meta não mudar a cada resposta
  useEffect(() => {
    if (!pronto || !nuvemPronta || !cartoesAtivos || !reservaCartoes) return;
    const cc = cfgCartoes(cfg);
    if (cc.flashSemana === segAtual && cc.minutosForaDoPlano !== undefined) return;
    const media = Object.values(reservaCartoes).reduce((s, x) => s + x, 0) / 7, v = Math.round(media / 5) * 5;
    setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), minutosForaDoPlano: v, flashSemana: segAtual } }));
  }, [pronto, nuvemPronta, cartoesAtivos, reservaCartoes, segAtual]);
  const [estudo, setEstudo] = useState(null), [editando, setEditando] = useState(undefined);
  // baralhos sugeridos no editor de cartões: as aulas de hoje e da semana (baralho associado à aula ou área::tema)
  const sugestoesCartao = useMemo(() => {
    const vistos = new Set(), out = [];
    const add = (it) => {
      if (!it || !it.blocoId || it.tipo === "bonus" || vistos.has(it.blocoId)) return;
      vistos.add(it.blocoId);
      const deck = (mapaEfetivo[it.blocoId] || [])[0] || `${NOME_AREA[it.area] || "Geral"}::${it.tema}`;
      if (!out.some((x) => x.baralho === deck)) out.push({ rotulo: it.tema, baralho: deck });
    };
    const deHoje = (dias.find((d) => d.data === hoje) || {}).itens || [];
    const itensSem = sem0 ? sem0.itens : [];
    deHoje.forEach(add); itensSem.filter((i) => i.tipo === "aula").forEach(add); itensSem.forEach(add);
    return out.slice(0, 6);
  }, [dias, sem0, mapaEfetivo, hoje]);
  const estudar = useCallback((filtro, titulo) => setEstudo({ filtro, titulo }), []);

  // O registro da semana acompanha o plano: entra o que passou a caber, sai o que não está mais na semana
  // (o que já foi feito fica). Só depois que a virada terminou de fechar semanas e avançar o extensivo.
  const disputa = useRef({ ids: "", em: 0, ate: 0, n: 0 });
  const viradaPronta = !Object.keys(registro).some((k) => k < segAtual && !registro[k].fechada)
    && (!cfg.semanaBaseSeg || cfg.semanaBaseSeg >= segAtual);
  // com os flashcards do app, a semana nova só abre depois de revisto o tempo deles (senão a meta inicial mudaria logo)
  // (o motor de cartões sempre fica pronto, mesmo sem armazenamento; aí a previsão é zero e a semana abre do mesmo jeito)
  const flashEmDia = !cfgCartoes(cfg).ativo || cfgCartoes(cfg).flashSemana === segAtual;
  useEffect(() => {
    if (!pronto || !sem0 || !viradaPronta || !nuvemPronta) return;
    const s = registro[segAtual];
    if (!s) {
      if (!flashEmDia) return;
      // meta0: a meta como estava no começo da semana, para comparar com a final se ela mudar (escala, manter...)
      const planejados = sem0.itens.map(paraRegistro);
      setRegistro((r) => ({ ...r, [segAtual]: { planejados, feitos: [], fechada: false, auto: {}, manual: {}, dia: {},
        meta0: planejados.reduce((a, p) => a + (p.peso || 0), 0) } }));
      return;
    }
    const feitos = new Set(s.feitos), noPlano = new Set(sem0.itens.map((i) => i.id));
    let manter = s.planejados.filter((p) => feitos.has(p.id) || noPlano.has(p.id));
    // Um aparelho ainda na versão anterior devolve o que esta tira, sem parar. Só quando as mesmas remoções
    // voltam 3 vezes em 2 minutos (uma volta isolada é só a nuvem chegando atrasada) o app para de disputar
    // por 10 minutos, até o outro aparelho atualizar.
    const tirar = s.planejados.filter((p) => !manter.includes(p)).map((p) => p.id).sort().join();
    if (tirar) {
      const g = disputa.current, agora = Date.now();
      if (agora < g.ate) manter = s.planejados;
      else {
        if (tirar === g.ids && agora - g.em < 120000) g.n++; else { g.ids = tirar; g.em = agora; g.n = 1; }
        if (g.n > 3) { g.ate = agora + 10 * 60000; manter = s.planejados; }
      }
    }
    const tem = new Set(manter.map((p) => p.id));
    const novas = sem0.itens.filter((i) => !tem.has(i.id)).map(paraRegistro);
    if (!novas.length && manter.length === s.planejados.length) return;
    setRegistro((r) => ({ ...r, [segAtual]: { ...r[segAtual], planejados: [...manter, ...novas] } }));
  }, [pronto, sem0, registro, segAtual, viradaPronta, nuvemPronta, flashEmDia]);

  // origem: "manual" (toque do usuário) ou "auto" (leitura do Anki)
  const concluir = useCallback((item, origem = "manual") => {
    setRegistro((r) => {
      const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
      const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) };
      if (item.tipo === "revisao") {
        if (origem === "auto") { auto[item.id] = Date.now(); delete manual[item.id]; }
        else { manual[item.id] = { v: true }; delete auto[item.id]; }
      }
      if (s.feitos.includes(item.id)) return { ...r, [segAtual]: { ...s, auto, manual } };
      // marcar também degraus anteriores da mesma aula que estejam no checklist
      const antes = item.blocoId ? s.planejados
        .filter((p) => String(p.id).startsWith(item.blocoId + ":")
          && Number(String(p.id).split(":")[1]) < item.etapaItem && !s.feitos.includes(p.id))
        .map((p) => p.id) : [];
      // dia em que cada item foi feito: o plano de hoje desconta o que você já fez hoje
      const dia = { ...(s.dia || {}) }; [...antes, item.id].forEach((id) => { dia[id] = hoje; });
      return { ...r, [segAtual]: { ...s, auto, manual, dia, feitos: [...s.feitos, ...antes, item.id] } };
    });
    setAdiados((a) => { if (!a[item.id]) return a; const n = { ...a }; delete n[item.id]; return n; });
    if (item.tipo === "bonus") setBonus((bs) => bs.map((x) => x.id === item.id ? { ...x, feito: true } : x));
    else setBlocos((bs) => bs.map((b) => (b.id === item.blocoId ? avancarBloco(b, item.etapaItem, hoje) : b)));
  }, [segAtual, hoje]);

  // parte de um item dividido entre dias (aula maior que o tempo do dia): guarda os minutos feitos hoje; o item só
  // conta como feito (e dá os pontos) quando a última parte é concluída
  const concluirParte = useCallback((item) => {
    setRegistro((r) => {
      const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
      if (s.feitos.includes(item.id)) return r;
      const parcial = { ...(s.parcial || {}) }, p = { ...(parcial[item.id] || {}) };
      p[hoje] = (Number(p[hoje]) || 0) + Math.max(0, Math.round(item.minutos || 0));
      parcial[item.id] = p;
      return { ...r, [segAtual]: { ...s, parcial } };
    });
  }, [segAtual, hoje]);
  const desfazerPartes = useCallback((item) => {
    setRegistro((r) => {
      const s = r[segAtual]; if (!s || !s.parcial || !s.parcial[item.id]) return r;
      const parcial = { ...s.parcial }; delete parcial[item.id];
      return { ...r, [segAtual]: { ...s, parcial } };
    });
  }, [segAtual]);

  // modo: "pendencia" devolve ao checklist da semana; "remover" tira a meta desta semana
  const desfazer = useCallback((entrada, modo, origem = "manual") => {
    setRegistro((r) => {
      const s = r[segAtual]; if (!s) return r;
      const [bid, et] = String(entrada.id).split(":");
      const feitos = s.feitos.filter((x) => x !== entrada.id
        && !(et !== undefined && String(x).split(":")[0] === bid && Number(String(x).split(":")[1]) > Number(et)));
      const planejados = modo === "remover" ? s.planejados.filter((p) => p.id !== entrada.id) : s.planejados;
      const manter = modo === "remover" && s.manter ? s.manter.filter((x) => x !== entrada.id) : s.manter;
      const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) }, dia = { ...(s.dia || {}) };
      delete auto[entrada.id];
      Object.keys(dia).forEach((x) => { if (!feitos.includes(x)) delete dia[x]; });
      if (entrada.tipo === "revisao") {
        // desmarcação manual vale até haver revisão nova no Anki daquele baralho
        const st = (ankiRef.current || {})[String(entrada.id).split(":")[0]];
        if (origem === "manual") manual[entrada.id] = { v: false, rev: st ? st.rev : 0 }; else delete manual[entrada.id];
      }
      return { ...r, [segAtual]: { ...s, feitos, planejados, auto, manual, dia, ...(manter ? { manter } : {}) } };
    });
    if (modo === "remover") setExcluidos((e) => ({ ...e, [segAtual]: [...(e[segAtual] || []), entrada.id] }));
    if (entrada.tipo === "bonus") setBonus((bs) => bs.map((x) => x.id === entrada.id ? { ...x, feito: false } : x));
    else {
      const [blocoId, e] = String(entrada.id).split(":");
      const et = Number(e);
      setBlocos((bs) => bs.map((b) => (b.id === blocoId ? voltarBloco(b, et) : b)));
    }
  }, [segAtual]);

  // Painel da virada: registra na semana que fechou o que foi feito e ficou sem marcar.
  // Desfaz o adiamento que o fechamento aplicou e avança o tema com a data do último dia daquela semana.
  const pendentesDaVirada = useMemo(() => {
    const anterior = addDays(segAtual, -7);
    const k = Object.keys(registro).sort().find((x) => {
      const r = registro[x];
      // semanas fechadas antes desta versão (sem a marca) só entram se forem a imediatamente anterior
      return x < segAtual && r.fechada && (r.revisar === true || (r.revisar === undefined && x === anterior));
    });
    if (!k) return null;
    const r = registro[k], bl = Object.fromEntries(blocos.map((b) => [b.id, b])), bx = Object.fromEntries(bonus.map((b) => [b.id, b]));
    const aberto = (p) => {
      if (r.feitos.includes(p.id)) return false;
      if (p.tipo === "bonus") return !!bx[p.id] && !bx[p.id].feito;
      const [bid, e] = String(p.id).split(":");
      return !!bl[bid] && bl[bid].etapa <= Number(e);
    };
    return { k, itens: r.planejados.filter(aberto) };
  }, [registro, blocos, bonus, segAtual]);

  const fecharVirada = useCallback((k, ids) => {
    const r0 = atual.current.registro[k]; if (!r0) return;
    // marcar um degrau inclui os anteriores do mesmo tema que estavam na semana
    const todos = new Set(ids);
    ids.forEach((id) => { const [bid, e] = String(id).split(":");
      r0.planejados.forEach((p) => { const [pb, pe] = String(p.id).split(":");
        if (e !== undefined && pb === bid && Number(pe) < Number(e) && !r0.feitos.includes(p.id)) todos.add(p.id); }); });
    const lista = [...todos], quando = addDays(k, 6) < hoje ? addDays(k, 6) : hoje;
    setRegistro((r) => { const dia = { ...(r[k].dia || {}) }; lista.forEach((id) => { if (!dia[id]) dia[id] = quando; });
      return { ...r, [k]: { ...r[k], revisar: false, dia, feitos: [...new Set([...r[k].feitos, ...lista])] } }; });
    if (!lista.length) return;
    setAdiados((a) => { const n = { ...a };
      lista.forEach((id) => { if (n[id] > 1) n[id]--; else delete n[id]; }); return n; });
    setBonus((bs) => bs.map((x) => (todos.has(x.id) ? { ...x, feito: true } : x)));
    setBlocos((bs) => bs.map((b) => {
      const es = lista.filter((id) => String(id).split(":")[0] === b.id).map((id) => Number(String(id).split(":")[1]));
      return es.length ? avancarBloco(b, Math.max(...es), quando) : b;
    }));
  }, [hoje]);

  // se tudo da semana que fechou já foi resolvido (p. ex. em outro aparelho), o painel nem aparece
  useEffect(() => {
    if (pronto && pendentesDaVirada && !pendentesDaVirada.itens.length) fecharVirada(pendentesDaVirada.k, []);
  }, [pronto, pendentesDaVirada, fecharVirada]);
  const [viradaDepois, setViradaDepois] = useState(false);
  useEffect(() => { setViradaDepois(false); }, [segAtual]);

  // Escolha dos assuntos que ficam nesta semana (2ª etapa do painel da virada, ou aberta pelo checklist):
  // o que sobrou da semana passada e foi para depois, e o que dá para adiantar das duas semanas seguintes.
  const [manterAberto, setManterAberto] = useState(false);
  const candidatosManter = useMemo(() => {
    if (!regAtual) return { sobras: [], proximas: [], mantidos: [] };
    const ant = Object.keys(registro).filter((k) => k < segAtual).sort().pop(), ra = ant && registro[ant];
    const sobra = new Set(ra ? ra.planejados.filter((p) => !ra.feitos.includes(p.id)).map((p) => p.id) : []);
    const sobras = [], proximas = [], mantidos = [];
    plano.semanas.forEach((sm, i) => sm.itens.forEach((it) => {
      if (it.fixado) { mantidos.push(it); return; }
      if (i === 0 || !it.fixavel) return;
      if (sobra.has(it.id)) sobras.push(it); else if (i <= 2) proximas.push(it);
    }));
    return { sobras, proximas, mantidos };
  }, [plano, registro, segAtual, regAtual]);
  const salvarManter = useCallback((ids) => {
    setRegistro((r) => r[segAtual] ? { ...r, [segAtual]: { ...r[segAtual], manter: ids, manterPerguntado: true } } : r);
    setManterAberto(false);
  }, [segAtual]);
  const passoVirada = !!(pendentesDaVirada && pendentesDaVirada.itens.length);
  const perguntarManter = viradaPronta && !!regAtual && !regAtual.manterPerguntado
    && candidatosManter.sobras.length + candidatosManter.proximas.length > 0;

  // Mapa: correção do estado de um tema. Não conta pontos na semana, mas mantém checklist e adiadas coerentes.
  const recuar = useCallback((id) => {
    const b = atual.current.blocos.find((x) => x.id === id); if (!b || b.etapa === 0) return;
    const et = b.etapa - 1;
    const novos = atual.current.blocos.map((x) => (x.id === id ? voltarBloco(x, et) : x));
    atual.current.blocos = novos; setBlocos(novos);
    setRegistro((r) => { const s = r[segAtual]; if (!s) return r;
      const feitos = s.feitos.filter((x) => !(String(x).split(":")[0] === id && Number(String(x).split(":")[1]) >= et));
      return feitos.length === s.feitos.length ? r : { ...r, [segAtual]: { ...s, feitos } }; });
  }, [segAtual]);
  const avancar = useCallback((id) => {
    const b = atual.current.blocos.find((x) => x.id === id); if (!b || b.etapa >= CONCLUIDO) return;
    const novos = atual.current.blocos.map((x) => (x.id === id ? avancarBloco(x, x.etapa, hoje) : x));
    atual.current.blocos = novos; setBlocos(novos);
    setAdiados((a) => { const k = id + ":" + b.etapa; if (!a[k]) return a; const n = { ...a }; delete n[k]; return n; });
  }, [hoje]);

  // Escala do mês: marca um dia (pd, pn, fo, se ou "" para limpar). Marcar qualquer dia dá a escala daquele mês
  // como lançada: a partir daí os dias sem marca valem como dias comuns, sem o desconto de plantões esperados.
  const marcarDia = useCallback((data, marca) => setEscala((e) => {
    const n = { ...e };
    if (marca) n[data] = marca; else delete n[data];
    n[data.slice(0, 7)] = 1;
    return n;
  }), []);
  const confirmarMes = useCallback((mes, v) => setEscala((e) => { const n = { ...e }; if (v) n[mes] = 1; else delete n[mes]; return n; }), []);

  // registro de questões (id por semana e item, para que registrar de novo corrija em vez de duplicar)
  const registrarQuestoes = useCallback((id, rec) => setQuestoes((q) => {
    const n = { ...q };
    if (rec) n[id] = { ...rec, em: rec.em || hojeISO() }; else delete n[id];
    return n;
  }), []);

  // Troca de curso: o progresso do cronograma anterior vai para um backup (baixado na hora) e o novo começa do
  // zero na semana do início. Histórico semanal, escala, questões e ajustes continuam.
  const trocarCurso = useCallback((novo) => {
    const est = atual.current;
    baixar("estudos-backup-antes-da-troca.json", JSON.stringify({ versao: 9, exportadoEm: hojeISO(), ...est }, null, 2));
    ativarCurso(novo);
    // curso já começado: a semana atual é a que corresponde a hoje (as anteriores entram como vistas, como no
    // "Recalcular estado das semanas"; o Mapa corrige o que não foi visto)
    const base = sabado(novo.inicio), seg = sabado(hojeISO()), passos = Math.max(0, Math.floor(diffDays(base, seg) / 7));
    const c = { ...est.cfg, semanaAtual: semanaDepoisDe(ORDEM_SEMANAS[0] || 1, passos), semanaBaseSeg: passos ? seg : base,
      ankiMapa: {}, ankiLeitor: null, somenteAulas: [], pendentesForcados: [] };
    setCurso(novo); setCfg(c);
    setBlocos(seed(c, hojeISO())); setBonus(seedBonus());
    setAdiados({}); setBonusAdiado({}); setAnki({});
  }, []);

  // A semana do extensivo avança junto com o calendário, sem precisar editar nada.
  useEffect(() => {
    if (!pronto || !cfg.semanaBaseSeg) return;
    const passos = Math.floor(diffDays(cfg.semanaBaseSeg, segAtual) / 7);
    if (passos <= 0) return;
    const nova = semanaDepoisDe(cfg.semanaAtual, passos);
    setCfg((c) => ({ ...c, semanaAtual: nova, semanaBaseSeg: segAtual }));
  }, [pronto, segAtual, cfg.semanaAtual, cfg.semanaBaseSeg]);

  // Troca das aulas bônus da semana: as escolhidas saem para o fim da fila e entram
  // outras, do mesmo nível de estrelas enquanto houver.
  const marcarPerguntado = useCallback(() => setRegistro((r) => {
    const s = r[segAtual]; if (!s || s.bonusPerguntado) return r;
    return { ...r, [segAtual]: { ...s, bonusPerguntado: true } };
  }), [segAtual]);
  const trocarBonus = useCallback((ids) => {
    if (!ids.length) { marcarPerguntado(); return; }
    const volta = addDays(segAtual, 7 * Math.max(1, cfg.semanasAdiamentoBonus));
    setBonusAdiado((b) => { const n = { ...b }; ids.forEach((id) => { n[id] = volta; }); return n; });
    setRegistro((r) => {
      const s = r[segAtual]; if (!s) return r;
      return { ...r, [segAtual]: { ...s, bonusPerguntado: true,
        planejados: s.planejados.filter((p) => !ids.includes(p.id)),
        feitos: s.feitos.filter((x) => !ids.includes(x)) } };
    });
  }, [segAtual, cfg.semanasAdiamentoBonus, marcarPerguntado]);

  // leitura do Anki (só no aparelho em que ela foi ativada; as contagens chegam aos outros pela sincronização)
  const [ankiMsg, setAnkiMsg] = useState("");
  const [locAnki, setLocAnkiEstado] = useState(ankiLocal);
  const setLocAnki = useCallback((o) => { const n = { ...ankiLocal(), ...o }; salvarAnkiLocal(n); setLocAnkiEstado(n); }, []);
  const ankiEmCurso = useRef(null), ankiUltima = useRef({ fim: 0, assinatura: null, em: 0 });
  // opc.manual: tocou no botão (pode pedir permissão; passa a vez de leitura para este aparelho)
  // opc.arquivo: arquivo escolhido ou compartilhado
  const lerAnki = useCallback(async (opc = {}) => {
    const explicito = !!(opc.manual || opc.arquivo);
    // uma leitura por vez: a automática desiste; a pedida espera a que está em andamento
    while (ankiEmCurso.current) { if (!explicito) return false; await ankiEmCurso.current.catch(() => {}); }
    const tarefa = (async () => {
      const loc = ankiLocal(), fonte = opc.arquivo ? "arquivo" : fonteAnki(loc), cfg0 = atual.current.cfg;
      if (cfgCartoes(cfg0).ativo) {
        if (explicito) setAnkiMsg("Os flashcards do app estão ativos: a leitura do Anki está desligada. Para trazer cartões do Anki, use Cartões › Importar do Anki.");
        return false;
      }
      if (!loc.ativo && !opc.arquivo) return false;
      if (fonte === "arquivo" && !opc.arquivo) return false;   // arquivo: só quando você escolhe um
      if (!explicito && outroLeitor(cfg0)) return false;        // outro aparelho está lendo o Anki
      const u = ankiUltima.current;
      if (!explicito && Date.now() - u.fim < (fonte === "conectar" ? 60e3 : 5e3)) return false;
      try {
        let r, quando = Date.now(), origem = "AnkiConnect", parcial = false;
        if (fonte === "conectar") {
          const mapa = cfg0.ankiMapa || {};
          if (!Object.keys(mapa).some((k) => (mapa[k] || []).length)) { setAnkiMsg("Nenhum baralho associado ainda."); return false; }
          r = await Anki.ler(loc.url, mapa, Math.min(365, diffDays(sabado(hojeISO()), hojeISO()) + 1));
        } else {
          if (explicito) setAnkiMsg("Lendo a coleção do Anki…");
          // pasta sem mudança desde a última leitura (há menos de 10 min): nada a fazer
          const anterior = !explicito && Date.now() - u.em < 10 * 60e3 ? u.assinatura : null;
          const leitura = opc.arquivo ? await AnkiLocal.lerArquivo(opc.arquivo) : await AnkiLocal.lerPasta(!!opc.manual, anterior);
          if (leitura.inalterado) return false;
          const atualMapa = atual.current.cfg.ankiMapa || {};
          const tinhaMapa = Object.values(atualMapa).some((l) => (l || []).length);
          const res = await AnkiLocal.processar(leitura, (nomes) => (tinhaMapa ? atualMapa : associarAutomatico(atual.current.blocos, nomes)));
          parcial = !!leitura.parcial;
          // associação automática: só é gravada com a coleção inteira e com a nuvem já recebida (senão poderia
          // substituir, na sincronização, a associação ajustada em outro aparelho)
          const nuvemEmDia = Sync.emDia();
          if (!tinhaMapa && !parcial && nuvemEmDia) setCfg((c) => ({ ...c, ankiMapa: res.mapa }));
          setLocAnki({ ...(parcial ? {} : { baralhos: res.baralhos }), ...(opc.arquivo && !loc.ativo ? { ativo: true, fonte: "arquivo" } : {}) });
          if (leitura.assinatura) ankiUltima.current = { ...ankiUltima.current, assinatura: leitura.assinatura, em: Date.now() };
          r = res.contagens; quando = leitura.quando; origem = leitura.origem;
        }
        // leitura mais antiga (arquivo velho) não sobrescreve uma mais nova; data no futuro já gravada não vale
        const limite = Date.now() + 5 * 60e3, ant = atual.current.anki || {};
        const vale = (a, k) => !a[k] || !(a[k].em <= limite) || !(a[k].em > r[k].em);
        const chaves = Object.keys(r), novas = chaves.filter((k) => vale(ant, k));
        if (chaves.length && !novas.length) {
          const recente = Math.max(...chaves.map((k) => ant[k].em));
          setAnkiMsg(`Este arquivo é de ${horaCurta(quando)}, anterior à última leitura (${horaCurta(recente)}): nada mudou.`);
          return false;
        }
        setAnki((a) => { const n = { ...a }; Object.keys(r).forEach((k) => { if (vale(a, k)) n[k] = r[k]; }); return n; });
        // este aparelho passa a ser o da vez (automática: só se ninguém estava; pedida: sempre)
        const dono = atual.current.cfg.ankiLeitor;
        if (!dono || (explicito && dono.id !== idAparelho())) setCfg((c) => ({ ...c, ankiLeitor: { id: idAparelho(), nome: nomeAparelho() } }));
        setAnkiMsg(parcial
          ? `Pacote de baralho (.apkg): atualizadas só as ${novas.length} aulas dos baralhos dele. Para todas, exporte a coleção (.colpkg).`
          : `Última leitura (${origem}): ${horaCurta(quando)}.`);
        return true;
      } catch (e) {
        if (e.semPermissao && !opc.manual) setAnkiMsg(/Reconecte/.test(e.message) ? e.message : "Toque em “Ler do Anki” para atualizar as contagens.");
        else setAnkiMsg(e.name === "AbortError" ? "Leitura cancelada." : e.message);
        return false;
      } finally { ankiUltima.current = { ...ankiUltima.current, fim: Date.now() }; }
    })();
    ankiEmCurso.current = tarefa;
    try { return await tarefa; } finally { if (ankiEmCurso.current === tarefa) ankiEmCurso.current = null; }
  }, [setLocAnki]);
  useEffect(() => {
    if (!pronto) return;
    if (!/[?&]anki-compartilhado/.test(location.search)) lerAnki();   // aberto pelo compartilhamento: lê o arquivo recebido
    // AnkiConnect: a cada 5 min; pasta do AnkiDroid: ao abrir e ao voltar para o app (por exemplo, vindo do AnkiDroid)
    const t = setInterval(() => { if (document.visibilityState === "visible" && fonteAnki(ankiLocal()) === "conectar") lerAnki(); }, 5 * 60 * 1000);
    const v = () => { if (document.visibilityState === "visible") lerAnki(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [pronto, lerAnki]);
  // botão voltar (ver Voltar): sem nada aberto por cima, volta para a Semana; nunca sai do app
  useEffect(() => {
    try { history.scrollRestoration = "manual"; } catch { /* navegador antigo */ }
    const nivel = () => (history.state && history.state.voltarGuarda) || 0;
    let atualN = nivel();
    const repor = () => {
      if (nivel() >= GUARDAS_VOLTAR) return;
      for (let g = nivel() + 1; g <= GUARDAS_VOLTAR; g++) history.pushState({ voltarGuarda: g }, "");
      atualN = GUARDAS_VOLTAR;
    };
    const aoVoltar = () => {
      const n = nivel(), avancou = n > atualN; atualN = n;
      if (avancou) return;   // "avançar" do navegador para uma guarda: nada a fazer
      const t = Voltar.topo();
      if (t) t.fn();
      else { setAba("semana"); window.scrollTo(0, 0); }
    };
    // uma guarda já na abertura: o Chrome pode pulá-la (ainda sem toque), mas não custa
    if (nivel() === 0) { history.pushState({ voltarGuarda: 1 }, ""); atualN = 1; }
    window.addEventListener("pointerdown", repor, true); window.addEventListener("keydown", repor, true);
    window.addEventListener("popstate", aoVoltar);
    return () => { window.removeEventListener("pointerdown", repor, true); window.removeEventListener("keydown", repor, true); window.removeEventListener("popstate", aoVoltar); };
  }, []);
  // link da chave dos lotes do Claude (#chave-lotes=…): a chave fica na configuração (vale para todos os aparelhos)
  // e sai do endereço; o trecho depois do # não vai para o servidor
  useEffect(() => {
    if (!pronto) return;
    const m = location.hash.match(/chave-lotes=([\w-]{16,})/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    setCfg((c) => ({ ...c, cartoes: { ...((c && c.cartoes) || {}), chaveLotes: m[1] } }));
    setAba("cartoes");
  }, [pronto]);
  // arquivo compartilhado com o app (AnkiDroid › Exportar › compartilhar): o service worker o guarda e abre o app
  useEffect(() => {
    if (!pronto || !/[?&]anki-compartilhado/.test(location.search)) return;
    history.replaceState(null, "", location.pathname);
    (async () => {
      try {
        const c = await caches.open("anki-compartilhado"), r = await c.match("./arquivo");
        if (!r) return;
        const f = new File([await r.blob()], decodeURIComponent(r.headers.get("x-nome") || "anki"),
          { lastModified: Number(r.headers.get("x-data")) || Date.now() });
        await c.delete("./arquivo");
        setAba("semana"); lerAnki({ arquivo: f, manual: true });
      } catch (e) { setAnkiMsg(e.message); }
    })();
  }, [pronto, lerAnki]);

  // Mantém as revisões de flashcards de acordo com o Anki, nos dois sentidos:
  //  - marca quando o baralho zerou e houve revisão desde sábado;
  //  - desmarca (volta às pendências) se uma leitura posterior mostrar cartões vencidos de novo.
  // O que você marcou ou desmarcou à mão nesta semana prevalece sobre a leitura automática.
  const ankiVisto = useRef(new Set());
  useEffect(() => {
    if (!pronto || !cfg.ankiAuto || !sem0) return;
    const s = registro[segAtual]; if (!s) return;
    const inicio = parse(segAtual).getTime();
    const feitosSem = new Set(s.feitos || []), auto = s.auto || {}, manual = s.manual || {};
    sem0.itens.forEach((it) => {
      if (it.tipo !== "revisao" || feitosSem.has(it.id)) return;
      const st = ankiEfetivo[it.blocoId], chave = it.id + ":m:" + (st && st.em), m = manual[it.id];
      if (!st || ankiVisto.current.has(chave)) return;
      if (m && m.v === false && !(st.rev > (m.rev || 0))) return;   // desmarcado à mão e sem revisão nova
      if (st.em >= inicio && st.total > 0 && st.pend === 0 && st.rev > 0) { ankiVisto.current.add(chave); concluir(it, "auto"); }
    });
    s.planejados.forEach((p) => {
      if (p.tipo !== "revisao" || !feitosSem.has(p.id) || !auto[p.id] || (manual[p.id] && manual[p.id].v === true)) return;
      const st = ankiEfetivo[String(p.id).split(":")[0]], chave = p.id + ":d:" + (st && st.em);
      if (!st || ankiVisto.current.has(chave)) return;
      if (st.em > auto[p.id] && st.pend > 0) { ankiVisto.current.add(chave); desfazer(p, "pendencia", "auto"); }
    });
  }, [pronto, ankiEfetivo, sem0, registro, segAtual, cfg.ankiAuto, concluir, desfazer]);

  if (!pronto) return <div style={{ padding: 24, fontFamily: SANS, color: C.ink2 }}>Carregando…</div>;

  // ordem pelo uso: o dia a dia (Semana, Cartões), o planejamento (Plano), o acompanhamento (Mapa, Bônus) e os ajustes
  const abas = [["semana", "Semana"], ["cartoes", "Cartões"], ["plano", "Plano"], ["mapa", "Mapa"], ["bonus", "Bônus"], ["dados", "Dados"]];

  return (
    <div style={{ fontFamily: SANS, background: C.base, color: C.ink, minHeight: "100vh" }}>
      {temAtualizacao && (
        <div style={{ background: C.acentoSuave, borderBottom: `1px solid ${C.acento}`, padding: "10px 14px",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ fontSize: 13, color: C.ink }}>Nova versão disponível.</span>
          <button onClick={() => Atualizador.aplicar()} style={{ background: C.acento, color: C.base, border: "none",
            padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: SANS }}>Atualizar</button>
        </div>
      )}
      {manterAberto || (!viradaDepois && !passoVirada && perguntarManter)
        ? <PainelManter seg={segAtual} sem={sem0} candidatos={candidatosManter} salvar={salvarManter}
            depois={() => { if (manterAberto) setManterAberto(false); else setViradaDepois(true); }} />
        : !viradaDepois && passoVirada && (
          <PainelVirada k={pendentesDaVirada.k} itens={pendentesDaVirada.itens} fechar={fecharVirada}
            depois={() => setViradaDepois(true)} />)}
      {aba === "semana"
        ? <Cabecalho plano={plano} cfg={cfg} blocos={blocos} hoje={hoje} registro={registro} segAtual={segAtual} sync={sync} curso={curso} />
        : <CabecalhoCompacto titulo={(abas.find(([k]) => k === aba) || [])[1]} cfg={cfg} registro={registro} segAtual={segAtual} sync={sync} curso={curso} />}
      <div style={{ padding: "0 14px calc(150px + env(safe-area-inset-bottom))" }}>
        {aba === "semana" && <Semana plano={plano} cfg={cfg} registro={registro} segAtual={segAtual} concluir={concluir}
          desfazer={desfazer} partes={{ concluir: concluirParte, desfazer: desfazerPartes }} anki={ankiEfetivo} trocarBonus={trocarBonus} manterBonus={marcarPerguntado} bonusAdiado={bonusAdiado}
          abrirManter={regAtual ? () => setManterAberto(true) : null} dias={dias} hoje={hoje}
          questoes={questoes} registrarQuestoes={registrarQuestoes} irParaEscala={() => setAba("plano")} setCfg={setCfg} roteiros={roteiros.lista}
          flash={cartoesAtivos ? { estudar: () => estudar(null, "Todos os baralhos") } : null}
          leitorAnki={!cartoesAtivos && locAnki.ativo ? { fonte: fonteAnki(locAnki), msg: ankiMsg, ler: lerAnki, dono: (outroLeitor(cfg) || {}).nome } : null} />}
        {aba === "plano" && <PlanoSemanal plano={plano} segAtual={segAtual} cfg={cfg} escala={escala} hoje={hoje}
          marcarDia={marcarDia} confirmarMes={confirmarMes} irParaDados={() => setAba("dados")} />}
        {aba === "cartoes" && <PainelCartoes cfg={cfg} setCfg={setCfg} estudar={estudar} editar={(n) => setEditando(n)} blocos={blocos} />}
        <AvaliacoesAuto cfg={cfg} />
        {aba === "bonus" && <Bonus bonus={bonus} cfg={cfg} setCfg={setCfg}
          toggle={(id) => setBonus((bs) => bs.map((x) => x.id === id ? { ...x, feito: !x.feito } : x))} />}
        {aba === "mapa" && <Mapa blocos={blocos} recuar={recuar} avancar={avancar} cfg={cfg} adiados={adiados}
          questoes={questoes} registrarQuestoes={registrarQuestoes} />}
        {aba === "dados" && <Dados estado={atual.current} aplicarEstado={aplicarEstado} setCfg={setCfg} setBlocos={setBlocos}
          setAdiados={setAdiados} plano={plano} hoje={hoje} sync={sync} lerAnki={lerAnki} ankiMsg={ankiMsg}
          locAnki={cartoesAtivos ? { ...locAnki, baralhos: baralhosApp } : locAnki} setLocAnki={setLocAnki} trocarCurso={trocarCurso} roteiros={roteiros} />}
      </div>
      {estudo && <TelaEstudo filtro={estudo.filtro} titulo={estudo.titulo} fechar={() => setEstudo(null)} editar={(n) => setEditando(n)} />}
      {editando !== undefined && <EditorNota key={editando ? editando.id : "nova"} nota={editando} fechar={() => setEditando(undefined)}
        sugestoes={sugestoesCartao} />}
      {/* atalho para criar flashcards de qualquer aba */}
      {!estudo && editando === undefined && aba !== "dados" && aba !== "mapa" && <button aria-label="Novo flashcard" onClick={() => setEditando(null)}
        tabIndex={fabOculto ? -1 : 0} aria-hidden={fabOculto || undefined}
        style={{ position: "fixed", right: 16, bottom: "calc(76px + env(safe-area-inset-bottom))", zIndex: 25, width: 52, height: 52, borderRadius: 26, border: "none", cursor: "pointer",
          background: C.acento, color: C.noite, fontSize: 30, lineHeight: 1, fontFamily: SANS, boxShadow: "0 4px 14px rgba(0,0,0,0.32)",
          transition: "transform .2s, opacity .2s", transform: fabOculto ? "translateY(90px)" : "none", opacity: fabOculto ? 0 : 1,
          pointerEvents: fabOculto ? "none" : "auto" }}>+</button>}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, display: "flex", background: C.surface, borderTop: `1px solid ${C.line}`, zIndex: 20,
        paddingBottom: "env(safe-area-inset-bottom)" }}>
        {abas.map(([k, l]) => (
          <button key={k} onClick={() => { setAba(k); window.scrollTo(0, 0); }} aria-current={aba === k ? "page" : undefined} style={{
            flex: 1, minHeight: 58, padding: "7px 2px 8px", border: "none", background: "none", fontFamily: SANS, fontSize: 12,
            cursor: "pointer", color: aba === k ? C.acento : C.ink2, fontWeight: aba === k ? 650 : 450, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 3,
            borderTop: aba === k ? `2px solid ${C.acento}` : "2px solid transparent", marginTop: -1 }}><IconeAba k={k} />{l}</button>
        ))}
      </nav>
    </div>
  );
}
