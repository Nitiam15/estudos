/* ---------- avaliações dos cartões (👍 bem feito / 👎 mal feito) ----------
   Opcionais, cartão a cartão, sempre à mão na revisão. Ficam na nota (sincronizam entre os aparelhos) e saem num
   relatório para colar na conversa de flashcards, que as analisa e leva em conta nos cartões novos. */
const MOTIVOS_RUIM = ["Errado ou impreciso", "Confuso ou ambíguo", "Resposta longa demais", "Pergunta vaga",
  "Muito fácil ou óbvio", "Repetido", "Fora do que cai na prova", "Imagem ruim ou faltando", "Formatação ruim"];
const textoCurto = (h, max = 300) => { const t = semHtml(String(h || "").replace(/<img[^>]*src=["']?([^"'>\s]+)[^>]*>/gi, " [imagem: $1] ")).replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t; };
function avaliacoes(todas = false) {
  return [...Cartoes.notas.values()].filter((n) => n.feedback && (todas || !n.feedback.enviadoEm) && (!n.apagada || n.feedback.nota === "ruim"))
    .sort((a, b) => (a.feedback.nota === b.feedback.nota ? a.feedback.em - b.feedback.em : a.feedback.nota === "ruim" ? -1 : 1));
}
function relatorioAvaliacoes(lista, hoje = new Date()) {
  const ruins = lista.filter((n) => n.feedback.nota === "ruim").length;
  const cab = [`AVALIAÇÕES DOS FLASHCARDS — app Planejamento de Estudos, ${hoje.toLocaleDateString("pt-BR")}`,
    "Para a conversa de flashcards: registrar em claude/avaliacoes-dos-cartoes.md e seguir o protocolo de lá",
    "(corrigir ou retirar os mal feitos e reenviar o lote; usar os bem feitos como modelo nos cartões novos).",
    `${lista.length} avaliações: ${ruins} mal feitos, ${lista.length - ruins} bem feitos.`, ""];
  const itens = lista.map((n) => {
    const f = n.feedback, lote = (n.origem || "").startsWith("lote:") ? n.origem.slice(5) : null;
    const id = lote ? `lote ${lote} · guid ${n.id.replace(/^g_/, "")}` : `cartão próprio (fora dos lotes) · nota ${n.id}`;
    const l = [`${f.nota === "ruim" ? "👎 MAL FEITO" : "👍 BEM FEITO"} · ${id}${f.nota === "ruim" ? ` · ${f.ocultar ? "oculto no app" : "continua no estudo"}` : ""}${f.corrigido ? " · já reenviado corrigido" : ""}`,
      `Baralho: ${n.baralho || "—"}`];
    if (f.motivos && f.motivos.length) l.push(`Motivos: ${f.motivos.join("; ")}`);
    if (f.comentario) l.push(`Comentário: ${f.comentario}`);
    l.push(`Frente: ${textoCurto((n.campos || [])[0])}`, `Verso: ${textoCurto((n.campos || [])[1])}`);
    return l.join("\n");
  });
  return cab.join("\n") + itens.join("\n\n") + "\n";
}

// Relatório completo das avaliações para o Claude: o app grava em avaliacoes_claude/{uid} no Firestore, cifrado com a
// chave dos lotes (o documento é de leitura pública, mas só abre com a chave). Uma automação do GitHub copia esse
// documento para o ramo "avaliacoes" do repositório do app, que a conversa de flashcards lê antes de criar ou revisar
// cartões. Basta estar logado e com a chave dos lotes: vale em qualquer aparelho, sem token.
const AVALIACOES_LIMITE = 900000;              // o Firestore aceita até 1 MiB por documento
const AvaliacoesNuvem = {
  estado: { quando: Number(lsGet("estudos:avaliacoes-quando") || 0), erro: "", enviando: false }, _ouvintes: new Set(),
  on(f) { this._ouvintes.add(f); return () => this._ouvintes.delete(f); },
  _set(o) { this.estado = { ...this.estado, ...o }; this._ouvintes.forEach((f) => f(this.estado)); },
  assinatura(lista) {
    return fnv(JSON.stringify(lista.map((n) => { const f = n.feedback;
      return [n.id, f.nota, f.motivos || [], f.comentario || "", !!f.ocultar, !!f.corrigido, hashConteudo(n), !!n.apagada]; }))).toString(36);
  },
  // com textos = false vai só a identificação (lote e GUID), se o relatório completo não couber no documento
  corpo(lista, textos = true) {
    return { formato: "avaliacoes-estudos", versao: 1, atualizadoEm: new Date().toISOString(), total: lista.length,
      avaliacoes: lista.map((n) => { const f = n.feedback, lote = (n.origem || "").startsWith("lote:") ? n.origem.slice(5) : null;
        const editado = !!(n.loteHash && hashConteudo(n) !== n.loteHash), tam = !lote || editado ? 1500 : 600;
        return { lote, guid: lote ? n.id.replace(/^g_/, "") : null, nota: n.id, baralho: n.baralho || "", avaliacao: f.nota === "ruim" ? "mal feito" : "bem feito",
          motivos: f.motivos || [], comentario: f.comentario || "", ocultar: !!f.ocultar, corrigido: !!f.corrigido, apagada: !!n.apagada, editado,
          em: new Date(f.em || 0).toISOString(), ...(textos ? { frente: textoCurto((n.campos || [])[0], tam), verso: textoCurto((n.campos || [])[1], tam) } : {}) }; }) };
  },
  async enviar(chave) {
    if (!CartoesSync.pronto()) throw new Error("entre na sua conta (Ajustes › Sincronização)");
    if (!chave) throw new Error("falta a chave dos lotes");
    const lista = avaliacoes(true);
    let bin = await Lotes.cifrar(this.corpo(lista), chave);
    if (bin.length > AVALIACOES_LIMITE) bin = await Lotes.cifrar(this.corpo(lista, false), chave);
    if (bin.length > AVALIACOES_LIMITE) throw new Error("relatório grande demais para a nuvem; use Copiar");
    const F = Sync._fb;
    const gravar = F.setDoc(F.doc(Sync._db, "avaliacoes_claude", Sync.user.uid),
      { dados: F.Bytes.fromUint8Array(bin), total: lista.length, atualizadoEm: F.serverTimestamp() });
    // sem internet a gravação fica na fila do Firestore e vai sozinha depois; aqui só não espera por ela
    let relogio;
    try {
      await Promise.race([gravar, new Promise((_, rej) => { relogio = setTimeout(() => rej(new Error("sem conexão; vai quando a internet voltar")), 20000); })]);
    } catch (e) {
      if (e && e.code === "permission-denied") throw new Error("o Firestore recusou: cole as regras novas do LEIA-ME no console do Firebase");
      throw e;
    } finally { clearTimeout(relogio); }
    return lista;
  },
  async sincronizar(chave) {
    if (this.estado.enviando) return false;
    this._set({ enviando: true, erro: "" });
    try {
      const lista = await this.enviar(chave), agora = Date.now();
      lsSet("estudos:avaliacoes-assinatura", this.assinatura(lista)); lsSet("estudos:avaliacoes-quando", String(agora));
      const marcar = lista.filter((n) => !n.feedback.enviadoEm).map((n) => ({ ...n, feedback: { ...n.feedback, enviadoEm: agora } }));
      if (marcar.length) await Cartoes.salvarNotas(marcar);
      this._set({ enviando: false, quando: agora });
      return true;
    } catch (e) { this._set({ enviando: false, erro: e.message || String(e) }); return false; }
  },
};
// sempre montado no app: avaliação nova ou desfeita → relatório regravado na nuvem (agrupa por 15 s)
function AvaliacoesAuto({ cfg }) {
  const v = useCartoes(), { user } = useSync(), chave = cfgCartoes(cfg).chaveLotes, [tique, setTique] = useState(0);
  // sem rede ou com erro, tenta de novo quando a conexão volta ou o app reabre
  useEffect(() => {
    const f = () => { if (document.visibilityState !== "hidden") setTique((x) => x + 1); };
    window.addEventListener("online", f); document.addEventListener("visibilitychange", f);
    return () => { window.removeEventListener("online", f); document.removeEventListener("visibilitychange", f); };
  }, []);
  const uid = user && user.uid;
  useEffect(() => {
    if (!Cartoes.pronto || !uid || !chave || !navigator.onLine) return;
    const lista = avaliacoes(true);
    if (AvaliacoesNuvem.assinatura(lista) === (lsGet("estudos:avaliacoes-assinatura") || AvaliacoesNuvem.assinatura([]))) return;
    const id = setTimeout(() => AvaliacoesNuvem.sincronizar(chave), 15000);
    return () => clearTimeout(id);
  }, [v, chave, uid, tique]);
  return null;
}

// 👎: motivos (opcionais), comentário e ocultar o cartão
function AvaliacaoRuim({ nota: alvo, fechar, salvo }) {
  useVoltar(true, fechar);
  const f0 = alvo.feedback && alvo.feedback.nota === "ruim" ? alvo.feedback : null;
  const [motivos, setMotivos] = useState(f0 ? f0.motivos || [] : []), [comentario, setComentario] = useState(f0 ? f0.comentario || "" : "");
  const [ocultar, setOcultar] = useState(f0 ? !!f0.ocultar : true), [ocupado, setOcupado] = useState(false);
  const alternar = (m) => setMotivos((l) => (l.includes(m) ? l.filter((x) => x !== m) : [...l, m]));
  const salvar = async () => {
    setOcupado(true);
    await Cartoes.avaliar(alvo, { nota: "ruim", motivos, comentario: comentario.trim(), ocultar }, ocultar);
    salvo(ocultar);
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Cartão mal feito" style={{ position: "fixed", inset: 0, zIndex: 75, background: C.veu, display: "flex", alignItems: "flex-end" }}
      onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}>
      <div style={{ background: C.surface, width: "100%", maxHeight: "85vh", overflowY: "auto", borderRadius: "14px 14px 0 0", padding: "14px 14px 20px", borderTop: `1px solid ${C.line}` }}>
        <div style={{ fontFamily: SERIF, fontSize: 18 }}>O que está ruim neste cartão?</div>
        <div style={nota(4)}>Tudo opcional. Vai para a conversa de flashcards, que corrige o cartão e evita o mesmo erro nos próximos.</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {MOTIVOS_RUIM.map((m) => <button key={m} aria-pressed={motivos.includes(m)} onClick={() => alternar(m)}
            style={{ ...BOTAO2, padding: "6px 10px", fontSize: 12.5, borderColor: motivos.includes(m) ? C.red : C.line, color: motivos.includes(m) ? C.red : C.ink2,
              background: motivos.includes(m) ? "rgba(232,160,151,0.10)" : "transparent" }}>{m}</button>)}
        </div>
        <textarea aria-label="Comentário" value={comentario} onChange={(e) => setComentario(e.target.value)} rows={3}
          placeholder="Comentário (opcional): o que está errado, o que faltou, como deveria ser…" style={{ ...CAMPO, width: "100%", marginTop: 10, resize: "vertical", fontFamily: SANS }} />
        <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, fontSize: 13.5 }}>
          <input type="checkbox" checked={ocultar} onChange={(e) => setOcultar(e.target.checked)} /> Não mostrar mais este cartão
        </label>
        <div style={nota(2)}>Ele volta sozinho se o Claude mandar uma versão corrigida. Dá para desfazer em Cartões › Avaliações.</div>
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button style={{ ...BOTAO2, flex: 1 }} onClick={fechar}>Cancelar</button>
          <button disabled={ocupado} style={{ ...BOTAO, flex: 2 }} onClick={salvar}>Salvar avaliação</button>
        </div>
      </div>
    </div>
  );
}

// avaliações ainda não mandadas ao Claude: copiar (para colar na conversa) ou compartilhar; lista com desfazer
function AvaliacoesClaude({ cfg }) {
  useCartoes();
  const { user } = useSync(), chave = cfgCartoes(cfg).chaveLotes;
  const [msg, setMsg] = useState(""), [ver, setVer] = useState(false), [relatorio, setRelatorio] = useState(false);
  const [auto, setAuto] = useState(AvaliacoesNuvem.estado);
  useEffect(() => AvaliacoesNuvem.on(setAuto), []);
  const ligado = !!(user && chave);
  const novas = avaliacoes(false), todas = avaliacoes(true);
  if (!todas.length) return null;
  const ruins = novas.filter((n) => n.feedback.nota === "ruim").length;
  const marcarEnviadas = async (lista) => {
    const agora = Date.now();
    await Cartoes.salvarNotas(lista.filter((n) => !n.feedback.enviadoEm).map((n) => ({ ...n, feedback: { ...n.feedback, enviadoEm: agora } })));
  };
  const copiar = async (lista) => {
    const t = relatorioAvaliacoes(lista);
    try { await navigator.clipboard.writeText(t); }
    catch { baixar("avaliacoes-flashcards.txt", t); setMsg("Não deu para copiar: o relatório foi baixado como arquivo. Anexe-o na conversa de flashcards."); await marcarEnviadas(lista); return; }
    await marcarEnviadas(lista);
    setMsg(`${lista.length} avaliações copiadas. Cole na conversa de flashcards do projeto.`);
  };
  const compartilhar = async (lista) => {
    const t = relatorioAvaliacoes(lista);
    try {
      const arq = new File([t], "avaliacoes-flashcards.txt", { type: "text/plain" });
      if (navigator.canShare && navigator.canShare({ files: [arq] })) await navigator.share({ files: [arq], title: "Avaliações dos flashcards" });
      else baixar("avaliacoes-flashcards.txt", t);
      await marcarEnviadas(lista); setMsg("Relatório pronto. Anexe-o na conversa de flashcards do projeto.");
    } catch (e) { if (e && e.name !== "AbortError") setMsg("Não foi possível compartilhar: " + (e.message || e)); }
  };
  const desfazer = async (n) => { await Cartoes.avaliar(n, null, n.feedback.nota === "ruim" && n.feedback.ocultar ? false : undefined); };
  return (
    <div style={{ ...CARTAO, marginBottom: 10 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
        <span style={{ fontFamily: SERIF, fontSize: 16 }}>Avaliações para o Claude</span>
        <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", fontFamily: SANS }} onClick={() => setVer(!ver)}>
          {ver ? "fechar" : `ver todas (${todas.length})`}</button>
      </div>
      {ligado && <div style={{ ...nota(4), color: auto.erro ? C.red : C.ink2 }}>
        {auto.erro ? <>Envio ao Claude falhou: {auto.erro}.{" "}
          <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }}
            onClick={() => AvaliacoesNuvem.sincronizar(chave)}>tentar de novo</button></>
          : auto.enviando ? "Enviando o relatório ao Claude…"
          : auto.quando ? `O Claude recebe sozinho · relatório atualizado em ${new Date(auto.quando).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`
          : "O Claude recebe sozinho · o relatório vai em alguns segundos"}</div>}
      {!ligado && novas.length ? <>
        <div style={nota(4)}>{novas.length} ainda não enviadas: {ruins} 👎 e {novas.length - ruins} 👍.
          {!user ? " Entrando na sua conta, o Claude passa a receber sozinho." : " Com a chave dos lotes, o Claude passa a receber sozinho."}</div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button style={{ ...BOTAO, flex: 1 }} onClick={() => copiar(novas)}>Copiar para o Claude</button>
          <button style={{ ...BOTAO2, flex: 1 }} onClick={() => compartilhar(novas)}>Compartilhar arquivo</button>
        </div>
      </> : !ligado ? <div style={nota(4)}>Todas as avaliações já foram enviadas.{" "}
        <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }} onClick={() => copiar(todas)}>Copiar todas de novo</button></div> : null}
      <div style={{ display: "flex", gap: 14, marginTop: 8 }}>
        <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }}
          onClick={() => setRelatorio(!relatorio)}>{relatorio ? "esconder o relatório" : "ver o relatório completo"}</button>
        {ligado && <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }}
          onClick={() => copiar(todas)}>copiar</button>}
      </div>
      {relatorio && <pre aria-label="Relatório de avaliações" style={{ whiteSpace: "pre-wrap", fontSize: 11.5, lineHeight: 1.45, color: C.ink2, background: C.noite,
        border: `1px solid ${C.line}`, borderRadius: 8, padding: 10, marginTop: 8, maxHeight: 320, overflowY: "auto", fontFamily: SANS }}>{relatorioAvaliacoes(todas)}</pre>}
      {msg && <div style={{ ...nota(8), color: C.acento }}>{msg}</div>}
      {ver && <div style={{ marginTop: 10 }}>
        {todas.map((n) => (
          <div key={n.id} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "7px 0", borderTop: `1px solid ${C.line}` }}>
            <span aria-hidden="true">{n.feedback.nota === "ruim" ? "👎" : "👍"}</span>
            <div style={{ flex: 1, minWidth: 0, fontSize: 12.5 }}>
              <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{textoCurto((n.campos || [])[0], 120)}</div>
              <div style={{ color: C.ink3, fontSize: 11.5 }}>{n.baralho}{n.feedback.nota === "ruim" && n.feedback.ocultar && !n.feedback.corrigido ? " · oculto" : ""}
                {n.feedback.corrigido ? " · voltou corrigido" : ""}{n.feedback.enviadoEm ? " · enviada" : ""}</div>
            </div>
            <button style={{ border: "none", background: "none", color: C.ink2, fontSize: 12, cursor: "pointer", fontFamily: SANS }} onClick={() => desfazer(n)}
              aria-label="Desfazer avaliação">desfazer</button>
          </div>))}
      </div>}
    </div>
  );
}

