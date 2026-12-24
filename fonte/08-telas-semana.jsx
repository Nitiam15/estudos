/* ---------- CABEÇALHO ---------- */
// ícones da barra inferior (traço, na cor do texto da aba)
const ICONES_ABA = {
  semana: "M4 6.5h2.2M4 12h2.2M4 17.5h2.2M9.5 6.5H20M9.5 12H20M9.5 17.5H20",
  cartoes: "M7.5 4.5h11a1.5 1.5 0 0 1 1.5 1.5v9.5M4 8.5a1.5 1.5 0 0 1 1.5-1.5h10A1.5 1.5 0 0 1 17 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 4 18.5z",
  plano: "M4.5 6.5h15v13h-15zM4.5 10.5h15M8.5 4v4M15.5 4v4",
  mapa: "M4 19.5V13M9.3 19.5V9M14.7 19.5V11.5M20 19.5V5",
  bonus: "M12 4.5l2.3 4.7 5.2.7-3.8 3.6.9 5.1L12 16.2l-4.6 2.4.9-5.1-3.8-3.6 5.2-.7z",
  dados: "M5 7h8M17 7h2M5 12h2M11 12h8M5 17h10M19 17h0M15 5v4M9 10v4M17 15v4",
};
const IconeAba = ({ k }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={ICONES_ABA[k]} /></svg>);
// fora da Semana: uma linha só, fixa no alto (semana, sincronização e pontos), para o conteúdo começar logo
function CabecalhoCompacto({ titulo, cfg, registro, segAtual, sync, curso }) {
  const naoComecou = !!cfg.semanaBaseSeg && cfg.semanaBaseSeg > segAtual;
  const s = registro[segAtual] || { planejados: [], feitos: [] };
  const total = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);
  const feitos = s.planejados.filter((p) => s.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
  const [t, cor] = (sync && ROTULO_SYNC[sync.status]) || ROTULO_SYNC.local;
  return (
    <header style={{ position: "sticky", top: 0, zIndex: 15, background: C.noite, borderBottom: `1px solid ${C.line}`,
      padding: "calc(10px + env(safe-area-inset-top)) 16px 10px", display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: SERIF, fontSize: 19, lineHeight: 1.2 }}>{titulo}</div>
        <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{naoComecou
            ? `${nomeDoCurso(curso)} começa na semana de ${fmt(cfg.semanaBaseSeg)}` : `Semana ${cfg.semanaAtual} · ${rotuloSemana(segAtual)}`}</span>
          <span title={t} aria-label={t} style={{ width: 6, height: 6, borderRadius: 3, background: cor, display: "inline-block", flexShrink: 0 }} />
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }} aria-label={`${feitos} de ${total} pontos da semana`}>
        <div style={{ fontFamily: SERIF, fontSize: 17 }}>{feitos}<span style={{ color: C.ink2, fontSize: 13 }}>/{total} pts</span></div>
        <div style={{ width: 72, height: 4, background: C.line, borderRadius: 2, marginTop: 4, marginLeft: "auto" }}>
          <div style={{ width: `${total ? Math.min(100, (100 * feitos) / total) : 0}%`, height: "100%", borderRadius: 2, background: corDoProgresso(total ? feitos / total : 0) }} />
        </div>
      </div>
    </header>
  );
}
function Anel({ pct, tamanho = 84, traco = 7, rotulo }) {
  const r = (tamanho - traco) / 2, circ = 2 * Math.PI * r;
  return (
    <svg width={tamanho} height={tamanho} style={{ display: "block", margin: "0 auto" }}>
      <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke={C.line} strokeWidth={traco} />
      <circle cx={tamanho / 2} cy={tamanho / 2} r={r} fill="none" stroke={corDoProgresso(pct)} strokeWidth={traco}
        strokeDasharray={`${circ * pct} ${circ}`} strokeLinecap="round" transform={`rotate(-90 ${tamanho / 2} ${tamanho / 2})`} />
      <text x="50%" y="47%" textAnchor="middle" dy="0.1em" fill={C.ink} fontSize="21" fontFamily={SERIF}>{rotulo}</text>
      <text x="50%" y="68%" textAnchor="middle" fill={C.ink2} fontSize="10.5" fontFamily={SANS}
        letterSpacing="0.08em">PONTOS</text>
    </svg>
  );
}

function temasDaSemana(blocos, n) {
  return blocos.filter((b) => Number(b.semana) === n).map((b) => b.tema);
}
function proximaSemanaNum(blocos, n) {
  const ns = [...new Set(blocos.map((b) => Number(b.semana)))].sort((a, b) => a - b);
  return ns.find((x) => x > n) || null;
}

const ROTULO_SYNC = {
  local: ["neste aparelho", C.ink2], conectando: ["conectando…", C.ink2], deslogado: ["neste aparelho · sem login", C.ink2],
  sincronizando: ["sincronizando…", C.ink2], sincronizado: ["sincronizado", C.ok],
  enviando: ["enviando alterações…", C.amber], offline: ["offline · salvo no aparelho", C.amber],
  indisponivel: ["neste aparelho · Firebase indisponível", C.amber], erro: ["erro de sincronização", C.red],
};
function Cabecalho({ plano, cfg, blocos, hoje, registro, segAtual, sync, curso }) {
  const s = registro[segAtual] || { planejados: [], feitos: [] };
  const total = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);
  const feitos = s.planejados.filter((p) => s.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
  const pct = total ? feitos / total : 0;
  const naoComecou = !!cfg.semanaBaseSeg && cfg.semanaBaseSeg > segAtual;
  const prox = naoComecou ? null : proximaSemanaNum(blocos, cfg.semanaAtual);
  const linha = (t) => t.join(" · ");

  // 2.9.3: compacto (anel ao lado da semana e dos temas), para o cartão Hoje aparecer logo na primeira tela
  const [tSync, corSync] = (sync && ROTULO_SYNC[sync.status]) || ROTULO_SYNC.local;
  return (
    <header style={{ background: C.noite, padding: "calc(12px + env(safe-area-inset-top)) 16px 12px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <h1 style={{ fontFamily: SERIF, fontSize: 19, fontWeight: 500, margin: 0, lineHeight: 1.2, letterSpacing: "-0.01em", color: C.ink }}>
          Planejamento de Estudos
        </h1>
        {sync && <span style={{ fontSize: 11.5, color: corSync, display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          <span style={{ width: 6, height: 6, borderRadius: 3, background: corSync, display: "inline-block" }} />{tSync}</span>}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 10 }}>
        <div style={{ flexShrink: 0 }}><Anel pct={pct} tamanho={76} traco={6} rotulo={`${feitos}/${total}`} /></div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 15, color: C.acento, fontWeight: 600, letterSpacing: "0.02em" }}>
            {naoComecou ? `${nomeDoCurso(curso)} começa na semana de ${fmt(cfg.semanaBaseSeg)}` : `Semana ${cfg.semanaAtual}`}
            <span style={{ fontSize: 12, color: C.ink2, fontWeight: 400, letterSpacing: 0 }}> · {rotuloSemana(segAtual)}</span>
          </div>
          <div style={{ fontSize: 13.5, lineHeight: 1.35, marginTop: 4 }}>
            {naoComecou && <span style={{ color: C.ink2 }}>Semana {cfg.semanaAtual}: </span>}{linha(temasDaSemana(blocos, cfg.semanaAtual))}</div>
          {prox && <div style={{ fontSize: 12, color: C.ink2, marginTop: 4, lineHeight: 1.35 }}>Próxima (semana {prox}): {linha(temasDaSemana(blocos, prox))}</div>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 1, marginTop: 12, background: C.line, textAlign: "center" }}>
        <Caixa valor={diffDays(hoje, cfg.dataProva)} rot="dias até a prova" />
        <Caixa valor={plano.aulas.length} rot="aulas restantes" />
        <Caixa valor={plano.atrasadas} rot="revisões vencidas" />
      </div>
    </header>
  );
}
function Caixa({ valor, rot }) {
  return (<div style={{ flex: 1, background: C.noite, padding: "9px 2px 8px" }}>
    <div style={{ fontFamily: SERIF, fontSize: 20, lineHeight: 1 }}>{valor}</div>
    <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 4, lineHeight: 1.2 }}>{rot}</div>
  </div>);
}

