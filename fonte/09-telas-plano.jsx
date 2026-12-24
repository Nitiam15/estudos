/* ---------- GRÁFICO ---------- */
function Grafico({ registro, segAtual, plano }) {
  const [info, setInfo] = useState(false);
  const pts = (arr) => arr.reduce((a, p) => a + (p.peso || 0), 0);
  const dados = [];
  Object.keys(registro).sort().forEach((k) => {
    const r = registro[k];
    dados.push({ k, total: pts(r.planejados), feitos: pts(r.planejados.filter((p) => r.feitos.includes(p.id))),
      atual: k === segAtual, previsto: false, fechada: !!r.fechada });
  });
  // semanas futuras já demarcadas até o fim do ano
  const fimAno = segAtual.slice(0, 4) + "-12-31";
  plano.semanas.slice(1).forEach((s) => {
    if (s.seg > fimAno) return;
    dados.push({ k: s.seg, total: s.pontos, feitos: 0, atual: false, previsto: true, fator: s.fator });
  });
  if (!dados.length) return null;

  const max = Math.max(...dados.map((d) => d.total), 1);
  const L = 15, H = 92, G = 5;
  const W = dados.length * (L + G);
  // o desenho encolhe para caber em ~380 px: a fonte cresce na mesma proporção (≥ 10 px na tela) e os rótulos ficam
  // a cada "passo" semanas para não se encavalarem (2.9.3; antes, 7 unidades viravam 3-4 px num ano inteiro)
  const fsRot = Math.max(7, (10 * (W + 14)) / 380), passoRot = Math.max(1, Math.ceil((fsRot * 1.25) / (L + G)));
  const altRot = 14 + fsRot * 2.6;
  const totFeitos = dados.filter((d) => !d.previsto).reduce((a, d) => a + d.feitos, 0);
  const totFalta = dados.filter((d) => d.fechada).reduce((a, d) => a + d.total - d.feitos, 0);
  const totPend = dados.filter((d) => !d.previsto && !d.fechada).reduce((a, d) => a + d.total - d.feitos, 0);
  const totPrev = dados.filter((d) => d.previsto).reduce((a, d) => a + d.total, 0);

  return (
    <div style={{ background: C.surface, padding: "13px 13px 11px", marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 11 }}>
        <span style={{ fontSize: 13, fontWeight: 600 }}>Pontos por semana</span>
        <span style={{ fontSize: 11.5, color: C.ink2 }}>início de cada semana</span>
      </div>
      <svg width="100%" viewBox={`-14 0 ${W + 14} ${H + altRot}`} style={{ display: "block" }}>
        {dados.map((d, i) => {
          const x = i * (L + G), hT = (d.total / max) * H, hF = (d.feitos / max) * H;
          return (<g key={d.k}>
            {/* cumprido: verde · não cumprido (semana fechada): vermelho · em aberto e previsto: só contorno */}
            {d.fechada && hT > hF && <rect x={x} y={H - hT} width={L} height={hT - hF} fill={C.falta} />}
            {hF > 0 && <rect x={x} y={H - hF} width={L} height={hF} fill={C.cumprido} />}
            <rect x={x + 0.5} y={H - hT + 0.5} width={L - 1} height={Math.max(0, hT - 1)} fill="none" stroke={C.contorno}
              strokeWidth="1" strokeDasharray={d.previsto && d.fator < 1 ? "2 2" : "0"} />
            {d.atual && <rect x={x} y={H + 3} width={L} height={2} fill={C.acento} />}
            {(i % passoRot === 0 || d.atual) && <text x={x + L / 2} y={H + 12} textAnchor="end" fontSize={fsRot} fontFamily={SANS}
              fill={d.atual ? C.acento : C.ink2} fontWeight={d.atual ? 600 : 400}
              transform={`rotate(-60 ${x + L / 2} ${H + 12})`}>{fmtCurto(d.k)}</text>}
          </g>);
        })}
      </svg>
      <div style={{ display: "flex", gap: 14, marginTop: 9, fontSize: 12, color: C.ink2, flexWrap: "wrap", alignItems: "center" }}>
        <Leg cor={C.cumprido} t={`${totFeitos} cumpridos`} />
        <Leg cor={C.falta} t={`${totFalta} não cumpridos`} />
        <Leg contorno t={`${totPend} em aberto · ${totPrev} previstos`} />
        <span style={{ marginLeft: "auto" }}><BotaoInfo aberto={info} alternar={() => setInfo(!info)} rotulo="Como ler o gráfico" /></span>
      </div>
      {info && <div style={{ fontSize: 12, color: C.ink2, marginTop: 7, lineHeight: 1.45 }}>
        Verde é o cumprido; vermelho, o que ficou por fazer em semanas já fechadas; a parte só com contorno ainda está por fazer.
        Contorno tracejado marca carga reduzida.
      </div>}
    </div>
  );
}
const Leg = ({ cor, t, contorno }) => (
  <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
    <span style={{ width: 10, height: 10, display: "inline-block",
      background: contorno ? "transparent" : cor, border: contorno ? `1px solid ${C.contorno}` : "none", borderRadius: 2 }} />{t}</span>);