// arquivo de "Exportar cartões" (restaurável em Ajustes)
const exportarCartoes = (nome = "cartoes-backup.json") => baixar(nome, JSON.stringify({ versao: 1, exportadoEm: hojeISO(),
  modelos: [...Cartoes.modelos.values()], notas: [...Cartoes.notas.values()], revisoes: Object.fromEntries(Cartoes.revisoes) }));
// baralhos dos cartões do app, para a associação aula → baralho
const baralhosDoApp = () => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho).filter(Boolean))];
// baralhos dos lotes do Claude → identificadores de baralho tirados dos GUIDs (mc-<baralho>-NNN), para o mapa de aulas
const slugsDosBaralhos = () => {
  const m = new Map();
  Cartoes.notas.forEach((n) => {
    if (n.apagada || !String(n.origem || "").startsWith("lote:")) return;
    const x = /^g_mc-(.+)-\d+$/.exec(n.id);
    if (x) { if (!m.has(n.baralho)) m.set(n.baralho, new Set()); m.get(n.baralho).add(x[1]); }
  });
  return m;
};
// cards antigos agrupados pelo baralho principal (o primeiro nível), do maior para o menor
const gruposAntigos = (lista) => {
  const g = new Map();
  lista.forEach((n) => { const k = String(n.baralho || "Sem baralho").split("::")[0] || "Sem baralho"; g.set(k, (g.get(k) || 0) + 1); });
  return [...g].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"));
};