/* ---------- leitura do Anki com um toque (aba Semana) ---------- */
// pasta/AnkiConnect: lê na hora · arquivo: abre o seletor para escolher a exportação
function BarraAnki({ fonte, msg, ler, dono }) {
  const entrada = useRef(null); const [lendo, setLendo] = useState(false);
  const executar = async (opc) => { setLendo(true); try { await ler({ manual: true, ...opc }); } finally { setLendo(false); } };
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: C.surface, borderRadius: 10, padding: "8px 10px", margin: "2px 0 10px" }}>
      <span role="status" aria-live="polite" style={{ flex: 1, fontSize: 11.5, color: C.ink2, lineHeight: 1.4 }}>
        {msg || (dono ? `Contagens lidas no ${dono}. “Ler do Anki” passa a ler por este aparelho.` : "Revisões de flashcards conferidas pelo Anki.")}</span>
      <button disabled={lendo} onClick={() => (fonte === "arquivo" ? entrada.current.click() : executar())}
        style={{ ...BOTAO2, padding: "6px 11px", fontSize: 12.5, whiteSpace: "nowrap", borderColor: C.rev, color: C.rev }}>
        {lendo ? "Lendo…" : fonte === "arquivo" ? "Importar do Anki" : "Ler do Anki"}</button>
      <input ref={entrada} type="file" style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) executar({ arquivo: f }); }} />
    </div>
  );
}