/* ---------- PLANO ---------- */
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const COR_MARCA = { pd: C.amber, pn: C.red, fo: C.ok, se: C.ink3 };
const SIGLA_MARCA = { pd: "PD", pn: "PN", fo: "F", se: "×" };
// escala do mês: toque no dia para alternar entre plantão diurno, plantão noturno/24 h, folga, sem estudo e nada
function CalendarioEscala({ cfg, escala, hoje, marcarDia, confirmarMes, irParaDados }) {
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [a, m] = mes.split("-").map(Number);
  const primeiro = `${mes}-01`, nDias = new Date(a, m, 0).getDate(), vazio = parse(primeiro).getDay();
  const blocosInt = blocosInternato(cfg);
  const dias = Array.from({ length: nDias }, (_, i) => {
    const d = `${mes}-${String(i + 1).padStart(2, "0")}`;
    const info = infoDia(d, cfg, escala, blocosInt);
    return { ...info, cap: Math.round(info.min * fatorCarga(sabado(d), cfg)) };
  });
  const blocosMes = blocosInt.filter((b) => b.ini <= `${mes}-${String(nDias).padStart(2, "0")}` && b.fim >= primeiro);
  const perfis = perfisDe(cfg);
  const esperados = blocosMes.some((b) => (perfis[b.perfil] || {}).plantoesSemana > 0);
  const lancada = mesConfirmado(escala, primeiro);
  const mudar = (k) => { const d = new Date(a, m - 1 + k, 1); setMes(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`); };
  const total = dias.reduce((s, d) => s + d.cap, 0);
  const seta = { ...BOTAO2, padding: "4px 12px", fontSize: 17, lineHeight: 1, minWidth: 44, minHeight: 44 };
  return (
    <div style={{ ...CARTAO, padding: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button aria-label="Mês anterior" style={seta} onClick={() => mudar(-1)}>‹</button>
        <span style={{ fontFamily: SERIF, fontSize: 16 }}>{MESES[m - 1]} de {a}</span>
        <button aria-label="Próximo mês" style={seta} onClick={() => mudar(1)}>›</button>
      </div>
      <div style={{ ...nota(8), textAlign: "center" }}>
        {blocosMes.length ? blocosMes.map((b) => `${b.nome} (${perfis[b.perfil] ? perfis[b.perfil].nome : b.perfil})`).join(" · ")
          : cfg.internato ? "Nenhum bloco do internato neste mês" : "Internato ainda não configurado"}
        {" · "}{fmtMin(total)} no mês
      </div>
      <div role="grid" aria-label="Escala do mês" style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 3, marginTop: 10 }}>
        {DIA_SEM.map((d) => <div key={d} style={{ fontSize: 11.5, color: C.ink2, textAlign: "center", paddingBottom: 2 }}>{d}</div>)}
        {Array.from({ length: vazio }, (_, i) => <div key={"v" + i} />)}
        {dias.map((d) => {
          const k = SEQUENCIA_MARCAS.indexOf(d.marca || ""), prox = SEQUENCIA_MARCAS[(k + 1) % SEQUENCIA_MARCAS.length];
          const cor = COR_MARCA[d.marca] || (d.tipo === "pos" ? C.card : C.line);
          return (
            <button key={d.data} onClick={() => marcarDia(d.data, prox)}
              aria-label={`${Number(d.data.slice(8))}: ${d.marca ? MARCAS[d.marca] : TIPO_DIA[d.tipo] || "dia comum"}, ${d.cap} minutos`}
              style={{ background: d.data === hoje ? C.acentoSuave : C.noite, border: `1px solid ${cor}`, borderRadius: 6,
                padding: "4px 0 3px", cursor: "pointer", color: C.ink, fontFamily: SANS, minHeight: 50 }}>
              <div style={{ fontSize: 12.5, fontWeight: d.data === hoje ? 700 : 500 }}>{Number(d.data.slice(8))}</div>
              <div style={{ fontSize: 11, color: COR_MARCA[d.marca] || (d.tipo === "pos" ? C.card : C.ink3), fontWeight: 600, minHeight: 12 }}>
                {d.marca ? SIGLA_MARCA[d.marca] : d.tipo === "pos" ? "pós" : ""}</div>
              <div style={{ fontSize: 11, color: d.provisorio ? C.amber : C.ink2 }}>{d.cap}</div>
            </button>);
        })}
      </div>
      <div style={{ ...nota(9), display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
        <span><b style={{ color: C.amber }}>PD</b> plantão diurno</span><span><b style={{ color: C.red }}>PN</b> noturno ou 24 h</span>
        <span><b style={{ color: C.card }}>pós</b> pós-plantão</span><span><b style={{ color: C.ok }}>F</b> folga</span>
        <span><b style={{ color: C.ink3 }}>×</b> sem estudo</span><span>número: minutos de estudo</span>
      </div>
      <div style={{ marginTop: 10, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
        <Opcao marcada={lancada} aoMudar={(v) => confirmarMes(mes, v)}>Escala de {MESES[m - 1]} lançada</Opcao>
        <div style={nota(6)}>
          {lancada ? "Dias sem marca contam como dias comuns do bloco."
            : esperados ? `Até a escala sair, o app desconta os plantões esperados do bloco e planeja com ${Math.round(MARGEM_SEM_ESCALA * 100)}% (minutos em amarelo). Marcar um dia já dá o mês como lançado.`
              : "Marque os plantões quando a escala sair. Marcar um dia já dá o mês como lançado."}
        </div>
        {!cfg.internato && <button style={{ ...BOTAO2, marginTop: 10, width: "100%" }} onClick={irParaDados}>
          Configurar os blocos do internato</button>}
      </div>
    </div>
  );
}

function PlanoSemanal({ plano, segAtual, cfg, escala = {}, hoje, marcarDia, confirmarMes, irParaDados }) {
  return (
    <div>
      {marcarDia && <><SecaoTitulo texto="Escala do internato" />
        <CalendarioEscala cfg={cfg} escala={escala} hoje={hoje} marcarDia={marcarDia} confirmarMes={confirmarMes} irParaDados={irParaDados} /></>}
      <SecaoTitulo texto="Próximas 14 semanas" />
      {plano.semanas.slice(0, 14).map((s) => {
        const cont = (t) => s.itens.filter((i) => i.tipo === t);
        const atual = s.seg === segAtual;
        return (
          <div key={s.seg} style={{ background: C.surface, marginBottom: 7, padding: "11px 12px",
            outline: atual ? `1.5px solid ${C.acento}` : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12,
              color: atual ? C.acento : C.ink2, marginBottom: 8, fontWeight: atual ? 600 : 400 }}>
              <span>{rotuloSemana(s.seg)}{atual ? " · atual" : ""}</span>
              <span>{s.pontos}/{s.cap} pts{cfg.internato && s.minutos ? ` · ${fmtMin(s.minutos)}` : ""}{s.provisoria ? " · estimada" : ""}{s.fator < 1 ? " · reduzida" : ""}</span>
            </div>
            {cont("aula").map((i) => (
              <div key={i.id} style={{ fontSize: 13.5, lineHeight: 1.5, display: "flex", gap: 7 }}>
                <span style={{ width: 3, background: areaColor(i.area), flexShrink: 0 }} /><span>{i.tema}</span>
              </div>))}
            <div style={nota(6)}>
              {cont("questoes").length} questões · {cont("revisao").length} revisões · {cont("bonus").length} bônus
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- BÔNUS ---------- */
const BONUS_VISIVEIS = 8;   // da fila prioritária, as primeiras à vista (3.0.1); o resto num toque
function Bonus({ bonus, cfg, setCfg, toggle }) {
  const [verTudo, setVerTudo] = useState(false);
  const [verFila, setVerFila] = useState(false);
  const [info, setInfo] = useState(false);
  const peso = (x) => pesoBonus(x, cfg);
  const ord = (a, b) => peso(b) - peso(a) || Number(a.semana) - Number(b.semana);
  const pend = bonus.filter((x) => !x.feito && peso(x) >= 2).sort(ord);
  const baixa = bonus.filter((x) => !x.feito && peso(x) <= 1).sort(ord);
  const bf = (a) => ({ flex: 1, padding: "9px 6px", fontSize: 12.5, cursor: "pointer", fontFamily: SANS,
    border: `1px solid ${a ? C.acento : C.line}`, background: a ? C.acentoSuave : "transparent", color: a ? C.acento : C.ink2, fontWeight: a ? 600 : 400 });
  return (
    <div>
      <SecaoTitulo texto="Banca de referência" />
      <div style={CARTAO}>
        <div style={{ display: "flex", gap: 7 }}>
          {[["usp", "USP-SP"], ["unifesp", "Unifesp"], ["ambas", "Ambas"]].map(([k, l]) => (
            <button key={k} onClick={() => setCfg({ ...cfg, bancaFoco: k })} style={bf(cfg.bancaFoco === k)}>{l}</button>))}
        </div>
        <div style={{ ...nota(10), display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ flex: 1 }}>{pend.length} bônus prioritárias · {baixa.length} de baixa prioridade</span>
          <BotaoInfo aberto={info} alternar={() => setInfo(!info)} rotulo="Como as bônus entram na agenda" />
        </div>
        {info && <div style={{ ...nota(6), paddingLeft: 10, borderLeft: `2px solid ${C.line}` }}>
          Todas entram na agenda a 3 pontos cada; as de até uma estrela só depois que as demais couberem. Uma estrela
          significa duas ou três questões entre 2021 e 2025; nenhuma estrela, menos de duas naquela banca. São o fim da
          fila, não conteúdo descartado.
        </div>}
      </div>
      <SecaoTitulo texto="Fila de aulas bônus" />
      {(verFila ? pend : pend.slice(0, BONUS_VISIVEIS)).map((x) => (
        <div key={x.id} style={{ background: C.surface, padding: "10px 12px", marginBottom: 6, borderLeft: `3px solid ${C.star}`,
          display: "flex", gap: 11, alignItems: "flex-start" }}>
          <BotaoMarcar onClick={() => toggle(x.id)} rotulo={`Marcar ${x.nome} como feita`} cor={C.star} tam={24} raio={4} topo={1} fonte={13} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 14, lineHeight: 1.35 }}>{x.nome}</div>
            <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 3 }}>
              Semana {x.semana} · <span style={{ color: C.star }}>{"★".repeat(peso(x))}</span>
              {cfg.bancaFoco === "ambas" && <span> · USP {x.usp || "–"} / Unifesp {x.uni || "–"}</span>}
              {x.extra && <span style={{ color: C.amber }}> · semana estimada</span>}
            </div>
          </div>
        </div>))}
      {pend.length > BONUS_VISIVEIS && <button onClick={() => setVerFila(!verFila)} aria-expanded={verFila}
        style={{ ...BOTAO2, width: "100%", marginTop: 2, borderColor: C.line, color: C.ink2, fontSize: 13 }}>
        {verFila ? "Mostrar só as primeiras" : `Ver as outras ${pend.length - BONUS_VISIVEIS} da fila`}</button>}
      {pend.length === 0 && <Vazio texto="Nenhuma bônus prioritária pendente." />}
      <SecaoTitulo texto={`Baixa prioridade · ${baixa.length}`} />
      <div style={{ background: C.surface, padding: "11px 12px" }}>
        <button onClick={() => setVerTudo(!verTudo)} style={{ border: "none", background: "none", color: C.acento,
          fontSize: 13, cursor: "pointer", padding: 0, textDecoration: "underline", minHeight: 44, display: "block" }}>{verTudo ? "ocultar" : "mostrar lista"}</button>
        {verTudo && <div style={{ marginTop: 9 }}>{baixa.map((x) => (
          <div key={x.id} style={{ display: "flex", gap: 9, alignItems: "flex-start", marginTop: 7 }}>
            <BotaoMarcar onClick={() => toggle(x.id)} rotulo={`Marcar ${x.nome} como feita`} cor={C.line} tam={20} raio={3} topo={1} fonte={12} />
            <div style={{ fontSize: 13, color: C.ink2, lineHeight: 1.4 }}>
              {x.nome}<span style={{ color: C.ink3 }}> · S{x.semana}</span>
              {peso(x) === 1 && <span style={{ color: C.star }}> ★</span>}
            </div>
          </div>))}</div>}
      </div>
    </div>
  );
}

/* ---------- MAPA ---------- */
// desempenho em questões: totais por grande área e por banca, e registro de um bloco avulso
function Desempenho({ blocos, questoes = {}, registrarQuestoes }) {
  const [novo, setNovo] = useState(false);
  const [tema, setTema] = useState("");
  const porId = Object.fromEntries(blocos.map((b) => [b.id, b]));
  const regs = Object.entries(questoes).map(([id, r]) => ({ id, ...r, area: (porId[r.blocoId] || {}).area || r.area || "OUTRAS" }));
  const soma = (l) => l.reduce((a, r) => ({ feitas: a.feitas + (r.feitas || 0), acertos: a.acertos + (r.acertos || 0) }), { feitas: 0, acertos: 0 });
  const areas = [...Object.keys(AREAS), "OUTRAS"].map((a) => [a, soma(regs.filter((r) => r.area === a))]).filter(([, t]) => t.feitas > 0);
  const bancas = BANCAS.filter(Boolean).map((b) => [b, soma(regs.filter((r) => r.banca === b))]).filter(([, t]) => t.feitas > 0);
  const geral = soma(regs);
  const linha = (rot, t, cor) => (
    <div key={rot} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, marginBottom: 5 }}>
      <span style={{ width: 92, color: cor || C.ink2, flexShrink: 0 }}>{rot}</span>
      <span style={{ flex: 1, height: 6, background: C.line, borderRadius: 3 }}>
        <span style={{ display: "block", width: pctAcerto(t) + "%", height: "100%", background: corDoProgresso(pctAcerto(t) / 100), borderRadius: 3 }} /></span>
      <span style={{ width: 92, textAlign: "right", color: C.ink2, flexShrink: 0 }}>{t.acertos}/{t.feitas} · {pctAcerto(t)}%</span>
    </div>);
  return (
    <>
      <SecaoTitulo texto={`Desempenho em questões${geral.feitas ? ` · ${pctAcerto(geral)}% de ${geral.feitas}` : ""}`} />
      <div style={CARTAO}>
        {!geral.feitas && <div style={nota(0)}>Nenhum bloco registrado ainda. Ao concluir questões ou revisões na aba Semana,
          toque em “acertos”; ou registre aqui um bloco avulso.</div>}
        {areas.map(([a, t]) => linha(a.charAt(0) + a.slice(1).toLowerCase(), t, areaColor(a)))}
        {bancas.length > 0 && <div style={{ borderTop: `1px solid ${C.line}`, margin: "8px 0", paddingTop: 8 }}>
          {bancas.map(([b, t]) => linha(b, t))}</div>}
        {!novo ? <button style={{ ...BOTAO2, marginTop: 8, width: "100%" }} onClick={() => setNovo(true)}>Registrar bloco avulso</button>
          : <div style={{ marginTop: 8 }}>
            <select aria-label="Tema" style={CAMPO} value={tema} onChange={(e) => setTema(e.target.value)}>
              <option value="">Escolha o tema</option>
              {blocos.map((b) => <option key={b.id} value={b.id}>{b.semana} · {b.tema}</option>)}
            </select>
            {tema && <FormQuestoes inicial={{}} cancelar={() => { setNovo(false); setTema(""); }}
              salvar={(v) => { const b = porId[tema];
                registrarQuestoes("q_avulso_" + Date.now().toString(36), { ...v, blocoId: b.id, tema: b.tema, area: b.area, etapa: "avulso" });
                setNovo(false); setTema(""); }} />}
            {!tema && <button style={{ ...BOTAO2, marginTop: 8 }} onClick={() => setNovo(false)}>Cancelar</button>}
          </div>}
      </div>
    </>
  );
}

function Mapa({ blocos, recuar, avancar, cfg, adiados, questoes = {}, registrarQuestoes }) {
  const passo = { width: 34, height: 34, borderRadius: 8, border: `1px solid ${C.line}`, background: "transparent", color: C.ink,
    fontSize: 17, lineHeight: 1, cursor: "pointer", padding: 0, fontFamily: SANS };
  const [verConcluidas, setVerConcluidas] = useState(false);
  const [verFuturas, setVerFuturas] = useState(false);
  // cada semana fechada numa linha (temas e %), aberta com um toque; a atual começa aberta (3.0.1)
  const [abertas, setAbertas] = useState(() => new Set([cfg.semanaAtual]));
  const alternarSemana = (n) => setAbertas((a) => { const x = new Set(a); x.has(n) ? x.delete(n) : x.add(n); return x; });
  const porSemana = {};
  blocos.forEach((b) => (porSemana[b.semana] ||= []).push(b));
  // acerto acumulado de cada tema
  const acerto = {};
  Object.values(questoes).forEach((r) => { const t = (acerto[r.blocoId] ||= { feitas: 0, acertos: 0 }); t.feitas += r.feitas || 0; t.acertos += r.acertos || 0; });
  return (
    <div>
      {registrarQuestoes && <Desempenho blocos={blocos} questoes={questoes} registrarQuestoes={registrarQuestoes} />}
      <SecaoTitulo texto={`${Object.keys(porSemana).length} semanas · você está na ${cfg.semanaAtual}`} />
      <div style={{ fontSize: 12, color: C.ink2, margin: "-2px 0 10px", lineHeight: 1.5 }}>
        Em cada matéria, + marca a etapa atual como feita e − desmarca a última, restaurando as datas anteriores.
      </div>
      {(() => { const n = Object.values(porSemana).filter((l) => l.every((b) => b.etapa >= CONCLUIDO)).length;
        return n > 0 && <button onClick={() => setVerConcluidas(!verConcluidas)} aria-expanded={verConcluidas}
          style={{ ...BOTAO2, width: "100%", marginBottom: 10, borderColor: C.line, color: C.ink2, fontSize: 13 }}>
          {verConcluidas ? `Esconder as ${n} semanas concluídas` : `Mostrar as ${n} semanas concluídas`}</button>; })()}
      {(() => {
        // semanas com o que fazer: até 2 depois da atual à vista; as seguintes num toque (3.0.1)
        const comAfazer = Object.keys(porSemana).sort().filter((s) => verConcluidas || !porSemana[s].every((b) => b.etapa >= CONCLUIDO));
        const longe = comAfazer.filter((s) => Number(s) > cfg.semanaAtual + 2);
        const lista = verFuturas ? comAfazer : comAfazer.filter((s) => Number(s) <= cfg.semanaAtual + 2);
        return <>{lista.map((s) => {
        const itens = porSemana[s];
        const media = itens.reduce((x, b) => x + Math.min(b.etapa, CONCLUIDO), 0) / (itens.length * CONCLUIDO);
        const atual = Number(s) === cfg.semanaAtual, aberta = abertas.has(Number(s));
        return (
          <div key={s} style={{ background: C.surface, marginBottom: 6, borderRadius: 12, outline: atual ? `1.5px solid ${C.acento}` : "none" }}>
            <button onClick={() => alternarSemana(Number(s))} aria-expanded={aberta}
              style={{ display: "block", width: "100%", border: "none", background: "none", padding: "10px 12px 9px", cursor: "pointer",
                textAlign: "left", color: "inherit", fontFamily: SANS, minHeight: 44 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: atual ? C.acento : C.ink2 }}>
                <span>Semana {s}{atual ? " · atual" : ""}</span><span>{Math.round(media * 100)}% <span aria-hidden="true">{aberta ? "▾" : "▸"}</span></span>
              </div>
              {!aberta && <div style={{ fontSize: 13, color: C.ink, marginTop: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {itens.map((b) => b.tema).join(" · ")}</div>}
              <div style={{ height: 3, background: C.line, marginTop: 6 }}>
                <div style={{ width: media * 100 + "%", height: "100%", background: C.acento }} />
              </div>
            </button>
            {aberta && <div style={{ padding: "0 12px 8px" }}>{itens.map((b) => (
              <div key={b.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 13.5, lineHeight: 1.45, marginBottom: 5 }}>
                <span style={{ borderLeft: `3px solid ${areaColor(b.area)}`, paddingLeft: 7 }}>
                  {b.tema}{adiados[b.id + ":" + b.etapa] ? <span style={{ color: C.amber }}> · adiada {adiados[b.id + ":" + b.etapa]}×</span> : null}
                  {acerto[b.id] && acerto[b.id].feitas > 0 ? <span style={{ color: corDoProgresso(pctAcerto(acerto[b.id]) / 100), fontSize: 11.5 }}> · {pctAcerto(acerto[b.id])}% em {acerto[b.id].feitas}</span> : null}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
                  <button onClick={() => recuar(b.id)} disabled={b.etapa === 0} aria-label="Recuar etapa" title="Desmarcar a última etapa"
                    style={{ ...passo, opacity: b.etapa === 0 ? 0.3 : 1 }}>−</button>
                  <span style={{ fontSize: 11.5, whiteSpace: "nowrap", minWidth: 78, textAlign: "center",
                    color: b.etapa >= CONCLUIDO ? C.ok : b.etapa === 0 ? C.red : C.ink2 }}>
                    {b.etapa >= CONCLUIDO ? "concluído" : b.etapa === 0 ? "aula pendente" : ESCADA[b.etapa].nome.replace("Revisão ", "R ").replace("Questões pós-aula", "questões")}
                  </span>
                  <button onClick={() => avancar(b.id)} disabled={b.etapa >= CONCLUIDO} aria-label="Avançar etapa" title="Marcar a etapa atual como feita"
                    style={{ ...passo, opacity: b.etapa >= CONCLUIDO ? 0.3 : 1 }}>+</button>
                </span>
              </div>))}</div>}
          </div>);
      })}
        {longe.length > 0 && <button onClick={() => setVerFuturas(!verFuturas)} aria-expanded={verFuturas}
          style={{ ...BOTAO2, width: "100%", marginTop: 2, borderColor: C.line, color: C.ink2, fontSize: 13 }}>
          {verFuturas ? "Esconder as semanas seguintes" : `Mostrar as ${longe.length} semanas seguintes (${Number(longe[0])} a ${Number(longe[longe.length - 1])})`}</button>}
        </>;
      })()}
    </div>
  );
}