// lotes do Claude pendentes (nada aparece sem a chave ou sem lote novo)
function LotesClaude({ cfg, setCfg, concluido, blocos = [] }) {
  useCartoes();
  const cc = cfgCartoes(cfg), chave = cc.chaveLotes || "";
  const [lista, setLista] = useState(null), [msg, setMsg] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const [fora, setFora] = useState(() => new Set());   // grupos de cards antigos que ficam (desmarcados)
  const [verLotes, setVerLotes] = useState(false);     // lista dos lotes aberta (com 2 ou mais, ela começa recolhida)
  useEffect(() => {
    if (!chave || !navigator.onLine) return;
    let vivo = true;
    Lotes.indice(chave).then((l) => { if (vivo) { setLista(l); setErro(""); } }).catch((e) => { if (vivo) setErro(e.message || String(e)); });
    return () => { vivo = false; };
  }, [chave]);
  if (!chave) return null;
  const pend = lista ? Lotes.pendentes(lista, cc.lotes) : [];
  const antigos = Cartoes.pronto ? Cartoes.antigos() : [], grupos = gruposAntigos(antigos);
  const temLotes = Object.keys(cc.lotes || {}).length > 0 || pend.length > 0;
  // a pergunta sai depois de respondida (retirar ou manter); volta por Ajustes › Rever os cards antigos
  const mostrarAntigos = temLotes && antigos.length > 0 && !cc.antigosDecididos;
  if (!erro && !pend.length && !msg && !mostrarAntigos) return null;
  const escolhidos = antigos.filter((n) => !fora.has(String(n.baralho || "Sem baralho").split("::")[0] || "Sem baralho"));
  // depois de importar ou retirar: os flashcards do app passam a valer no plano e cada aula aponta para os baralhos que existem aqui
  const refazerAssociacao = (decidiu) => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ativo: true, ...(decidiu ? { antigosDecididos: true } : {}) },
    ankiMapa: remapearBaralhos(c.ankiMapa || {}, blocos, baralhosDoApp(), slugsDosBaralhos()) }));
  const retirar = async () => {
    // relido na hora: uma nota que a importação acabou de transformar em cartão de lote (mesmo id) não é mais antiga
    const ids = new Set(escolhidos.map((n) => n.id)), alvo = Cartoes.antigos().filter((n) => ids.has(n.id));
    if (!alvo.length) return "";
    exportarCartoes("cartoes-antes-de-retirar-os-antigos.json");
    const r = await Cartoes.retirarAntigos(alvo, setMsg);
    return ` ${r.n} cards antigos retirados (backup baixado; dá para desfazer em Cartões › Ajustes).`;
  };
  const importar = async (alvo, substituir = false) => {
    setOcupado(true); setErro("");
    let tot = { notas: 0, novas: 0, atualizadas: 0, removidas: 0, imagens: 0, imagensIguais: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
    try {
      for (const l of alvo) {
        const r = await Lotes.importar(l, chave, setMsg);
        Object.keys(tot).forEach((k) => { tot[k] += r[k]; });
        setCfg((c) => { const x = cfgCartoes(c); return { ...c, cartoes: { ...x, lotes: { ...(x.lotes || {}), [l.id]: l.hash } } }; });
      }
      const ret = substituir ? await retirar() : "";
      refazerAssociacao(substituir);
      const n = (x) => x.toLocaleString("pt-BR");
      setMsg(`Importado: ${n(tot.notas)} notas (${n(tot.novas)} novas, ${n(tot.atualizadas)} atualizadas${tot.removidas ? `, ${n(tot.removidas)} retiradas` : ""}), `
        + `${n(tot.imagens)} ${tot.imagens === 1 ? "imagem baixada" : "imagens baixadas"}${tot.imagensIguais ? ` (${n(tot.imagensIguais)} já estavam no aparelho)` : ""}.`
        + (tot.editadas ? ` ${tot.editadas} editados por você mantidos (a versão nova do Claude fica no editor).` : "")
        + (tot.corrigidas ? ` ${tot.corrigidas} que você marcou como mal feitos voltaram corrigidos.` : "")
        + (tot.apagadasVoce ? ` ${tot.apagadasVoce} apagados por você continuam fora.` : "") + ret);
      concluido && concluido();
    } catch (e) { setErro(e.message || String(e)); setMsg(""); }
    setOcupado(false);
  };
  // 2.9.3: com 2 lotes ou mais, o botão "Importar todos" vem primeiro e a lista fica recolhida
  // download estimado: em v2, o texto, mais as imagens só na primeira importação (numa correção vêm só as que mudaram)
  const tamLote = (l) => (l.tamanho || 0) + (l.pasta && !(cc.lotes || {})[l.id] ? l.tamImagens || 0 : 0);
  const varios = pend.length > 1, tamTotal = pend.reduce((s, l) => s + tamLote(l), 0), soMudou = pend.some((l) => l.pasta && (cc.lotes || {})[l.id]);
  const corrigidos = pend.filter((l) => (cc.lotes || {})[l.id]).length;
  const botaoTodos = pend.length > 0 && (varios || mostrarAntigos) && <button disabled={ocupado} style={{ ...BOTAO, width: "100%", marginTop: 12, minHeight: 44 }}
    onClick={() => importar(pend, mostrarAntigos && escolhidos.length > 0)}>
    {varios ? `Importar todos (${pend.length})` : "Importar"}{mostrarAntigos && escolhidos.length ? " e retirar os antigos" : ""}</button>;
  return (
    <div style={{ ...CARTAO, marginBottom: 10, borderColor: C.acentoBorda }}>
      <div style={{ fontFamily: SERIF, fontSize: 16 }}>Lotes do Claude</div>
      {varios && <div style={nota(4)}>{pend.length} lotes para importar{corrigidos ? ` (${corrigidos === pend.length ? "todos" : corrigidos} com versão corrigida)` : ""} ·
        {" "}{pend.reduce((s, l) => s + (l.cartoes || 0), 0).toLocaleString("pt-BR")} cartões{tamTotal ? ` · ${soMudou ? "cerca de " : ""}${fmtTam(tamTotal)} para baixar` : ""}
        {soMudou ? " (das imagens, só as que mudaram)" : ""}</div>}
      {!mostrarAntigos && botaoTodos}
      {varios && <button onClick={() => setVerLotes((v) => !v)} style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5,
        cursor: "pointer", fontFamily: SANS, padding: "12px 0", minHeight: 44, display: "block" }}>{verLotes ? "Esconder a lista" : `Ver os ${pend.length} lotes`}</button>}
      {(!varios || verLotes) && pend.map((l) => (
        <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
          <div style={{ flex: 1, fontSize: 13 }}>{l.titulo || l.id}
            <div style={{ fontSize: 11.5, color: C.ink2 }}>{l.cartoes || 0} cartões{l.imagens ? ` · ${l.imagens} imagens` : ""}{tamLote(l) ? ` · ${fmtTam(tamLote(l))}` : ""}
              {(cc.lotes || {})[l.id] ? " · versão corrigida" : ""}</div></div>
          <button disabled={ocupado} style={{ ...BOTAO2, padding: "0 14px", minHeight: 44, fontSize: 12.5 }} onClick={() => importar([l])}>Importar</button>
        </div>))}
      {mostrarAntigos && <div style={{ marginTop: pend.length ? 14 : 8, paddingTop: pend.length ? 12 : 0, borderTop: pend.length ? `1px solid ${C.line}` : "none" }}>
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>Cards antigos</div>
        <div style={nota(3)}>{antigos.length} cards vieram do Anki ou de texto importado, de antes dos lotes. Os marcados saem do estudo
          {pend.length ? " ao importar" : ""}; os criados por você no app ficam.</div>
        {grupos.map(([g, n]) => (
          <label key={g} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, marginTop: 7, cursor: "pointer" }}>
            <input type="checkbox" checked={!fora.has(g)} aria-label={`Retirar ${g}`}
              onChange={() => setFora((f) => { const x = new Set(f); if (x.has(g)) x.delete(g); else x.add(g); return x; })} />
            <span style={{ flex: 1 }}>{g}</span><span style={{ color: C.ink2, fontSize: 12 }}>{n}</span>
          </label>))}
        <div style={nota(6)}>Antes de retirar, o app baixa um backup dos cartões. As respostas ficam guardadas e dá para desfazer em Ajustes.</div>
        {!pend.length && <button disabled={ocupado || !escolhidos.length} style={{ ...BOTAO2, width: "100%", marginTop: 10 }} onClick={async () => {
          setOcupado(true); setErro("");
          try { const ret = await retirar(); refazerAssociacao(true); setMsg(ret.trim()); } catch (e) { setErro(e.message || String(e)); setMsg(""); }
          setOcupado(false); }}>Retirar {escolhidos.length} cards antigos</button>}
        <button disabled={ocupado} style={{ border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: "10px 0 0", fontFamily: SANS }}
          onClick={() => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), antigosDecididos: true } }))}>Manter todos e não perguntar de novo</button>
      </div>}
      {mostrarAntigos && botaoTodos}
      {msg && <div style={{ ...nota(8), color: C.acento }}>{msg}</div>}
      {erro && <div style={{ ...nota(8), color: C.red }}>{erro}</div>}
    </div>
  );
}