/* ---------- VIRADA DA SEMANA: o que ficou sem marcar e o que manter ---------- */
const GRUPOS_VIRADA = [["aula", "Aulas"], ["questoes", "Questões"], ["revisao", "Revisões · flashcards"], ["bonus", "Aulas bônus"]];
// moldura comum às duas etapas do painel
function Modal({ rotulo, topo, titulo, texto, children, rodape }) {
  useVoltar(true, () => {});   // pede uma escolha: o voltar não muda a aba por baixo
  return (
    <div role="dialog" aria-modal="true" aria-label={rotulo}
      style={{ position: "fixed", inset: 0, zIndex: 50, background: C.veu, display: "flex",
        alignItems: "flex-start", justifyContent: "center", overflowY: "auto", padding: "28px 12px" }}>
      <div style={{ background: C.surface, width: "100%", maxWidth: 460, padding: "18px 16px 0", border: `1px solid ${C.line}`,
        borderRadius: 14, boxShadow: "0 12px 40px rgba(0,0,0,0.32)" }}>
        <div style={{ fontSize: 11.5, color: C.ink2, letterSpacing: "0.02em" }}>{topo}</div>
        <div style={{ fontFamily: SERIF, fontSize: 21, margin: "6px 0 5px", lineHeight: 1.25 }}>{titulo}</div>
        <div style={nota(0)}>{texto}</div>
        {children}
        <div style={{ display: "flex", gap: 8, marginTop: 16, position: "sticky", bottom: -28,
          background: C.surface, padding: "12px 0 14px", borderTop: `1px solid ${C.line}` }}>{rodape}</div>
      </div>
    </div>
  );
}
// lista de itens com caixa de seleção, agrupada por tipo
function ListaEscolha({ itens, sel, alterna, info }) {
  return GRUPOS_VIRADA.map(([t, nome]) => {
    const l = itens.filter((i) => i.tipo === t);
    return l.length > 0 && (
      <div key={t} style={{ marginTop: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
          <span style={{ fontSize: 11.5, color: C.ink2 }}>{nome} · {l.length}</span>
          <button onClick={() => { const todas = l.every((i) => sel.has(i.id)); l.forEach((i) => alterna(i.id, !todas)); }}
            style={{ border: "none", background: "none", color: C.acento, fontSize: 11.5, cursor: "pointer", padding: 0, fontFamily: SANS }}>
            {l.every((i) => sel.has(i.id)) ? "desmarcar todas" : "marcar todas"}</button>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {l.map((i) => (
            <Opcao key={i.id} marcada={sel.has(i.id)} aoMudar={(v) => alterna(i.id, v)} cor={C.acento}>
              <span style={{ lineHeight: 1.35 }}>{i.tema}
                <span style={{ color: C.ink2, fontSize: 11.5 }}>
                  {i.tipo === "revisao" || i.tipo === "questoes" ? ` · ${i.rotulo}` : ""} · {i.peso} pts{info ? info(i) : ""}</span>
              </span>
            </Opcao>))}
        </div>
      </div>);
  });
}
const useSelecao = (inicial) => {
  const [sel, setSel] = useState(() => new Set(inicial));
  const alterna = (id, v) => setSel((x) => { const n = new Set(x); v ? n.add(id) : n.delete(id); return n; });
  return [sel, alterna];
};

function PainelVirada({ k, itens, fechar, depois }) {
  const [sel, alterna] = useSelecao([]);
  const pts = itens.filter((i) => sel.has(i.id)).reduce((a, i) => a + (i.peso || 0), 0);
  return (
    <Modal rotulo="Fechamento da semana" topo={`Semana encerrada · ${rotuloSemana(k)}`}
      titulo="Algo foi feito e ficou sem marcar?"
      texto="O que você marcar conta para aquela semana e sai das metas redistribuídas. O restante segue redistribuído."
      rodape={<>
        <button style={{ ...BOTAO, flex: 1 }} onClick={() => fechar(k, [...sel])}>
          {sel.size ? `Registrar ${sel.size} ${sel.size > 1 ? "itens" : "item"} · ${pts} pts` : "Nada a acrescentar"}</button>
        <button style={{ ...BOTAO2, borderColor: C.line, color: C.ink2 }} onClick={depois}>Agora não</button>
      </>}>
      <ListaEscolha itens={itens} sel={sel} alterna={alterna} />
    </Modal>
  );
}

function PainelManter({ seg, sem, candidatos, salvar, depois }) {
  const { sobras, proximas, mantidos } = candidatos;
  const [sel, alterna] = useSelecao(mantidos.map((i) => i.id));
  const [verProximas, setVerProximas] = useState(!sobras.length && !mantidos.length);
  const todos = [...mantidos, ...sobras, ...proximas];
  const novos = todos.filter((i) => sel.has(i.id) && !i.fixado).reduce((a, i) => a + (i.peso || 0), 0);
  const quando = (i) => (i.fixado ? "" : ` · previsto para ${fmt(i.seg)}`) + (i.comAula && !i.fixado ? " · entra junto com a aula" : "");
  // função (não componente) para não recriar as caixas de seleção a cada toque
  const grupo = (titulo, itens, info) => itens.length > 0 && (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontSize: 12.5, color: C.ink, fontWeight: 600 }}>{titulo}</div>
      <ListaEscolha itens={itens} sel={sel} alterna={alterna} info={info} />
    </div>);
  return (
    <Modal rotulo="Assuntos da semana" topo={`Semana de ${rotuloSemana(seg)}`}
      titulo="Quer manter algum assunto nesta semana?"
      texto="Os escolhidos ficam nesta semana, logo depois das aulas dela. O que não couber do restante vai para as próximas."
      rodape={<>
        <button style={{ ...BOTAO, flex: 1 }} onClick={() => salvar([...sel])}>
          {sel.size ? `Manter ${sel.size} nesta semana${novos ? ` · +${novos} pts` : ""}` : "Seguir o plano"}</button>
        <button style={{ ...BOTAO2, borderColor: C.line, color: C.ink2 }} onClick={depois}>Agora não</button>
      </>}>
      {sem && <div style={{ ...nota(10), color: C.ink2 }}>Esta semana: {sem.pontos} de {sem.cap} pontos planejados.</div>}
      {grupo("Já mantidos nesta semana", mantidos)}
      {grupo("Ficaram da semana passada", sobras, quando)}
      {!sobras.length && !mantidos.length && (
        <div style={nota(14)}>Nada da semana passada foi empurrado para depois.</div>)}
      {proximas.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <button onClick={() => setVerProximas(!verProximas)} aria-expanded={verProximas}
            style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 12.5,
              fontWeight: 600, fontFamily: SANS }}>
            {verProximas ? "▾" : "▸"} Adiantar das próximas semanas · {proximas.length}</button>
          {verProximas && <ListaEscolha itens={proximas} sel={sel} alterna={alterna} info={quando} />}
        </div>)}
    </Modal>
  );
}

/* ---------- SEMANA: quatro checklists ---------- */
function TrocaBonus({ itens, aberto, setAberto, trocar, manter, perguntado }) {
  const [sel, setSel] = useState(() => new Set(itens.map((i) => i.id)));
  useEffect(() => { setSel(new Set(itens.map((i) => i.id))); }, [itens.map((i) => i.id).join()]);
  if (!itens.length) return null;
  const alterna = (id) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const BTN = { ...BOTAO2, flex: 1, padding: "9px 8px", fontSize: 12.5, border: `1px solid ${C.star}`, color: C.star };

  if (!aberto) {
    return perguntado ? null : (
      <div style={{ background: C.surface, borderLeft: `3px solid ${C.star}`, padding: "12px 13px", marginTop: 14 }}>
        <div style={{ fontSize: 13.5, lineHeight: 1.45 }}>Semana nova. Quer trocar as aulas bônus sugeridas?</div>
        <div style={nota(6)}>
          As trocadas voltam para o fim da fila e entram outras do mesmo nível de estrelas.
        </div>
        <div style={{ display: "flex", gap: 7, marginTop: 11 }}>
          <button style={{ ...BTN, background: C.star, color: C.base, border: "none" }} onClick={() => setAberto(true)}>Escolher</button>
          <button style={{ ...BTN, borderColor: C.line, color: C.ink2 }} onClick={manter}>Manter estas</button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ background: C.surface, borderLeft: `3px solid ${C.star}`, padding: "12px 13px", marginTop: 14 }}>
      <div style={{ fontSize: 13, marginBottom: 4 }}>Quais bônus trocar?</div>
      <div style={{ fontSize: 12, color: C.ink2, marginBottom: 9, lineHeight: 1.5 }}>
        Marcadas serão substituídas; as demais continuam na semana.
      </div>
      {itens.map((i) => (
        <label key={i.id} style={{ display: "flex", gap: 9, alignItems: "flex-start", padding: "5px 0", cursor: "pointer" }}>
          <input type="checkbox" checked={sel.has(i.id)} onChange={() => alterna(i.id)}
            style={{ accentColor: C.star, width: 17, height: 17, marginTop: 2 }} />
          <span style={{ fontSize: 13.5, lineHeight: 1.35 }}>
            {i.tema}<span style={{ color: C.star }}> {"★".repeat(i.estrelas || 0)}</span>
            <span style={{ color: C.ink2, fontSize: 11.5 }}> · semana {i.semana}</span>
          </span>
        </label>))}
      <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
        <button style={{ ...BTN, background: C.star, color: C.base, border: "none" }}
          onClick={() => { trocar([...sel]); setAberto(false); }}>
          Trocar {sel.size === itens.length ? "todas" : `(${sel.size})`}
        </button>
        <button style={{ ...BTN, borderColor: C.line, color: C.ink2 }}
          onClick={() => { manter(); setAberto(false); }}>Cancelar</button>
      </div>
    </div>
  );
}

const DIA_SEM = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const nomeDia = (d) => DIA_SEM[parse(d).getDay()];
const fmtMin = (m0) => { const m = Math.round(m0 || 0); return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, "0")}` : ""}` : `${m} min`; };

// cartão do dia: o que cabe hoje, a partir dos minutos do dia (escala e perfil do bloco do internato)
function CartaoHoje({ dia, concluir, partes = null, cfg, anki, irParaEscala, flash = null }) {
  const planejado = dia.itens.reduce((a, i) => a + i.minutos, 0);
  const excede = dia.itens.some((i) => i.excede);
  return (
    <div style={{ background: C.surface, borderRadius: 12, padding: "12px 12px 6px", marginTop: 14, border: `1px solid ${C.line}` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <span style={{ fontFamily: SERIF, fontSize: 16 }}>Hoje · {nomeDia(dia.data)}, {fmtCurto(dia.data)}</span>
        <button onClick={irParaEscala} style={{ border: "none", background: "none", cursor: "pointer",
          color: C.acento, fontSize: 12.5, fontFamily: SANS, ...LINK_TOQUE }}>escala</button>
      </div>
      <div style={{ fontSize: 12, color: C.ink2, marginTop: 4, lineHeight: 1.45 }}>
        {TIPO_DIA[dia.tipo] || "Dia comum"}{dia.bloco ? ` · ${dia.bloco.nome}` : ""}{dia.roteiro ? ` · tempo pelo roteiro: ${dia.roteiro}` : ""}
        {dia.provisorio && <span style={{ color: C.amber }}> · estimativa até a escala do mês</span>}
        <br />{fmtMin(dia.cap)} para o plano{dia.flash > 0 ? ` (de ${fmtMin(dia.total)}; ${fmtMin(dia.flash)} ficam para os flashcards)` : ""}{dia.feitoHoje > 0 ? ` · ${fmtMin(dia.feitoHoje)} já feitos` : ""}
        {planejado > 0 ? ` · ${fmtMin(planejado)} planejados` : ""}
      </div>
      {flash && <LinhaFlashHoje dia={dia} estudar={flash.estudar} />}
      {excede && <div style={{ fontSize: 12, color: C.amber, marginTop: 6, lineHeight: 1.45 }}>
        O que falta da meta passa do tempo dos dias que restam; o que excede está marcado como “além do tempo do dia”.</div>}
      <div style={{ marginTop: 10 }}>
        {dia.cap === 0 && !dia.itens.length && <div style={nota(0)}>Dia sem tempo de estudo.</div>}
        {dia.cap > 0 && !dia.itens.length && <div style={{ ...nota(0), marginBottom: 8 }}>Nada mais para hoje. O que falta da meta está nos próximos dias.</div>}
        {dia.itens.map((it) => <Item key={it.id} item={it} concluir={concluir} partes={partes} cfg={cfg} anki={anki} />)}
      </div>
    </div>
  );
}

// rodízio do internato: o bloco em andamento e, a até 14 dias, o próximo (os roteiros vêm do arquivo do repositório)
function CartaoRodizio({ cfg, setCfg, hoje, roteiros = ROTEIROS_EMBUTIDOS }) {
  const l = useMemo(() => rodiziosAtuais(cfg, hoje, roteiros), [cfg, hoje, roteiros]);
  return l.map((r, k) => <BlocoRodizio key={r.bloco.ini + r.roteiro.id} {...r} compacto={k > 0} cfg={cfg} setCfg={setCfg} hoje={hoje} />);
}
function BlocoRodizio({ bloco, roteiro, faltam, compacto, cfg, setCfg, hoje }) {
  const [aberto, setAberto] = useState(false);
  const dia = faltam ? bloco.ini : hoje, dow = parse(dia).getDay(), fdsDia = dow === 0 || dow === 6;
  const feito = (id) => !!cfg[chaveEntrega(bloco, id)];
  const marcar = (id, v) => setCfg((c) => { const x = { ...c }, k = chaveEntrega(bloco, id); if (v) x[k] = hoje; else delete x[k]; return x; });
  const entregas = (roteiro.entregas || []).map((e) => {
    const prazo = addDays(bloco.ini, e.dia), restam = diffDays(hoje, prazo), n = e.itens.filter(([id]) => feito(id)).length;
    return { ...e, prazo, restam, n, tudo: n === e.itens.length };
  });
  const aulas = roteiro.aulas, nAulas = aulas ? aulas.itens.filter(([id]) => feito(id)).length : 0;
  const tit = { fontSize: 12, fontWeight: 600, color: C.ink2, marginTop: 11, marginBottom: 2 };
  const linhas = (d) => (
    <div>
      {d.fixos.map(([h, o, onde], i) => (
        <div key={i} style={{ display: "flex", gap: 10, fontSize: 13.5, lineHeight: 1.45, padding: "2px 0" }}>
          <span style={{ width: 44, flexShrink: 0, color: C.acento, fontVariantNumeric: "tabular-nums" }}>{h}</span>
          <span>{o}{onde && <span style={{ color: C.ink2, fontSize: 12 }}> · {onde}</span>}</span>
        </div>))}
      {d.aula && <div style={nota(3)}>Aula sugerida: {d.aula}</div>}
    </div>);
  // o dia: horários da semana; fim de semana sem horários, o texto do fim de semana; senão, o aviso de sem horários
  const doDia = roteiro.semana && roteiro.semana[dow];
  const semHorario = roteiro.semHorario || "Horários não informados pela disciplina.";
  const textoDia = doDia ? null : fdsDia && roteiro.fds ? roteiro.fds : semHorario;
  const diasSemana = roteiro.semana ? [1, 2, 3, 4, 5, 6, 0].filter((k) => roteiro.semana[k]) : [];
  const temDetalhes = entregas.length || aulas || diasSemana.length || roteiro.fds || roteiro.frequencia || roteiro.avaliacao || roteiro.estudo
    || (roteiro.secoes || []).length || (roteiro.avisos || []).length || (roteiro.confirmar || []).length;
  return (
    <section aria-label={`Rodízio do internato: ${bloco.nome}`} style={{ background: C.surface, borderRadius: 12, padding: "12px", marginTop: 14, border: `1px solid ${C.line}` }}>
      <div style={{ fontFamily: SERIF, fontSize: compacto ? 15 : 16 }}>{compacto ? "Próximo rodízio" : "Rodízio"} · {bloco.nome}</div>
      <div style={nota(4)}>{fmtCurto(bloco.ini)} a {fmtCurto(bloco.fim)}
        {faltam ? ` · começa ${faltam === 1 ? "amanhã" : `em ${faltam} dias`}` : ` · dia ${diffDays(bloco.ini, hoje) + 1} de ${diffDays(bloco.ini, bloco.fim) + 1}`}</div>
      {!compacto && <div style={{ marginTop: 9 }}>
        {faltam > 0 && <div style={{ ...nota(0), marginBottom: 3 }}>Primeiro dia ({nomeDia(dia)}):</div>}
        {doDia ? <>{linhas(doDia)}{roteiro.depois && <div style={nota(3)}>{roteiro.depois}</div>}
          {roteiro.semHorario && <div style={nota(3)}>{roteiro.semHorario}</div>}</> : <div style={nota(0)}>{textoDia}</div>}
      </div>}
      {!compacto && (entregas.length > 0 || aulas) && <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 9 }}>
        {entregas.map((e) => <div key={e.titulo} style={{ fontSize: 13 }}>{e.titulo} · {e.n} de {e.itens.length}
          <span style={{ color: e.tudo ? C.ok : e.restam < 0 ? C.red : e.restam <= 2 ? C.amber : C.ink2, fontSize: 12 }}>
            {" · "}{e.tudo ? "concluído" : e.restam < 0 ? `prazo era ${fmtCurto(e.prazo)}` : `até ${nomeDia(e.prazo)}, ${fmtCurto(e.prazo)}${e.restam === 0 ? " (hoje)" : ""}`}</span></div>)}
        {aulas && <div style={{ fontSize: 13, marginTop: entregas.length ? 3 : 0 }}>{aulas.titulo || "Aulas do módulo"} · {nAulas} de {aulas.itens.length} assistidas</div>}
      </div>}
      {temDetalhes && <button onClick={() => setAberto(!aberto)} aria-expanded={aberto} style={{ border: "none", background: "none", padding: "9px 0 0", cursor: "pointer",
        color: C.acento, fontSize: 12.5, fontFamily: SANS }}>{aberto ? "▾" : "▸"} {compacto ? "Ver o roteiro" : "Detalhes do rodízio"}</button>}
      {aberto && <div style={{ marginTop: 4 }}>
        {entregas.map((e) => <div key={e.titulo}>
          <div style={tit}>{e.titulo} · até {nomeDia(e.prazo)}, {fmtCurto(e.prazo)}</div>
          {e.itens.map(([id, nome]) => <div key={id} style={{ padding: "4px 0" }}><Opcao marcada={feito(id)} aoMudar={(v) => marcar(id, v)}>{nome}</Opcao></div>)}
          {e.ajuda && <div style={nota(4)}>{e.ajuda}</div>}</div>)}
        {aulas && <div><div style={tit}>{aulas.titulo || "Aulas do módulo"} ({aulas.itens.length})</div>
          {aulas.itens.map(([id, nome]) => <div key={id} style={{ padding: "3px 0" }}><Opcao marcada={feito(id)} aoMudar={(v) => marcar(id, v)}>{nome}</Opcao></div>)}</div>}
        {diasSemana.map((k) => <div key={k}><div style={tit}>{DIA_SEM[k]}</div>{linhas(roteiro.semana[k])}</div>)}
        {diasSemana.length > 0 && diasSemana.length < 5 && <div style={nota(4)}>Nos outros dias: {semHorario.charAt(0).toLowerCase() + semHorario.slice(1)}</div>}
        {roteiro.fds && <div><div style={tit}>sáb e dom</div><div style={nota(2)}>{roteiro.fds}</div></div>}
        {roteiro.estudo && <div><div style={tit}>Tempo de estudo no plano</div>
          {[1, 2, 3, 4, 5, 6, 0].filter((k) => roteiro.estudo.semana && roteiro.estudo.semana[k]).map((k) => { const r = roteiro.estudo.semana[k];
            return <div key={k} style={nota(2)}>{DIA_SEM[k]}: {r.min !== undefined ? `${fmtMin(r.min)} por dia` : ""}{r.min !== undefined && r.extra ? " e " : ""}
              {r.extra ? `${r.extra > 0 ? "+" : "−"}${fmtMin(Math.abs(r.extra))}` : ""}{r.motivo ? ` (${r.motivo})` : ""}</div>; })}
          {roteiro.estudo.dias && Object.keys(roteiro.estudo.dias).length > 0 && <div style={nota(2)}>Mais {Object.keys(roteiro.estudo.dias).length} dia(s) do bloco com tempo próprio.</div>}
          {roteiro.estudo.nota && <div style={nota(3)}>{roteiro.estudo.nota}</div>}
          <div style={nota(3)}>Com plantão, folga ou "sem estudo" marcados na escala, vale a escala.</div></div>}
        {roteiro.frequencia && <div><div style={tit}>Frequência</div><div style={nota(2)}>{roteiro.frequencia}</div></div>}
        {roteiro.avaliacao && <div><div style={tit}>Avaliação</div>
          {roteiro.avaliacao.itens.map(([nome, peso]) => <div key={nome} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "1px 0" }}>
            <span>{nome}</span><span style={{ color: C.ink2, fontVariantNumeric: "tabular-nums" }}>{peso}</span></div>)}
          {roteiro.avaliacao.texto && <div style={nota(3)}>{roteiro.avaliacao.texto}</div>}</div>}
        {(roteiro.secoes || []).map((s) => <div key={s.titulo}><div style={tit}>{s.titulo}</div>
          {s.itens.map((x) => <div key={x} style={{ ...nota(2), color: C.ink }}>{s.itens.length > 1 ? "• " : ""}{x}</div>)}</div>)}
        {(roteiro.avisos || []).map((x) => <div key={x} style={nota(9)}>{x}</div>)}
        {(roteiro.confirmar || []).length > 0 && <div><div style={tit}>A confirmar com a disciplina</div>
          {roteiro.confirmar.map((x) => <div key={x} style={nota(2)}>• {x}</div>)}</div>}
      </div>}
    </section>
  );
}