function AjustesCartoes({ cfg, setCfg }) {
  const cc = cfgCartoes(cfg);
  const mudar = (o) => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ...o } }));
  return (
    <div>
      <label style={{ display: "flex", gap: 9, alignItems: "flex-start", fontSize: 13.5, cursor: "pointer" }}>
        <input type="checkbox" checked={cc.ativo} onChange={(e) => mudar({ ativo: e.target.checked })} style={{ marginTop: 3 }} />
        <span>Usar os flashcards do app nas revisões do plano<div style={nota(3)}>Ligado: as revisões do plano são conferidas pelos cartões daqui
          (mesma associação aula → baralho da aba Dados) e a leitura do Anki fica desligada.</div></span>
      </label>
      <label style={{ ...rotulo, marginTop: 12 }}>Cartões novos por dia: {cc.novosPorDia}</label>
      <input aria-label="Cartões novos por dia" type="range" min={0} max={100} step={5} value={cc.novosPorDia} style={{ width: "100%" }}
        onChange={(e) => mudar({ novosPorDia: Number(e.target.value) })} />
      <label style={{ ...rotulo, marginTop: 10 }}>Retenção desejada: {Math.round(cc.retencao * 100)}%</label>
      <input aria-label="Retenção desejada" type="range" min={0.8} max={0.97} step={0.01} value={cc.retencao} style={{ width: "100%" }}
        onChange={(e) => mudar({ retencao: Number(e.target.value) })} />
      <div style={nota(4)}>Probabilidade de lembrar no dia da revisão. Mais alta: mais revisões por dia. 90% é o padrão do FSRS; acima de 95% a carga
        cresce depressa. Os intervalos não passam da data da prova ({cfg.dataProva ? fmt(cfg.dataProva) : "não definida"}). Como no Anki, a data de cada
        revisão varia alguns dias (até ±15%); aqui a variação favorece os dias com mais tempo de estudo pela escala, e dias “sem estudo” não recebem revisões.</div>
      <label style={{ ...rotulo, marginTop: 12 }}>Chave dos lotes do Claude</label>
      <input aria-label="Chave dos lotes do Claude" style={{ ...CAMPO, marginTop: 5, fontFamily: "monospace" }} value={cc.chaveLotes || ""}
        placeholder="cole a chave (ou abra o link que o Claude mandou)" autoComplete="off" spellCheck={false}
        onChange={(e) => mudar({ chaveLotes: e.target.value.trim() })} />
      <div style={nota(4)}>Com a chave, os lotes de cartões aprovados na conversa de flashcards aparecem no alto desta aba para importar.
        Vale para todos os aparelhos da conta.</div>
      <Retirados cfg={cfg} setCfg={setCfg} />
    </div>
  );
}
// cards antigos retirados ao importar os lotes: dá para trazer de volta (as respostas continuam guardadas)
function Retirados({ cfg, setCfg }) {
  useCartoes();
  const [msg, setMsg] = useState("");
  const grupos = Cartoes.retiradas(), decididos = cfgCartoes(cfg).antigosDecididos, antigos = decididos && Cartoes.pronto ? Cartoes.antigos().length : 0;
  if (!grupos.length && !msg && !antigos) return null;
  return (<>
    <label style={{ ...rotulo, marginTop: 14 }}>Cards antigos</label>
    {antigos > 0 && <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 13 }}>
      <span style={{ flex: 1 }}>{antigos} ainda no estudo</span>
      <button style={{ ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }}
        onClick={() => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), antigosDecididos: false } }))}>Rever</button>
    </div>}
    {grupos.map(([em, n]) => (
      <div key={em} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 13 }}>
        <span style={{ flex: 1 }}>{n} cards retirados · {new Date(em).toLocaleDateString("pt-BR")}</span>
        <button style={{ ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }}
          onClick={async () => { const k = await Cartoes.restaurarRetirados(em); setMsg(`${k} cards antigos voltaram ao estudo.`); }}>Restaurar</button>
      </div>))}
    {msg && <div style={{ ...nota(6), color: C.acento }}>{msg}</div>}
  </>);
}

function PainelCartoes({ cfg, setCfg, estudar, editar, blocos }) {
  const v = useCartoes();
  const [secao, setSecao] = useState(""), [abertos, setAbertos] = useState(() => new Set()), [st, setSt] = useState(CartoesSync.status);
  const [msgBackup, setMsgBackup] = useState(""), arqBackup = useRef(null);
  useEffect(() => CartoesSync.on(setSt), []);
  const r = useMemo(() => (Cartoes.pronto ? Cartoes.resumo() : null), [v]);
  const prev = useMemo(() => (Cartoes.pronto ? Cartoes.previsaoMinutos(diaDeEstudo(Date.now()), 7) : {}), [v]);
  const arvore = useMemo(() => (r ? arvoreBaralhos(r.porBaralho) : null), [r]);
  if (!Cartoes.pronto) return <div style={nota(14)}>{Cartoes.erro || "Abrindo os cartões…"}</div>;
  const total = r.vencidos + r.novosHoje, seg = Cartoes.segundosPorCartao();
  const alternar = (n) => setAbertos((a) => { const s = new Set(a); if (s.has(n)) s.delete(n); else s.add(n); return s; });
  const ativar = () => { if (!cfgCartoes(cfg).ativo) setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), ativo: true } })); };
  const exportar = () => exportarCartoes();
  const botaoSecao = (k, l, extra = {}) => <button key={k} onClick={() => setSecao(secao === k ? "" : k)} aria-expanded={secao === k}
    style={{ ...BOTAO2, padding: "7px 11px", fontSize: 12.5, ...extra, ...(secao === k ? { background: C.acento, color: C.noite } : {}) }}>{l}</button>;
  // ações menos frequentes: links com área de toque generosa
  const linkSecao = (k, l) => <button key={k} onClick={() => setSecao(secao === k ? "" : k)} aria-expanded={secao === k}
    style={{ border: "none", background: "none", padding: "10px 6px", cursor: "pointer", fontFamily: SANS, fontSize: 12.5,
      color: secao === k ? C.ink : C.acento, fontWeight: secao === k ? 650 : 450, textDecoration: secao === k ? "underline" : "none" }}>{l}</button>;
  return (
    <div style={{ paddingTop: 14 }}>
      <div style={{ ...CARTAO, marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <span style={{ fontFamily: SERIF, fontSize: 18 }}>Flashcards de hoje</span>
          <span style={{ fontSize: 11.5, color: C.ink2 }}>{r.feitosHoje ? `${r.feitosHoje} ${r.feitosHoje === 1 ? "resposta" : "respostas"} hoje` : ""}</span>
        </div>
        {r.total === 0 ? <div style={nota(6)}>Nenhum cartão ainda. Importe a coleção do Anki ou crie o primeiro cartão.</div> : <>
          <div style={{ display: "flex", gap: 16, marginTop: 8, fontSize: 13 }}>
            <span><b style={{ color: C.ok, fontSize: 18 }}>{r.vencidos}</b> revisões</span>
            <span><b style={{ color: C.card, fontSize: 18 }}>{r.novosHoje}</b> novos</span>
            <span style={{ color: C.ink2 }}>~{fmtMin(Math.round((r.vencidos + r.novosHoje * 3) * seg / 60))}</span>
          </div>
          <button disabled={!total} style={{ ...BOTAO, width: "100%", marginTop: 10, padding: 12, opacity: total ? 1 : 0.5 }}
            onClick={() => estudar(null, "Todos os baralhos")}>{total ? "Estudar" : "Nada para hoje"}</button>
        </>}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button style={{ ...BOTAO2, flex: 1, padding: "10px 8px", fontSize: 13 }} onClick={() => editar(null)}>Novo cartão</button>
          {botaoSecao("buscar", "Buscar e editar", { flex: 1, padding: "10px 8px", fontSize: 13 })}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6 }}>
          {linkSecao("anki", "Importar do Anki")}{linkSecao("texto", "Importar texto")}{linkSecao("ajustes", "Ajustes")}
        </div>
        {!cfgCartoes(cfg).ativo && r.total > 0 && <div style={{ ...nota(10), color: C.amber }}>As revisões do plano ainda são conferidas pelo Anki.
          Para usar os cartões daqui: Ajustes › “Usar os flashcards do app”.</div>}
      </div>
      {secao && <div style={{ ...CARTAO, marginTop: 10 }}>
        {secao === "buscar" && <Navegador editar={editar} />}
        {secao === "anki" && <ImportarAnki concluido={ativar} />}
        {secao === "texto" && <ImportarTexto concluido={ativar} />}
        {secao === "ajustes" && <>
          <AjustesCartoes cfg={cfg} setCfg={setCfg} />
          <div style={{ display: "flex", gap: 7, marginTop: 14, flexWrap: "wrap" }}>
            <button style={BOTAO2} onClick={exportar}>Exportar cartões (JSON, sem imagens)</button>
            <button style={BOTAO2} onClick={() => arqBackup.current.click()}>Restaurar cartões</button>
            <input ref={arqBackup} type="file" accept=".json,application/json" style={{ display: "none" }} onChange={async (e) => {
              const f = e.target.files[0]; e.target.value = ""; if (!f) return;
              try {
                const r = await Cartoes.restaurar(JSON.parse(await f.text()));
                setMsgBackup(`Restaurado: ${r.notas} notas novas ou mais recentes, ${r.revisoes} respostas acrescentadas.`);
              } catch (er) { setMsgBackup("Não foi possível restaurar: " + (er.message || er)); }
            }} />
          </div>
          {msgBackup && <div style={{ ...nota(8), color: /Não foi/.test(msgBackup) ? C.red : C.acento }}>{msgBackup}</div>}
          <div style={nota(6)}>Restaurar soma ao que já existe: nenhuma nota mais recente nem resposta é apagada. As imagens não vão no arquivo;
            vêm da nuvem.</div>
        </>}
      </div>}
      <div style={{ marginTop: 10 }}>
        <LotesClaude cfg={cfg} setCfg={setCfg} concluido={ativar} blocos={blocos} />
        <AvaliacoesClaude cfg={cfg} />
      </div>
      {r.total > 0 && <div style={{ ...CARTAO, marginTop: 10 }}>
        <div style={{ display: "flex", fontSize: 11.5, color: C.ink2, paddingBottom: 4 }}>
          <span style={{ flex: 1 }}>Baralhos</span><span style={{ minWidth: 34, textAlign: "right" }}>rev.</span><span style={{ minWidth: 34, textAlign: "right" }}>novos</span></div>
        {[...arvore.filhos.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true })).map((no) =>
          <NoBaralho key={no.nome} no={no} nivel={0} estudar={(n) => estudar(doBaralho(n), n)} abertos={abertos} alternar={alternar} />)}
      </div>}
      {r.total > 0 && <div style={{ ...CARTAO, marginTop: 10 }}>
        <div style={{ fontSize: 13 }}>Próximos 7 dias</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginTop: 8 }}>
          {Array.from({ length: 7 }, (_, i) => { const d = addDays(diaDeEstudo(Date.now()), i);
            return <div key={d} style={{ textAlign: "center", fontSize: 11.5, color: C.ink2 }}>{nomeDia(d).slice(0, 3)}
              <div style={{ color: C.ink, fontSize: 13, marginTop: 2 }}>{prev[d] ? fmtMin(prev[d]) : "–"}</div></div>; })}
        </div>
        <div style={nota(6)}>Tempo previsto (revisões que vencem + novos do dia), com {seg} s por cartão {Cartoes.revisoes.size ? "pela sua média" : "(estimativa inicial)"}.</div>
      </div>}
      <GraficoCartoes />
      <div style={{ ...nota(10), textAlign: "center" }}>
        {r.total} cartões · {Sync.user ? (st === "ligado" ? "sincronizando com a sua conta" : st || "aguardando a conexão") : "só neste aparelho (entre na conta em Dados para sincronizar)"}</div>
    </div>
  );
}