// registro de acertos de um bloco de questões
const BANCAS = ["", "Unifesp", "USP-SP", "Outra", "Mista"];
function FormQuestoes({ inicial, salvar, cancelar }) {
  const [feitas, setFeitas] = useState(String(inicial.feitas ?? ""));
  const [acertos, setAcertos] = useState(String(inicial.acertos ?? ""));
  const [banca, setBanca] = useState(inicial.banca || "");
  const nF = Number(feitas), nA = Number(acertos);
  const valido = feitas !== "" && acertos !== "" && Number.isInteger(nF) && Number.isInteger(nA) && nF > 0 && nA >= 0 && nA <= nF;
  const campo = { ...CAMPO, padding: "7px 8px", fontSize: 14 };
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1.3fr", gap: 6, margin: "8px 0 10px" }}>
      <label style={{ fontSize: 12, color: C.ink2 }}>Feitas<input aria-label="Questões feitas" inputMode="numeric" style={campo}
        value={feitas} onChange={(e) => setFeitas(e.target.value.replace(/\D/g, ""))} /></label>
      <label style={{ fontSize: 12, color: C.ink2 }}>Acertos<input aria-label="Acertos" inputMode="numeric" style={campo}
        value={acertos} onChange={(e) => setAcertos(e.target.value.replace(/\D/g, ""))} /></label>
      <label style={{ fontSize: 12, color: C.ink2 }}>Banca<select aria-label="Banca" style={campo} value={banca} onChange={(e) => setBanca(e.target.value)}>
        {BANCAS.map((b) => <option key={b} value={b}>{b || "não informar"}</option>)}</select></label>
      <div style={{ gridColumn: "1 / -1", display: "flex", gap: 7, alignItems: "center" }}>
        <button disabled={!valido} style={{ ...BOTAO, padding: "7px 12px", fontSize: 12.5, opacity: valido ? 1 : 0.5 }}
          onClick={() => salvar({ feitas: nF, acertos: nA, banca })}>Salvar</button>
        <button style={{ ...BOTAO2, padding: "7px 12px", fontSize: 12.5 }} onClick={cancelar}>Cancelar</button>
        {feitas !== "" && acertos !== "" && !valido && <span style={{ fontSize: 11.5, color: C.red }}>Acertos não podem passar das feitas.</span>}
      </div>
    </div>
  );
}
const pctAcerto = (r) => (r && r.feitas ? Math.round((100 * r.acertos) / r.feitas) : 0);