// Cartões por dia, como o gráfico de revisões do Anki: barras empilhadas (novos, reforços do dia, revisões), período
// de 1 mês, 3 meses ou 1 ano (este por semana), em quantidade ou tempo; toque numa barra para ver o dia.
// Cores validadas para daltonismo sobre a superfície do cartão (azul, laranja, verde-água).
const SERIES_CARTOES = [["novo", "Novos", "#338ced", "novo"], ["reforco", "Reforços", "#e76624", "reforço"], ["revisao", "Revisões", "#00a888", "revisão"]];
const PERIODOS_CARTOES = [[30, "1 mês"], [91, "3 meses"], [365, "1 ano"]];
function GraficoCartoes() {
  const v = useCartoes();
  const [periodo, setPeriodo] = useState(30), [tempo, setTempo] = useState(false), [sel, setSel] = useState(null), [tabela, setTabela] = useState(false);
  const dados = useMemo(() => {
    const hist = Cartoes.historicoDiario(), hoje = diaDeEstudo(Date.now()), porSemana = periodo > 120;
    const passo = porSemana ? 7 : 1, n = Math.ceil(periodo / passo), barras = [];
    for (let i = n - 1; i >= 0; i--) {
      const fim = addDays(hoje, -i * passo), ini = addDays(fim, -(passo - 1));
      const b = { ini, fim, novo: 0, reforco: 0, revisao: 0, msNovo: 0, msReforco: 0, msRevisao: 0, erros: 0, dias: 0 };
      for (let k = 0; k < passo; k++) { const d = hist.get(addDays(ini, k)); if (!d) continue;
        b.dias++; Object.keys(d).forEach((x) => { b[x] += d[x]; }); }
      barras.push(b);
    }
    const valor = (b, k) => (tempo ? b["ms" + k[0].toUpperCase() + k.slice(1)] / 60e3 : b[k]);
    const total = (b) => SERIES_CARTOES.reduce((a, [k]) => a + valor(b, k), 0);
    let diasEstudados = 0, cartoes = 0, ms = 0;
    for (let k = 0; k < periodo; k++) { const d = hist.get(addDays(hoje, -k)); if (d) { diasEstudados++; cartoes += d.novo + d.reforco + d.revisao; ms += d.msNovo + d.msReforco + d.msRevisao; } }
    return { barras, valor, total, porSemana, diasEstudados, cartoes, ms, max: Math.max(1, ...barras.map(total)) };
  }, [v, periodo, tempo]);
  useEffect(() => setSel(null), [periodo, tempo]);
  if (!Cartoes.historicoDiario().size) return null;
  const W = 340, H = 150, esq = 30, base = H - 18, n = dados.barras.length, larg = (W - esq) / n, gap = n > 60 ? 1 : 2;
  // escala "redonda" para as linhas de grade
  const passoY = (() => { const bruto = dados.max / 3, p = 10 ** Math.floor(Math.log10(bruto)); return [1, 2, 5, 10].map((m) => m * p).find((x) => x >= bruto) || p; })();
  const topo = Math.ceil(dados.max / passoY) * passoY, y = (x) => base - (x / topo) * (base - 8);
  const fmtV = (x) => { const r = Math.round(x); return tempo ? (r >= 60 ? `${Math.floor(r / 60)}h${String(r % 60).padStart(2, "0")}` : `${r} min`) : String(r); };
  const rot = (b) => (dados.porSemana ? `semana de ${fmtCurto(b.ini)}` : fmtCurto(b.fim));
  const b = sel !== null ? dados.barras[sel] : null;
  const seg = (o, rotulo, at, set) => (
    <div role="group" aria-label={rotulo} style={{ display: "flex", border: `1px solid ${C.line}`, borderRadius: 8, overflow: "hidden" }}>
      {o.map(([k, t]) => <button key={t} aria-pressed={at === k} onClick={() => set(k)} style={{ border: "none", padding: "6px 10px", minHeight: 40, fontSize: 12.5, cursor: "pointer",
        fontFamily: SANS, background: at === k ? C.acentoSuave : "transparent", color: at === k ? C.acento : C.ink2, fontWeight: at === k ? 650 : 450 }}>{t}</button>)}
    </div>);
  const ticks = [0, Math.floor((n - 1) / 2), n - 1];
  return (
    <div style={{ ...CARTAO, marginTop: 10 }}>
      <div style={{ fontFamily: SERIF, fontSize: 16 }}>Cartões por dia</div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
        {seg(PERIODOS_CARTOES, "Período", periodo, setPeriodo)}
        {seg([[false, "Cartões"], [true, "Tempo"]], "Medida", tempo, setTempo)}
      </div>
      <div style={{ display: "flex", gap: 12, marginTop: 10, fontSize: 12, color: C.ink2, flexWrap: "wrap" }}>
        {SERIES_CARTOES.map(([k, t, cor]) => <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
          <span aria-hidden="true" style={{ width: 9, height: 9, borderRadius: 2, background: cor }} />{t}</span>)}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Cartões por dia: ${dados.cartoes} respostas em ${dados.diasEstudados} dias estudados`}
        style={{ width: "100%", height: "auto", marginTop: 6, display: "block", touchAction: "manipulation" }}>
        {[1, 2, 3].map((k) => k * passoY <= topo && <g key={k}>
          <line x1={esq} x2={W} y1={y(k * passoY)} y2={y(k * passoY)} stroke={C.line} strokeWidth="1" />
          <text x={esq - 4} y={y(k * passoY) + 3.5} textAnchor="end" fontSize="9.5" fill={C.ink2} fontFamily={SANS}>{fmtV(k * passoY)}</text></g>)}
        {dados.barras.map((bb, i) => {
          let topoAcum = base; const x = esq + i * larg + gap / 2, w = Math.max(1, larg - gap);
          const partes = SERIES_CARTOES.map(([k, , cor]) => { const val = dados.valor(bb, k); if (!val) return null;
            const h = Math.max(1, base - y(val)), yy = topoAcum - h; topoAcum = yy - (w > 3 ? 1 : 0);
            return <rect key={k} x={x} y={yy} width={w} height={h} fill={cor} rx={w > 5 ? 1.5 : 0} />; });
          return <g key={i} opacity={sel === null || sel === i ? 1 : 0.45}>{partes}
            <rect x={esq + i * larg} y={0} width={larg} height={base} fill="transparent" style={{ cursor: "pointer" }}
              onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)}>
              <title>{`${rot(bb)}: ${fmtV(dados.total(bb))}`}</title></rect></g>;
        })}
        <line x1={esq} x2={W} y1={base} y2={base} stroke={C.contorno} strokeWidth="1" />
        {ticks.map((i) => <text key={i} x={esq + i * larg + larg / 2} y={H - 4} fontSize="9.5" fill={C.ink2} fontFamily={SANS}
          textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>{fmtCurto(dados.barras[i].fim)}</text>)}
      </svg>
      <div aria-live="polite" style={{ minHeight: 34, fontSize: 12.5, marginTop: 4 }}>
        {b ? <><b>{rot(b)}</b>{dados.total(b) ? <>: {SERIES_CARTOES.map(([k, t, , um]) => `${fmtV(dados.valor(b, k))} ${tempo ? "de " + t.toLowerCase() : dados.valor(b, k) === 1 ? um : t.toLowerCase()}`).join(" · ")}
          {!tempo && b.erros ? ` · ${b.erros} “errei”` : ""}</> : ": sem estudo"}</>
          : <span style={{ color: C.ink2 }}>Toque numa barra para ver o {dados.porSemana ? "período" : "dia"}.</span>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px 12px", fontSize: 12.5, marginTop: 6 }}>
        <span style={{ color: C.ink2 }}>Dias estudados</span><span>{dados.diasEstudados} de {periodo} ({Math.round((100 * dados.diasEstudados) / periodo)}%)</span>
        <span style={{ color: C.ink2 }}>Total</span><span>{dados.cartoes} cartões · {fmtMinCurto(dados.ms / 60e3)}</span>
        <span style={{ color: C.ink2 }}>Média por dia estudado</span><span>{dados.diasEstudados ? `${Math.round(dados.cartoes / dados.diasEstudados)} cartões · ${fmtMinCurto(dados.ms / 60e3 / dados.diasEstudados)}` : "–"}</span>
        <span style={{ color: C.ink2 }}>Média no período</span><span>{Math.round(dados.cartoes / periodo)} cartões por dia</span>
      </div>
      <button onClick={() => setTabela(!tabela)} aria-expanded={tabela} style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5,
        cursor: "pointer", padding: "10px 0 0", minHeight: 44, fontFamily: SANS }}>{tabela ? "esconder a tabela" : "ver em tabela"}</button>
      {tabela && <table style={{ width: "100%", fontSize: 12, marginTop: 6, borderCollapse: "collapse" }}>
        <thead><tr style={{ color: C.ink2, textAlign: "right" }}><th style={{ textAlign: "left", fontWeight: 450 }}>{dados.porSemana ? "Semana" : "Dia"}</th>
          {SERIES_CARTOES.map(([k, t]) => <th key={k} style={{ fontWeight: 450 }}>{t}</th>)}<th style={{ fontWeight: 450 }}>Tempo</th></tr></thead>
        <tbody>{[...dados.barras].reverse().filter((x) => x.novo + x.reforco + x.revisao).map((x) => (
          <tr key={x.ini} style={{ textAlign: "right", borderTop: `1px solid ${C.line}` }}><td style={{ textAlign: "left", padding: "4px 0" }}>{rot(x)}</td>
            <td>{x.novo}</td><td>{x.reforco}</td><td>{x.revisao}</td><td>{fmtMinCurto((x.msNovo + x.msReforco + x.msRevisao) / 60e3)}</td></tr>))}</tbody>
      </table>}
    </div>
  );
}
// (arredonda antes de separar horas e minutos: 119,6 min = 2 h 00, não 1 h 60)
const fmtMinCurto = (m) => { const r = Math.round(m); return r >= 60 ? `${Math.floor(r / 60)} h ${String(r % 60).padStart(2, "0")}` : `${Math.max(m > 0 ? 1 : 0, r)} min`; };

// linha do cartão "Hoje" (aba Semana)
function LinhaFlashHoje({ dia, estudar }) {
  const v = useCartoes();
  const r = useMemo(() => (Cartoes.pronto ? Cartoes.resumo() : null), [v]);
  if (!r || !r.total) return null;
  const n = r.vencidos + r.novosHoje, min = Math.round(((r.vencidos + r.novosHoje * 3) * Cartoes.segundosPorCartao()) / 60);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 9, padding: "8px 10px", background: C.noite, borderRadius: 9 }}>
      <div style={{ flex: 1, fontSize: 12.5, lineHeight: 1.4 }}>
        <span style={{ color: C.rev, fontWeight: 600 }}>Flashcards</span>{" "}
        {n ? <>{n} para hoje · ~{fmtMin(Math.max(1, min))}</> : <span style={{ color: C.ok }}>em dia</span>}
        {dia.flash > 0 && <div style={{ fontSize: 11.5, color: C.ink2 }}>{fmtMin(dia.flash)} reservados no dia para os cartões fora das revisões do plano</div>}
      </div>
      {n > 0 && <button style={{ ...BOTAO, padding: "0 16px", minHeight: 44, fontSize: 13 }} onClick={estudar}>Estudar</button>}
    </div>
  );
}