function Semana({ plano, cfg, registro, segAtual, concluir, desfazer, partes = null, anki, trocarBonus, manterBonus, bonusAdiado, abrirManter, leitorAnki,
  dias = [], hoje, questoes = {}, registrarQuestoes, irParaEscala, flash = null, setCfg, roteiros }) {
  const [trocaAberta, setTrocaAberta] = useState(false);
  const [infoMeta, setInfoMeta] = useState(false);
  const s = registro[segAtual] || { planejados: [], feitos: [] };
  const feitos = new Set(s.feitos);
  const todosItens = (plano.semanas[0]?.itens || []).filter((i) => !feitos.has(i.id));
  // o que está no cartão de hoje sai das listas abaixo; o resto mostra o dia sugerido
  const deHoje = dias.length && dias[0].data === hoje ? dias[0] : null;
  const idsHoje = new Set(deHoje ? deHoje.itens.map((i) => i.id) : []);
  // dia sugerido (o primeiro e o último, se o item foi dividido em partes)
  const sugerido = new Map(); dias.forEach((d) => d.itens.forEach((i) => { const s = sugerido.get(i.id); sugerido.set(i.id, s ? [s[0], d.data] : [d.data, d.data]); }));
  const feitoParcial = (id) => Object.values((s.parcial || {})[id] || {}).reduce((a, m) => a + (Number(m) || 0), 0);
  const itens = todosItens.filter((i) => !idsHoje.has(i.id)).map((i) => { const d = sugerido.get(i.id), fp = feitoParcial(i.id);
    return { ...i, sugerido: d ? d[0] : undefined, sugeridoAte: d && d[1] !== d[0] ? d[1] : undefined,
      ...(fp > 0 ? { feitoParcial: fp, minutos: Math.max(0, minutosItem(i, cfg) - fp) } : {}) }; });
  const g = (f) => itens.filter(f);
  const grupos = [
    ["Metas redistribuídas", g((i) => i.adiado > 0), C.amber],
    ["Aulas da semana", g((i) => !i.adiado && i.tipo === "aula"), areaColor("CLÍNICA")],
    ["Questões das aulas", g((i) => !i.adiado && i.tipo === "questoes"), C.card],
    ["Revisões · flashcards", g((i) => !i.adiado && i.tipo === "revisao"), C.rev],
    ["Aulas bônus", g((i) => !i.adiado && i.tipo === "bonus" && !i.baixa), C.star],
    ["Bônus de baixa prioridade", g((i) => !i.adiado && i.tipo === "bonus" && i.baixa), C.ink3],
  ];
  const sem = plano.semanas[0];
  const feitoPts = s.planejados.filter((p) => feitos.has(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
  const metaPts = s.planejados.reduce((a, p) => a + (p.peso || 0), 0);

  return (
    <div>
      {deHoje && <CartaoHoje dia={deHoje} concluir={concluir} partes={partes} cfg={cfg} anki={anki} irParaEscala={irParaEscala} flash={flash} />}
      {setCfg && <CartaoRodizio cfg={cfg} setCfg={setCfg} hoje={hoje} roteiros={roteiros} />}
      <TrocaBonus itens={todosItens.filter((i) => i.tipo === "bonus")} aberto={trocaAberta} setAberto={setTrocaAberta}
        trocar={trocarBonus} manter={manterBonus} perguntado={!!s.bonusPerguntado} />
      {sem && sem.pontos > sem.cap && (
        <div style={{ marginTop: 14 }}><Aviso>
          {(sem.feito || 0) >= sem.cap && !sem.itens.length
            ? <>O que você já fez nesta semana ({sem.feito} pontos) chegou ao que cabe nela ({sem.cap}). O que faltava foi
              para as próximas semanas.</>
            : sem.itens.some((i) => i.fixado)
            ? <>As aulas da semana e os assuntos que você manteve somam {sem.pontos} pontos, acima da capacidade de {sem.cap}.
              Eles ficam na semana; o resto foi adiado.</>
            : sem.capSemana !== undefined
            ? <>As aulas desta semana{sem.feito ? ", com o que você já fez," : ""} somam {sem.pontos} pontos, acima dos {sem.cap} que cabem
              nos dias que restam. Elas têm prioridade e ficam na semana; o resto foi para as próximas.</>
            : <>As aulas desta semana ocupam {sem.pontos} pontos, acima da capacidade de {sem.cap}. Elas têm prioridade e
              ficam na semana; o resto foi adiado. Se isso se repetir, aumente a capacidade em Dados.</>}
        </Aviso></div>
      )}
      <SecaoTitulo texto={`Meta da semana · ${feitoPts} de ${metaPts} pontos${
        sem && sem.fator < 1 ? ` · carga reduzida ${Math.round((1 - sem.fator) * 100)}%` : ""}`} />
      {(() => {
        // a meta da semana em andamento acompanha o tempo dos dias que restam (2.9.2); os números ficam à vista e a
        // explicação, atrás do "i" (3.0.1)
        const resto = sem && sem.capSemana !== undefined, mudou = s.meta0 !== undefined && s.meta0 !== metaPts;
        const tempo = sem && sem.minutos > 0 && (!sem.fixa || sem.flashDesc || resto);
        const linha = [mudou && `Meta ajustada de ${s.meta0} para ${metaPts} pontos`,
          tempo && (resto ? `${fmtMin(sem.restaMin)} para o plano nos dias que restam` : `${fmtMin(sem.minutos)} para o plano nesta semana`)].filter(Boolean);
        const explica = [resto && `Na semana em andamento, a meta usa só o tempo dos dias que restam${mudou ? "" : ` (a semana inteira teria tempo para ${sem.capSemana} pontos)`}; o que não cabe vai para as próximas semanas.`,
          mudou && !resto && `No início da semana a meta era de ${s.meta0} pontos.`,
          tempo && sem.flashDesc && `Do tempo de estudo, já estão descontados ~${fmtMin(sem.flash)} por dia para os flashcards fora das revisões (média prevista, revista a cada semana).`,
          sem && sem.provisoria && "Parte do tempo é estimada até a escala do mês sair."].filter(Boolean);
        if (!linha.length) return null;
        return <div style={{ ...nota(-4), marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ flex: 1 }}>{linha.join(" · ")}{sem && sem.provisoria ? " (estimado)" : ""}</span>
            {explica.length > 0 && <BotaoInfo aberto={infoMeta} alternar={() => setInfoMeta(!infoMeta)} rotulo="Como a meta é calculada" />}</div>
          {infoMeta && explica.length > 0 && <div style={{ marginTop: 6, paddingLeft: 10, borderLeft: `2px solid ${C.line}` }}>{explica.join(" ")}</div>}
        </div>;
      })()}
      {deHoje && itens.length > 0 && <div style={{ ...nota(-2), marginBottom: 4 }}>Restante da meta, com o dia sugerido para cada item:</div>}
      {abrirManter && <button onClick={abrirManter} style={{ border: "none", background: "none", padding: "11px 0", margin: "-14px 0 -5px",
        cursor: "pointer", color: C.acento, fontSize: 12.5, fontFamily: SANS, display: "block", textAlign: "left" }}>
        {(() => { const n = (sem ? sem.itens : []).filter((i) => i.fixado).length;
          return n ? `${n} ${n > 1 ? "assuntos mantidos" : "assunto mantido"} nesta semana · alterar` : "Manter assuntos específicos nesta semana"; })()}
      </button>}
      {leitorAnki && <BarraAnki {...leitorAnki} />}
      {todosItens.length === 0 && <Vazio texto="Semana zerada. Os objetivos da próxima aparecem no sábado." />}
      {grupos.map(([t, l, cor]) => l.length > 0 && (
        <div key={t} style={{ marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "10px 0 7px" }}>
            <span style={{ fontSize: 11.5, color: cor, textTransform: "uppercase", letterSpacing: "0.04em" }}>{t}</span>
            <span style={{ fontSize: 12, color: C.ink2 }}>
              {t === "Aulas bônus" && !trocaAberta && s.bonusPerguntado && (
                <button onClick={() => setTrocaAberta(true)} style={{ border: "none", background: "none", color: C.star,
                  fontSize: 12, marginRight: 10, cursor: "pointer", padding: 0, textDecoration: "underline" }}>trocar</button>)}
              {t === "Revisões · flashcards" && ehAndroid() && (
                <a href={ABRIR_ANKIDROID} style={{ color: C.rev, marginRight: 10, textDecoration: "none" }}>Abrir AnkiDroid</a>)}
              {l.length} · {l.reduce((a, i) => a + i.peso, 0)} pts
            </span>
          </div>
          {l.map((it) => <Item key={it.id} item={it} concluir={concluir} partes={partes} cfg={cfg} anki={anki} />)}
        </div>
      ))}
      {s.feitos.length > 0 && (<>
        <SecaoTitulo texto={`Concluídos nesta semana · ${s.feitos.length}`} />
        <div style={{ background: C.surface, padding: "8px 12px" }}>
          {s.planejados.filter((p) => feitos.has(p.id)).map((p) => (
            <Concluido key={p.id} p={p} desfazer={desfazer} peloAnki={!!(s.auto || {})[p.id]}
              idQ={"q_" + segAtual + "_" + p.id} questoes={questoes} registrarQuestoes={registrarQuestoes} />))}
        </div></>)}
      <div style={{ marginTop: 22 }}><Grafico registro={registro} segAtual={segAtual} plano={plano} /></div>
    </div>
  );
}

function Concluido({ p, desfazer, peloAnki, idQ, questoes = {}, registrarQuestoes }) {
  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState(false);
  const opc = { flex: 1, padding: "7px 8px", fontSize: 12, cursor: "pointer", fontFamily: SANS,
    background: "transparent", border: `1px solid ${C.line}`, color: C.ink2, lineHeight: 1.3 };
  // acertos: nas questões pós-aula e nas revisões (que trazem questões de apoio)
  const comQuestoes = registrarQuestoes && (p.tipo === "questoes" || p.tipo === "revisao");
  const reg = comQuestoes ? questoes[idQ] : null;
  return (
    <div style={{ padding: "5px 0", borderBottom: aberto || form ? `1px solid ${C.line}` : "none" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button onClick={() => setAberto(!aberto)} aria-label="Opções" title="Desfazer marcação"
          style={{ width: 21, height: 21, flexShrink: 0, cursor: "pointer",
            border: `1px solid ${aberto ? C.acento : C.line}`, background: "transparent", borderRadius: 4,
            color: aberto ? C.acento : C.ink2, fontSize: 12, lineHeight: 1, padding: 0 }}>✕</button>
        <span style={{ fontSize: 13, color: C.ink2, lineHeight: 1.4, textDecoration: "line-through", flex: 1 }}>
          {p.tema} <span style={{ color: C.ink2 }}>· {p.peso} pts</span>
        </span>
        {peloAnki && <span style={{ fontSize: 11.5, color: C.card, whiteSpace: "nowrap" }}>pelo Anki</span>}
        {comQuestoes && !form && (
          <button onClick={() => setForm(true)} style={{ border: "none", background: "none", padding: 0, cursor: "pointer",
            fontSize: 11.5, fontFamily: SANS, whiteSpace: "nowrap", color: reg ? C.ok : C.card }}>
            {reg ? `${reg.acertos}/${reg.feitas} · ${pctAcerto(reg)}%` : "acertos"}</button>)}
      </div>
      {form && <div style={{ marginLeft: 31 }}>
        <FormQuestoes inicial={reg || { feitas: "", acertos: "" }}
          salvar={(v) => { registrarQuestoes(idQ, { ...v, blocoId: String(p.id).split(":")[0], tema: p.tema, etapa: p.rotulo,
            em: (reg && reg.em) || hojeISO() }); setForm(false); }}
          cancelar={() => setForm(false)} />
        {reg && <button style={{ border: "none", background: "none", padding: 0, margin: "-4px 0 8px", cursor: "pointer",
          fontSize: 11.5, color: C.red, fontFamily: SANS }} onClick={() => { registrarQuestoes(idQ, null); setForm(false); }}>apagar registro</button>}
      </div>}
      {aberto && (
        <div style={{ display: "flex", gap: 7, margin: "8px 0 10px 31px" }}>
          <button style={opc} onClick={() => { desfazer(p, "pendencia"); setAberto(false); }}>
            Voltar às pendências<br /><span style={{ color: C.ink3 }}>fica nesta semana</span>
          </button>
          <button style={opc} onClick={() => { desfazer(p, "remover"); setAberto(false); }}>
            Tirar da semana<br /><span style={{ color: C.ink3 }}>reagenda para outra</span>
          </button>
        </div>
      )}
    </div>
  );
}

function LinhaAnki({ item, cfg, anki }) {
  const decks = (cfg.ankiMapa || {})[item.blocoId] || [];
  const st = anki[item.blocoId];
  if (!decks.length && !(st && st.app)) return null;
  if (!st) return <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 4 }}>{cfgCartoes(cfg).ativo ? "Flashcards: nenhum cartão nos baralhos desta aula" : "Anki: ainda sem leitura deste baralho"}</div>;
  const zerado = st.pend === 0;
  return (
    <div style={{ fontSize: 11.5, marginTop: 4, color: zerado ? C.ok : C.card }}>
      {st.app ? "Flashcards" : "Anki"}: {zerado ? "nenhum cartão pendente" : `${st.pend} cartões pendentes`}
      {st.rev > 0 && <span style={{ color: C.ink2 }}> · {st.rev} revisados na semana</span>}
      {!st.app && <span style={{ color: C.ink2 }}> · lido {horaCurta(st.em)}</span>}
    </div>
  );
}

// botão de marcar com área de toque de 44 × 44 px (2.9.3); o desenho continua do tamanho de antes e a margem negativa
// mantém o lugar dele na linha
function BotaoMarcar({ onClick, rotulo, cor, tam = 24, raio = 6, topo = 0, fonte = 13.5 }) {
  const folga = (44 - tam) / 2;
  return (
    <button onClick={onClick} aria-label={rotulo} style={{ width: 44, height: 44, margin: `${topo - folga}px ${-folga}px ${-folga}px`, padding: 0,
      border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
      <span style={{ width: tam, height: tam, boxSizing: "border-box", border: `1.5px solid ${cor}`, borderRadius: raio, color: cor, fontSize: fonte,
        lineHeight: 1, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: SANS }}>✓</span>
    </button>);
}
// texto que funciona como botão (ex.: "concluir tudo"), com área de toque mais alta sem mudar o desenho
const LINK_TOQUE = { padding: "12px 8px", margin: "-12px -8px", position: "relative" };

function Item({ item, concluir, partes = null, cfg, anki }) {
  const cor = item.tipo === "bonus" ? (item.baixa ? C.ink3 : C.star)
    : item.tipo === "questoes" ? C.card : item.tipo === "revisao" ? C.rev : areaColor(item.area);
  const soParte = !!(partes && item.partes > 1 && item.parte < item.partes);
  const link = { border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 11.5, fontFamily: SANS };
  return (
    <div style={{ background: C.surface, borderLeft: `3px solid ${item.adiado > 0 ? C.amber : cor}`, borderRadius: 10,
      marginBottom: 7, padding: "11px 12px", display: "flex", gap: 11, alignItems: "flex-start" }}>
      {/* parte que não é a última: o ✓ guarda só esta parte; "concluir tudo" fecha o item */}
      <BotaoMarcar onClick={() => (soParte ? partes.concluir(item) : concluir(item))} rotulo={soParte ? `Concluir parte ${item.parte} de ${item.partes}` : "Concluir"}
        cor={cor} tam={24} topo={0} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, color: cor, fontWeight: 600, marginBottom: 2 }}>
          Semana {item.semana} · {item.rotulo}
          {item.atraso > 0 && <span style={{ color: C.amber }}> · {item.atraso}d de atraso</span>}
          {item.atrasada && <span style={{ color: C.amber }}> · aula atrasada</span>}
          {item.fixado && <span style={{ color: C.ok }}> · mantido nesta semana</span>}
        </div>
        <div style={{ fontSize: 14.5, lineHeight: 1.3 }}>{item.tema}</div>
        <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 3 }}>
          {item.peso} pts{cfg && ` · ${fmtMin(item.minutos ?? minutosItem(item, cfg))}${item.feitoParcial > 0 && !item.partes ? " restantes" : ""}`}
          {item.partes > 1 && <span style={{ color: C.ink }}> · parte {item.parte} de {item.partes} (de {fmtMin(item.total)}{item.feitoParcial > 0 ? " restantes" : ""})</span>}
          {item.feitoParcial > 0 && <span> · {fmtMin(item.feitoParcial)} já feitos{partes && <> (<button style={link} onClick={() => partes.desfazer(item)}>desfazer</button>)</>}</span>}
          {item.sugerido && <span style={{ color: C.acento }}> · {nomeDia(item.sugerido)}{item.sugeridoAte ? ` a ${nomeDia(item.sugeridoAte)} (em partes)` : ""}</span>}
          {item.excede && <span style={{ color: C.amber }}> · além do tempo do dia</span>}
          {item.questoes > 0 && item.tipo !== "revisao" && ` · ${item.questoes} questões`}
          {item.tipo === "revisao" && item.questoes > 0 && ` · ${item.questoes} questões de apoio`}
          {item.adiado > 0 && <span style={{ color: item.adiado >= 3 ? C.red : C.amber }}> · adiada {item.adiado}×</span>}
        </div>
        {soParte && <div style={{ marginTop: 4 }}><button style={{ ...link, ...LINK_TOQUE }} onClick={() => concluir(item)}>concluir tudo</button></div>}
        {item.tipo === "revisao" && cfg && anki && <LinhaAnki item={item} cfg={cfg} anki={anki} />}
      </div>
    </div>
  );
}
