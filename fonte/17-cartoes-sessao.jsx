/* ============================================================
   FLASHCARDS — interface
   ============================================================ */
// o cartão é desenhado num shadow DOM: o CSS dos tipos de nota do Anki não vaza para o app (nem o do app para o cartão)
const CSS_CARTAO = `:host{display:block}
.card{font-family:${SANS};font-size:20px;line-height:1.45;text-align:center;color:${C.ink};background:transparent;padding:4px 2px;overflow-wrap:anywhere}
img{max-width:100%;height:auto;border-radius:6px;cursor:zoom-in} .cloze{font-weight:700;color:${C.card}}
hr#answer{border:none;border-top:1px solid ${C.line};margin:14px 0} a{color:${C.acento}}
table{margin:auto;border-collapse:collapse} td,th{border:1px solid ${C.line};padding:4px 6px}
details{margin-top:6px} summary{cursor:pointer;color:${C.ink2};font-size:.8em}
.anotacoes{margin-top:16px;padding:8px 11px;border-left:3px solid ${C.acento};background:rgba(255,255,255,.04);border-radius:4px;text-align:left;font-size:.85em}
.anotacoes-titulo{font-size:.75em;color:${C.ink2};margin-bottom:3px;letter-spacing:.02em}`;
// O CSS padrão dos tipos de nota do Anki (".card { color: black; background-color: white }") passa a seguir o tema
// escuro do app, em vez de um cartão branco sobre o fundo escuro; um CSS com outras cores fica como o baralho definiu.
function cssPadraoAnki(css) {
  return [...String(css || "").matchAll(/(^|[\s,}])\.card\s*\{([^}]*)\}/gi)].some((m) =>
    /(^|[;\s{])color\s*:\s*(black|#000(000)?)\s*(;|$)/i.test(m[2]) && /background(-color)?\s*:\s*(white|#fff(fff)?)\s*(;|$)/i.test(m[2]));
}
const CSS_TEMA_ESCURO = `\n.card{color:${C.ink}!important;background-color:transparent!important} .cloze{color:${C.card}!important}`;
function HtmlCartao({ html, css, ampliar }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const raiz = el.shadowRoot || el.attachShadow({ mode: "open" });
    raiz.innerHTML = `<style>${CSS_CARTAO}\n${String(css || "").replace(/<\/style/gi, "")}${cssPadraoAnki(css) ? CSS_TEMA_ESCURO : ""}</style><div class="card nightMode night_mode">${prepararHtml(html)}</div>`;
    let vivo = true;
    raiz.querySelectorAll("img[data-nome]").forEach(async (img) => {
      const nome = decod(img.getAttribute("data-nome") || "");
      img.alt = nome;
      if (ampliar) img.addEventListener("click", () => img.src && ampliar(img.src));
      const u = nome ? await Cartoes.urlMidia(nome) : null;
      if (vivo && u) img.src = u;
    });
    return () => { vivo = false; };
  }, [html, css, ampliar]);
  return <div ref={ref} />;
}
// oclusão de imagem: formas sobre a imagem (coordenadas relativas, de 0 a 1, ou em pixels nas versões antigas)
function OclusaoImagem({ o, ampliar }) {
  const [url, setUrl] = useState(null), [tam, setTam] = useState(null);
  useEffect(() => { let vivo = true; setUrl(null); Cartoes.urlMidia(o.src).then((u) => vivo && setUrl(u)); return () => { vivo = false; }; }, [o.src]);
  const num = (v) => Number(v) || 0;
  const relativas = o.formas.every((f) => ["left", "top", "width", "height", "rx", "ry"].every((k) => !(k in f.p) || num(f.p[k]) <= 1.5)
    && (!f.p.points || String(f.p.points).split(/[\s,]+/).every((x) => num(x) <= 1.5)));
  const vb = relativas ? "0 0 1 1" : tam ? `0 0 ${tam[0]} ${tam[1]}` : null;
  const formas = o.formas.filter((f) => f.n === o.alvo || f.p.oi === "1");
  return (
    <div style={{ position: "relative", display: "inline-block", maxWidth: "100%" }}>
      {url ? <img src={url} alt="" onClick={() => ampliar && ampliar(url)} onLoad={(e) => setTam([e.target.naturalWidth, e.target.naturalHeight])}
        style={{ display: "block", maxWidth: "100%", height: "auto", borderRadius: 6 }} />
        : <div style={{ padding: 30, color: C.ink2, fontSize: 13 }}>{o.src ? `Imagem ${o.src} ainda não disponível neste aparelho` : "Imagem ausente"}</div>}
      {url && vb && <svg viewBox={vb} preserveAspectRatio="none" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        {formas.map((f, i) => {
          const ativo = f.n === o.alvo, revelado = ativo && o.lado === "verso";
          const estilo = { fill: revelado ? "none" : ativo ? "#FF8E8E" : "#FFEBA2", stroke: revelado ? "#E5675F" : "#212121",
            strokeWidth: revelado ? 2.5 : 1, vectorEffect: "non-scaling-stroke" };
          const p = f.p;
          if (f.forma === "rect") return <rect key={i} x={num(p.left)} y={num(p.top)} width={num(p.width)} height={num(p.height)} style={estilo} />;
          if (f.forma === "ellipse") return <ellipse key={i} cx={num(p.left) + num(p.rx)} cy={num(p.top) + num(p.ry)} rx={num(p.rx)} ry={num(p.ry)} style={estilo} />;
          if (f.forma === "polygon") return <polygon key={i} points={String(p.points || "")} style={estilo} />;
          return null;
        })}
      </svg>}
    </div>
  );
}
function LadoCartao({ c, lado, ampliar }) {
  const r = useMemo(() => renderCartao(c.nota, c.modelo, c.ord, lado), [c, lado]);
  return (<>
    {r.oclusao && <div style={{ textAlign: "center", marginBottom: 8 }}><OclusaoImagem o={r.oclusao} ampliar={ampliar} /></div>}
    {r.html && <HtmlCartao html={r.html} css={c.modelo && c.modelo.css} ampliar={ampliar} />}
  </>);
}
const fmtIntervalo = (ms) => {
  const m = ms / 60e3;
  if (m < 60) return `${Math.max(1, Math.round(m))} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  const d = m / 1440;
  if (d < 30) return `${Math.round(d)} d`;
  if (d < 365) return `${(d / 30).toFixed(d < 300 ? 1 : 0).replace(".", ",")} m`;
  return `${(d / 365).toFixed(1).replace(".", ",")} a`;
};
const BOTOES_RESPOSTA = { 1: C.red, 2: C.amber, 3: C.ok, 4: C.card };

// tela de revisão (cobre o app); filtro: função do cartão, ou null para todos
// Ordem da sessão (pedido do Renato, 16/12/2026): primeiro os cartões novos, com os reforços de poucos minutos dos
// próprios novos (passos de 1, 6, 10 min); só depois as revisões programadas. O reforço é adiantado em até 20 min para
// não intercalar revisões, mas nunca repete na hora o cartão que acabou de sair (aí entra uma revisão no meio).
// Cartão de revisão esquecido (reaprendendo) volta quando vence, entre as revisões, como no Anki.
function proximoCartao(f, agora, ultimo, cartaoDe) {
  const vence = (c) => cartaoDe(c).due.getTime();
  const outro = (l, evitarUltimo = false) => l.find((c) => c.id !== ultimo) || (evitarUltimo ? null : l[0]) || null;
  const jaVenceu = f.aprendendo.filter((c) => vence(c) <= agora);
  const reforcoDosNovos = f.aprendendo.filter((c) => cartaoDe(c).state === FSRSLIB.State.Learning && vence(c) <= agora + 20 * 60e3);
  return outro(jaVenceu) || outro(f.novos) || outro(reforcoDosNovos, true) || outro(f.revisoes)
    || outro(f.aprendendo.filter((c) => vence(c) <= agora + 20 * 60e3)) || null;
}
function TelaEstudo({ filtro, titulo, fechar, editar }) {
  const v = useCartoes(true);
  useEffect(() => { Cartoes.emSessao = true; return () => { Cartoes.emSessao = false; Cartoes._emit(); }; }, []);
  const [atual, setAtual] = useState(null), [verso, setVerso] = useState(false), [zoom, setZoom] = useState(null), [ocupado, setOcupado] = useState(false);
  const [ruim, setRuim] = useState(false), [avisoFb, setAvisoFb] = useState("");
  const inicio = useRef(Date.now()), ultimo = useRef(null), respondendo = useRef(false);
  useVoltar(true, () => (zoom ? setZoom(null) : fechar()));   // voltar do celular: fecha a imagem ampliada, depois a sessão
  // nota editada ou apagada durante a revisão: o cartão na tela acompanha
  useEffect(() => {
    if (!atual) return;
    const c = Cartoes.cartoes().find((x) => x.id === atual.id);
    if (!c) setAtual(null); else if (c.nota !== atual.nota || c.modelo !== atual.modelo) setAtual(c);
  }, [v]);
  const escolher = useCallback(() => {
    const agora = Date.now();
    return proximoCartao(Cartoes.fila(filtro, agora), agora, ultimo.current, (c) => Cartoes.estado(c).card);
  }, [filtro]);
  const [tique2, setTique2] = useState(0);
  useEffect(() => { if (!atual) { setAtual(escolher()); setVerso(false); setAvisoFb(""); inicio.current = Date.now(); } }, [v, atual, escolher, tique2]);
  const f = useMemo(() => Cartoes.fila(filtro, Date.now()), [v, filtro]);
  const contAprend = f.aprendendo.filter((c) => Cartoes.estado(c).card.due.getTime() <= Date.now() + 20 * 60e3).length;
  const previa = useMemo(() => (atual && verso ? Cartoes.previa(atual) : null), [atual, verso, v]);
  // a trava em ref vale já no mesmo toque (o estado só muda no próximo desenho): dois toques rápidos não respondem duas vezes
  const responder = useCallback(async (n) => {
    if (!atual || respondendo.current) return;
    respondendo.current = true; setOcupado(true);
    try { await Cartoes.responder(atual, n, Date.now() - inicio.current); ultimo.current = atual.id; }
    finally { respondendo.current = false; setOcupado(false); setAtual(null); }
  }, [atual]);
  const desfazer = useCallback(async () => {
    const id = await Cartoes.desfazer(); if (!id) return;
    const c = Cartoes.cartoes().find((x) => x.id === id); if (c) { setAtual(c); setVerso(false); inicio.current = Date.now(); }
  }, []);
  useEffect(() => {
    const k = (e) => {
      // digitando no editor (aberto por cima) ou num campo: as teclas não respondem o cartão
      if (e.target && (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || e.target.isContentEditable)) return;
      if (document.querySelector('[aria-label="Editar nota"], [aria-label="Nova nota"], [aria-label="Cartão mal feito"]')) return;
      if (e.key === "Escape") { if (zoom) setZoom(null); else fechar(); return; }
      if (!atual) return;
      if (!verso && (e.key === " " || e.key === "Enter")) { e.preventDefault(); setVerso(true); return; }
      if (verso && (e.key === " " || e.key === "Enter")) { e.preventDefault(); responder(3); return; }
      if (verso && /^[1-4]$/.test(e.key)) responder(Number(e.key));
      if (e.key === "z" && (e.ctrlKey || e.metaKey)) desfazer();
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [atual, verso, responder, desfazer, fechar, zoom]);
  const proxAprend = !atual && f.aprendendo.length ? Math.min(...f.aprendendo.map((c) => Cartoes.estado(c).card.due.getTime())) : null;
  useEffect(() => {
    if (!proxAprend) return;
    const id = setTimeout(() => setTique2((x) => x + 1), Math.max(1000, proxAprend - Date.now() + 500));
    return () => clearTimeout(id);
  }, [proxAprend]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Revisão de flashcards" style={{ position: "fixed", inset: 0, zIndex: 60, background: C.base,
      display: "flex", flexDirection: "column", fontFamily: SANS, color: C.ink }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: `1px solid ${C.line}`, background: C.noite }}>
        <button aria-label="Fechar revisão" onClick={fechar} style={{ ...BOTAO2, padding: "5px 11px", borderColor: C.line, color: C.ink2 }}>✕</button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{titulo}</div>
          <div style={{ fontSize: 12, marginTop: 2 }}>
            <span style={{ color: C.card }}>{f.novos.length} novos</span> · <span style={{ color: C.red }}>{contAprend} aprendendo</span> ·{" "}
            <span style={{ color: C.ok }}>{f.revisoes.length} revisões</span></div>
        </div>
        <button aria-label="Desfazer última resposta" disabled={!Cartoes.podeDesfazer()} onClick={desfazer}
          style={{ ...BOTAO2, padding: "5px 10px", fontSize: 12.5, opacity: Cartoes.podeDesfazer() ? 1 : 0.4 }}>↶</button>
        {atual && <button onClick={() => editar(atual.nota)} style={{ ...BOTAO2, padding: "5px 10px", fontSize: 12.5 }}>Editar</button>}
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: "18px 14px" }}>
        {!atual && <div style={{ textAlign: "center", marginTop: 60 }}>
          <div style={{ fontFamily: SERIF, fontSize: 20 }}>Fim dos cartões por agora</div>
          <div style={nota(10)}>{proxAprend ? `Há cartões em aprendizado: o próximo volta às ${new Date(proxAprend).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}.`
            : "Nada mais vence hoje neste conjunto."}</div>
          <button style={{ ...BOTAO, marginTop: 18 }} onClick={fechar}>Voltar</button>
        </div>}
        {atual && <LadoCartao c={atual} lado={verso ? "verso" : "frente"} ampliar={setZoom} />}
        {atual && <div style={{ ...nota(18), textAlign: "center" }}>{atual.nota.baralho}</div>}
      </div>
      {atual && <div style={{ padding: "10px 12px 18px", borderTop: `1px solid ${C.line}`, background: C.noite }}>
        {!verso ? <button style={{ ...BOTAO, width: "100%", padding: "14px" }} onClick={() => setVerso(true)}>Mostrar resposta</button>
          : <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
            {NOTAS_RESPOSTA.map(([n, r]) => (
              <button key={n} disabled={ocupado} onClick={() => responder(n)} aria-label={`${r}, volta em ${previa ? fmtIntervalo(previa[n]) : ""}`}
                style={{ ...BOTAO2, borderColor: BOTOES_RESPOSTA[n], color: BOTOES_RESPOSTA[n], padding: "9px 2px", lineHeight: 1.25 }}>
                <span style={{ display: "block", fontSize: 11.5, color: C.ink2, fontWeight: 400 }}>{previa ? fmtIntervalo(previa[n]) : ""}</span>{r}</button>))}
          </div>}
        {atual && verso && <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 7 }}>
          {(() => {
            const fb = (Cartoes.notas.get(atual.nota.id) || atual.nota).feedback, bom = fb && fb.nota === "bom";
            const pilula = (ativo, cor) => ({ border: `1px solid ${ativo ? cor : C.line}`, background: ativo ? "rgba(255,255,255,0.06)" : "none", color: ativo ? cor : C.ink2,
              borderRadius: 999, padding: "4px 10px", fontSize: 12, cursor: "pointer", fontFamily: SANS });
            return <>
              <button aria-pressed={!!bom} aria-label="Marcar como bem feito" style={pilula(bom, C.ok)}
                onClick={async () => { await Cartoes.avaliar(atual.nota, bom ? null : { nota: "bom" }); setAvisoFb(bom ? "" : "Marcado como bem feito."); }}>👍 bem feito</button>
              <button aria-label="Marcar como mal feito" style={pilula(fb && fb.nota === "ruim", C.red)} onClick={() => setRuim(true)}>👎 mal feito</button>
            </>;
          })()}
          <span style={{ flex: 1, fontSize: 11.5, color: C.ok, textAlign: "center" }}>{avisoFb}</span>
          <button style={{ border: "none", background: "none", color: C.ink3, fontSize: 11.5, cursor: "pointer", fontFamily: SANS }}
            onClick={async () => { await Cartoes.suspender(atual, true); setAtual(null); }}>suspender</button></div>}
      </div>}
      {ruim && atual && <AvaliacaoRuim nota={Cartoes.notas.get(atual.nota.id) || atual.nota} fechar={() => setRuim(false)}
        salvo={(oculto) => { setRuim(false); setAvisoFb(oculto ? "" : "Avaliação salva."); if (oculto) setAtual(null); }} />}
      {zoom && <div role="dialog" aria-label="Imagem ampliada" onClick={() => setZoom(null)} style={{ position: "fixed", inset: 0, zIndex: 70, background: "rgba(0,0,0,0.92)",
        overflow: "auto", touchAction: "pinch-zoom", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <img src={zoom} alt="" style={{ maxWidth: "none", width: "min(200vw, 2000px)", height: "auto" }} /></div>}
    </div>
  );
}

// Editor de nota, feito para criar cartões em sequência: o tipo se escolhe com um toque, o baralho vem do último
// usado (ou de uma aula da semana), foto, galeria, imagem colada ou arrastada entram comprimidas, e Salvar (ou
// Ctrl+Enter) guarda, limpa os campos e volta o cursor para o primeiro, mantendo tipo, baralho e etiquetas.
const ultimoBaralho = () => lsGet("estudos:ultimo-baralho") || "Meus cartões";
const TIPOS_RAPIDOS = [["m_basico", "Básico"], ["m_invertido", "Frente e verso"], ["m_omissao", "Omissão"]];
const ROTULOS_CAMPO = { Frente: "Frente", Verso: "Verso", Texto: "Texto (com as omissões)", Extra: "Extra (opcional)" };
// cartão de lote editado no app: o reenvio manteve o texto do usuário e guardou a versão nova do Claude
function AvisoVersaoNova({ nota: n, fechar }) {
  const [ver, setVer] = useState(false);
  const usar = async () => {
    if (!window.confirm("Trocar frente e verso pela versão nova do Claude? O que você escreveu nesses campos se perde (Minhas anotações ficam).")) return;
    const x = Cartoes.notas.get(n.id) || n, campos = [...(x.campos || [])];
    campos[0] = x.loteNovo.frente; campos[1] = x.loteNovo.verso;
    const novo = { ...x, campos, loteHash: x.loteNovo.hash }; delete novo.loteNovo;
    await Cartoes.salvarNotas([novo]); fechar();
  };
  return (
    <div style={{ ...CARTAO, borderColor: C.acentoBorda, marginBottom: 10, padding: "10px 12px" }}>
      <div style={{ fontSize: 13 }}>O Claude mandou uma versão nova deste cartão em {new Date(n.loteNovo.em).toLocaleDateString("pt-BR")}. Ficou o texto que você editou.</div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
        <button style={{ ...BOTAO2, padding: "6px 11px", fontSize: 12.5 }} onClick={() => setVer(!ver)}>{ver ? "Esconder" : "Ver a versão nova"}</button>
        <button style={{ ...BOTAO, padding: "6px 11px", fontSize: 12.5 }} onClick={usar}>Usar a versão nova</button>
      </div>
      {ver && <div style={{ marginTop: 10, fontSize: 13 }}>
        <div style={{ color: C.ink2, fontSize: 11.5 }}>Frente</div><HtmlCartao html={n.loteNovo.frente} css="" />
        <div style={{ color: C.ink2, fontSize: 11.5, marginTop: 6 }}>Verso</div><HtmlCartao html={n.loteNovo.verso} css="" />
      </div>}
    </div>
  );
}
function EditorNota({ nota: original, fechar, sugestoes = [] }) {
  const [modeloId, setModeloId] = useState(original ? original.modelo : lsGet("estudos:ultimo-modelo") || "m_basico");
  const modelo = Cartoes.modelos.get(modeloId) || MODELOS_APP.m_basico;
  const [baralho, setBaralho] = useState(original ? original.baralho : ultimoBaralho());
  const [tags, setTags] = useState(original ? (original.tags || []).join(" ") : "");
  const [msg, setMsg] = useState(null), [foco, setFoco] = useState(0), [salvando, setSalvando] = useState(false);
  const [mais, setMais] = useState(false), [previa, setPrevia] = useState(false), [, setDigitado] = useState(0);
  const [criados, setCriados] = useState([]);
  const campos = useRef([]), galeria = useRef(null), camera = useRef(null), rascunho = useRef(null);
  // tocado: algo foi digitado ou alterado (para perguntar antes de fechar); salvandoRef: trava imediata contra salvar duas vezes
  const tocado = useRef(false), salvandoRef = useRef(false), frentes = useRef(null);
  const baralhos = useMemo(() => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho).filter(Boolean))].sort(), []);
  const outrosTipos = useMemo(() => [...Cartoes.modelos.values()].filter((m) => !MODELOS_APP[m.id] && !ehOclusao(m)), []);
  // Campos: ao abrir, os da nota editada; ao trocar de tipo, o que já foi digitado passa para o campo de mesma posição.
  // As imagens aparecem pelo endereço local e, ao salvar, voltam a ser citadas pelo nome do arquivo.
  useEffect(() => {
    modelo.campos.forEach((_, i) => {
      const el = campos.current[i]; if (!el) return;
      const v = rascunho.current ? rascunho.current[i] : original && original.modelo === modelo.id ? original.campos[i] : "";
      el.innerHTML = prepararHtml(v || "");
      el.querySelectorAll("img[data-nome]").forEach(async (img) => { const u = await Cartoes.urlMidia(decod(img.dataset.nome)); if (u) img.src = u; });
    });
    rascunho.current = null;
    const el = campos.current[0];
    if (el && !original) { el.focus(); const r = document.createRange(); r.selectNodeContents(el); r.collapse(false); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }
  }, [modeloId]);
  const serializar = (el) => el.innerHTML.replace(/<img([^>]*?)>/gi, (tag) => {
    const n = (tag.match(/data-nome=["']([^"']+)/i) || [])[1]; return n ? `<img src="${n}">` : tag.replace(/\ssrc=["']blob:[^"']*["']/i, "");
  }).replace(/<div><br><\/div>/g, "<br>").trim();
  const valores = () => modelo.campos.map((_, i) => (campos.current[i] ? serializar(campos.current[i]) : ""));
  const temConteudo = () => valores().some((v) => !campoVazio(v));
  // ao trocar de tipo, o que foi digitado passa para os campos de mesma posição; "primeiro" leva um campo para o início
  const trocarTipo = (id, primeiro = 0) => {
    if (id === modeloId) return;
    const vs = valores();
    rascunho.current = primeiro ? [vs[primeiro], ...vs.filter((_, k) => k !== primeiro)] : vs;
    tocado.current = true; setModeloId(id);
  };
  const inserir = (html) => { const el = campos.current[foco] || campos.current[0]; if (!el) return; el.focus(); document.execCommand("insertHTML", false, html); };
  const addImagens = async (files) => {
    for (const f of files) {
      if (!/^image\//.test(f.type || tipoPeloNome(f.name))) continue;
      try {
        setMsg({ t: "Comprimindo " + f.name + "…" });
        const nome = await Cartoes.nomeLivre(f.name || "imagem.png"), b = await comprimirImagem(f);
        await Cartoes.guardarMidia(nome, b);
        const u = await Cartoes.urlMidia(nome);
        inserir(`<img data-nome="${nome}" src="${u}">`);
        tocado.current = true;
        setMsg({ t: `${nome}: ${fmtTam(f.size)} → ${fmtTam(b.size)}` }); setDigitado((x) => x + 1);
      } catch (e) { setMsg({ t: "Não foi possível usar a imagem: " + e.message, erro: true }); }
    }
  };
  // colar: imagem entra como imagem; texto entra sem a formatação de onde veio
  const colar = (e) => {
    const fs = [...(e.clipboardData.files || [])].filter((f) => /^image\//.test(f.type));
    if (fs.length) { e.preventDefault(); addImagens(fs); return; }
    const txt = e.clipboardData.getData("text/plain");
    if (txt) { e.preventDefault(); document.execCommand("insertText", false, txt); }
  };
  const soltar = (e) => { const fs = [...(e.dataTransfer.files || [])]; if (fs.length) { e.preventDefault(); addImagens(fs); } };
  // omissão: envolve o trecho selecionado ({{c1::trecho}}); "mesma" repete o número (vira o mesmo cartão).
  // No tipo Básico, o primeiro toque já transforma a nota em Omissão.
  const omitir = (mesma = false) => {
    const el = campos.current[foco] || campos.current[0]; if (!el) return;
    const nums = numerosOmissao(campos.current.map((x) => (x ? x.innerHTML : "")).join(" "));
    const n = mesma && nums.length ? Math.max(...nums) : Math.max(0, ...nums) + 1;
    const sel = window.getSelection(), txt = String(sel || "");
    el.focus();
    document.execCommand("insertText", false, `{{c${n}::${txt}}}`);
    if (!txt && sel && sel.modify) { sel.modify("move", "backward", "character"); sel.modify("move", "backward", "character"); }
    tocado.current = true;
    // no Básico vira Omissão; o campo onde o trecho foi marcado passa a ser o texto principal
    if (modelo.tipo !== 1) trocarTipo("m_omissao", campos.current.indexOf(el) > 0 ? campos.current.indexOf(el) : 0);
  };
  const salvar = async () => {
    if (salvandoRef.current) return;
    const vs = valores();
    if (campoVazio(vs[0])) { setMsg({ t: `Preencha “${ROTULOS_CAMPO[modelo.campos[0]] || modelo.campos[0]}”.`, erro: true }); return; }
    if (modelo.tipo === 1 && !numerosOmissao(modelo.id === "m_omissao" ? vs[0] : vs.join(" ")).length && !vs.some((x) => /image-occlusion/.test(x))) {
      setMsg({ t: "Marque ao menos um trecho com o botão [...].", erro: true }); return; }
    const b = baralho.trim() || "Meus cartões", frente = normal(semHtml(vs[0]));
    // nota repetida no mesmo baralho (como o Anki avisa); o índice das frentes é montado uma vez por editor aberto
    if (!frentes.current) { frentes.current = new Set();
      Cartoes.notas.forEach((n) => { if (!n.apagada) frentes.current.add(n.baralho + "\u0000" + normal(semHtml(n.campos[0]))); }); }
    if (!original && frente && frentes.current.has(b + "\u0000" + frente)
      && !window.confirm("Já existe uma nota com esta frente neste baralho. Salvar mesmo assim?")) return;
    salvandoRef.current = true; setSalvando(true);
    try {
      // o tipo e o baralho lembrados para o próximo cartão novo vêm só de cartões criados (editar não muda)
      if (!original) { lsSet("estudos:ultimo-baralho", b); lsSet("estudos:ultimo-modelo", modelo.id); }
      const tg = tags.split(/\s+/).filter(Boolean);
      const nova = original ? { ...original, campos: vs, baralho: b, tags: tg }
        : { id: novoId("n"), modelo: modelo.id, campos: vs, baralho: b, tags: tg, criadaEm: Date.now(), origem: "app", base: {} };
      await Cartoes.salvarNotas([nova]);
      frentes.current.add(b + "\u0000" + frente); tocado.current = false;
      if (original) { fechar(); return; }
      setCriados((l) => [...l, nova.id]);
      setMsg({ t: "Salvo.", desfazer: nova.id });
      setPrevia(false);
      campos.current.forEach((el) => { if (el) el.innerHTML = ""; });
      const el = campos.current[0]; if (el) el.focus();
      setFoco(0); setDigitado((x) => x + 1);
    } finally { salvandoRef.current = false; setSalvando(false); }
  };
  const desfazerCriacao = async (id) => {
    const n = Cartoes.notas.get(id); if (!n) return;
    await Cartoes.salvarNotas([{ ...n, apagada: true }]);
    setCriados((l) => l.filter((x) => x !== id));
    setMsg({ t: "Cartão desfeito." });
  };
  const sair = () => {
    if (tocado.current && (original || temConteudo()) && !window.confirm(original ? "Descartar as alterações?" : "Descartar o que foi digitado?")) return;
    fechar();
  };
  useVoltar(true, sair);   // voltar do celular: como o ✕ (pergunta antes de descartar o que foi digitado)
  const apagar = async () => {
    if (!original || !window.confirm("Apagar esta nota e os cartões dela? O histórico de revisões continua guardado.")) return;
    await Cartoes.salvarNotas([{ ...original, apagada: true }]); fechar();
  };
  const teclas = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); salvar(); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "C" || e.key === "c")) { e.preventDefault(); omitir(e.altKey); }
    else if (e.key === "Escape") { e.preventDefault(); sair(); }
  };
  // prévia com o que está nos campos (primeiro cartão da nota)
  let previaCartao = null;
  if (previa) {
    const temp = { id: "previa", modelo: modelo.id, campos: valores(), baralho, tags: [], base: {} };
    const ords = ordsDaNota(temp, modelo);
    if (ords.length) previaCartao = { c: { id: "previa:" + ords[0], nota: temp, ord: ords[0], modelo }, n: ords.length };
  }
  const campoEstilo = { ...CAMPO, minHeight: 70, lineHeight: 1.45, outline: "none", overflowWrap: "anywhere" };
  const ferramenta = { ...BOTAO2, padding: "7px 11px", fontSize: 12.5 };
  const semFoco = (e) => e.preventDefault();   // botões da barra não tiram o cursor do campo
  const segmento = (ativo) => ({ flex: 1, padding: "8px 4px", fontSize: 12.5, fontFamily: SANS, cursor: "pointer", border: `1px solid ${ativo ? C.acento : C.line}`,
    background: ativo ? C.acento : "transparent", color: ativo ? C.noite : C.ink2, fontWeight: ativo ? 650 : 450, borderRadius: 8 });
  return (
    <div role="dialog" aria-modal="true" aria-label={original ? "Editar nota" : "Nova nota"} onKeyDown={teclas}
      style={{ position: "fixed", inset: 0, zIndex: 65, background: C.base, overflowY: "auto", fontFamily: SANS, color: C.ink, padding: "12px 14px 40px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
        <button aria-label="Fechar editor" onClick={sair} style={{ ...BOTAO2, padding: "5px 11px", borderColor: C.line, color: C.ink2 }}>✕</button>
        <span style={{ fontFamily: SERIF, fontSize: 18, flex: 1 }}>{original ? "Editar nota" : "Novo cartão"}
          {criados.length > 0 && <span style={{ fontFamily: SANS, fontSize: 12, color: C.ink2 }}> · {criados.length} criados</span>}</span>
        <button disabled={salvando} style={BOTAO} onClick={salvar} title="Ctrl+Enter">{salvando ? "Salvando…" : "Salvar"}</button>
      </div>
      {original && original.loteNovo && <AvisoVersaoNova nota={original} fechar={fechar} />}
      {original && original.feedback && <div style={{ ...nota(0), marginBottom: 8 }}>
        Sua avaliação: {original.feedback.nota === "ruim" ? "👎 mal feito" : "👍 bem feito"}
        {original.feedback.motivos && original.feedback.motivos.length ? ` (${original.feedback.motivos.join(", ")})` : ""}
        {original.feedback.nota === "ruim" && original.feedback.ocultar && !original.feedback.corrigido ? " · oculto" : ""}.{" "}
        <button style={{ border: "none", background: "none", color: C.acento, fontSize: 12, cursor: "pointer", padding: 0, fontFamily: SANS }}
          onClick={async () => { await Cartoes.avaliar(original, null, original.feedback.nota === "ruim" && original.feedback.ocultar ? false : undefined); fechar(); }}>desfazer avaliação</button>
      </div>}
      {original ? <div style={{ fontSize: 12, color: C.ink2 }}>Tipo: {modelo.nome}</div>
        : <div role="radiogroup" aria-label="Tipo de nota" style={{ display: "flex", gap: 6 }}>
          {TIPOS_RAPIDOS.map(([id, nome]) => <button key={id} role="radio" aria-checked={modeloId === id} onMouseDown={semFoco}
            onClick={() => trocarTipo(id)} style={segmento(modeloId === id)}>{nome}</button>)}
          {outrosTipos.length > 0 && <select aria-label="Outros tipos de nota" value={MODELOS_APP[modeloId] ? "" : modeloId} onChange={(e) => e.target.value && trocarTipo(e.target.value)}
            style={{ ...segmento(!MODELOS_APP[modeloId]), flex: "0 0 auto", maxWidth: 110 }}>
            <option value="">Outros…</option>{outrosTipos.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select>}
        </div>}
      <div style={{ display: "flex", gap: 7, margin: "12px 0 2px", flexWrap: "wrap" }}>
        <button style={ferramenta} onMouseDown={semFoco} onClick={() => camera.current.click()}>Foto</button>
        <button style={ferramenta} onMouseDown={semFoco} onClick={() => galeria.current.click()}>Galeria</button>
        <input ref={camera} type="file" accept="image/*" capture="environment" style={{ display: "none" }}
          onChange={(e) => { const fs = [...e.target.files]; e.target.value = ""; addImagens(fs); }} />
        <input ref={galeria} type="file" accept="image/*" multiple style={{ display: "none" }}
          onChange={(e) => { const fs = [...e.target.files]; e.target.value = ""; addImagens(fs); }} />
        <button style={ferramenta} onMouseDown={semFoco} onClick={() => omitir(false)} title="Ctrl+Shift+C">[...] omitir</button>
        {modelo.tipo === 1 && <button style={ferramenta} onMouseDown={semFoco} onClick={() => omitir(true)} title="Ctrl+Shift+Alt+C">[...] mesmo cartão</button>}
        <button aria-label="Negrito" style={ferramenta} onMouseDown={semFoco} onClick={() => document.execCommand("bold")}><b>N</b></button>
        <button aria-label="Itálico" style={ferramenta} onMouseDown={semFoco} onClick={() => document.execCommand("italic")}><i>I</i></button>
      </div>
      {modelo.tipo === 1 && <div style={nota(4)}>Selecione o trecho e toque em [...]. Cada número vira um cartão; “mesmo cartão” esconde mais um trecho no mesmo.</div>}
      {ehOclusao(modelo) && <div style={nota(6, C.amber)}>Oclusão de imagem: o app mostra e revisa, mas as formas só podem ser editadas no Anki.</div>}
      {modelo.campos.map((nome, i) => (
        <div key={modelo.id + i} style={{ marginTop: 10 }}>
          <label style={rotulo}>{ROTULOS_CAMPO[nome] || nome}</label>
          <div ref={(el) => { campos.current[i] = el; }} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={nome}
            onFocus={() => setFoco(i)} onPaste={colar} onDrop={soltar} onInput={() => { tocado.current = true; setDigitado((x) => x + 1); }}
            style={{ ...campoEstilo, marginTop: 5 }} />
        </div>))}
      <label style={{ ...rotulo, marginTop: 12 }}>Baralho</label>
      {sugestoes.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
        {sugestoes.map((sg) => <button key={sg.baralho} onMouseDown={semFoco} onClick={() => { tocado.current = true; setBaralho(sg.baralho); }} title={sg.baralho}
          style={{ ...ferramenta, padding: "5px 10px", fontSize: 12, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
            ...(baralho === sg.baralho ? { background: C.acento, color: C.noite, borderColor: C.acento } : {}) }}>{sg.rotulo}</button>)}
      </div>}
      <input list="lista-baralhos" aria-label="Baralho" style={{ ...CAMPO, marginTop: 6 }} value={baralho} onChange={(e) => { tocado.current = true; setBaralho(e.target.value); }} />
      <datalist id="lista-baralhos">{baralhos.map((b) => <option key={b} value={b} />)}</datalist>
      <div style={{ display: "flex", gap: 12, marginTop: 10 }}>
        <button style={{ border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }}
          onClick={() => setMais((x) => !x)}>{mais ? "▾" : "▸"} Etiquetas{tags.trim() ? `: ${tags.trim()}` : ""}</button>
        <button style={{ border: "none", background: "none", color: C.ink2, fontSize: 12.5, cursor: "pointer", padding: 0, fontFamily: SANS }}
          onClick={() => setPrevia((x) => !x)}>{previa ? "▾" : "▸"} Prévia</button>
      </div>
      {mais && <input aria-label="Etiquetas" placeholder="separadas por espaço" style={{ ...CAMPO, marginTop: 6 }} value={tags} onChange={(e) => { tocado.current = true; setTags(e.target.value); }} />}
      {previa && <div style={{ ...CARTAO, marginTop: 8 }}>
        {!previaCartao ? <div style={nota(0)}>Ainda não há cartão: preencha a frente{modelo.tipo === 1 ? " e marque um trecho com [...]" : ""}.</div> : <>
          <div style={{ fontSize: 11.5, color: C.ink2, marginBottom: 6 }}>Frente{previaCartao.n > 1 ? ` (cartão 1 de ${previaCartao.n})` : ""}</div>
          <LadoCartao c={previaCartao.c} lado="frente" />
          <div style={{ fontSize: 11.5, color: C.ink2, margin: "12px 0 6px", borderTop: `1px solid ${C.line}`, paddingTop: 8 }}>Verso</div>
          <LadoCartao c={previaCartao.c} lado="verso" />
        </>}
      </div>}
      {msg && <div role="status" style={{ ...nota(10), color: msg.erro ? C.red : C.acento }}>{msg.t}
        {msg.desfazer && <button onClick={() => desfazerCriacao(msg.desfazer)} style={{ marginLeft: 10, border: "none", background: "none", color: C.ink2,
          textDecoration: "underline", cursor: "pointer", fontSize: 12.5, fontFamily: SANS, padding: 0 }}>desfazer</button>}</div>}
      {original && <button style={{ ...BOTAO2, marginTop: 20, width: "100%", color: C.red, borderColor: C.red }} onClick={apagar}>Apagar nota</button>}
    </div>
  );
}

// busca e edição
function Navegador({ editar }) {
  const v = useCartoes();
  const [q, setQ] = useState(""), [b, setB] = useState("");
  const baralhos = useMemo(() => [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho))].sort(), [v]);
  const lista = useMemo(() => {
    const t = normal(q), out = [];
    for (const n of Cartoes.notas.values()) {
      if (n.apagada || (b && n.baralho !== b)) continue;
      if (t && !normal(semHtml(n.campos.join(" ")) + " " + (n.tags || []).join(" ")).includes(t)) continue;
      out.push(n); if (out.length >= 100) break;
    }
    return out;
  }, [q, b, v]);
  return (
    <div>
      <input aria-label="Buscar notas" placeholder="Buscar no texto ou nas etiquetas" style={CAMPO} value={q} onChange={(e) => setQ(e.target.value)} />
      <select aria-label="Filtrar por baralho" style={{ ...CAMPO, marginTop: 7 }} value={b} onChange={(e) => setB(e.target.value)}>
        <option value="">Todos os baralhos</option>{baralhos.map((x) => <option key={x} value={x}>{x}</option>)}</select>
      <div style={nota(7)}>{lista.length >= 100 ? "Mostrando as 100 primeiras" : `${lista.length} notas`}</div>
      {lista.map((n) => {
        const m = Cartoes.modelos.get(n.modelo), ords = ordsDaNota(n, m), est = ords.map((o) => Cartoes.estado({ id: n.id + ":" + o, nota: n, ord: o, modelo: m }));
        const prox = est.filter((e) => e.card.state !== FSRSLIB.State.New && !e.suspenso).map((e) => e.card.due.getTime());
        return (
          <button key={n.id} onClick={() => editar(n)} style={{ display: "block", width: "100%", textAlign: "left", background: C.surface, border: "none",
            borderRadius: 10, padding: "9px 11px", marginTop: 6, cursor: "pointer", color: C.ink, fontFamily: SANS }}>
            <div style={{ fontSize: 13.5, lineHeight: 1.35, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {semHtml(n.campos[0]) || (/<img/i.test(n.campos.join("")) ? "[imagem]" : "(vazio)")}</div>
            <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 3 }}>
              {n.baralho} · {ords.length} {ords.length === 1 ? "cartão" : "cartões"}
              {prox.length ? ` · próxima ${fmtCurto(diaDeEstudo(Math.min(...prox)))}` : est.length && est.every((e) => e.suspenso) ? " · suspensa" : " · nova"}</div>
          </button>);
      })}
    </div>
  );
}

// árvore de baralhos ("A::B::C") com contagens somadas dos subbaralhos
function arvoreBaralhos(porBaralho) {
  const raiz = { nome: "", filhos: new Map(), vencidos: 0, novos: 0, total: 0 };
  porBaralho.forEach((c, nome) => {
    let no = raiz, caminho = [];
    nome.split("::").forEach((parte) => {
      caminho.push(parte);
      if (!no.filhos.has(parte)) no.filhos.set(parte, { nome: caminho.join("::"), rotulo: parte, filhos: new Map(), vencidos: 0, novos: 0, total: 0 });
      no = no.filhos.get(parte);
      no.vencidos += c.vencidos; no.novos += c.novos; no.total += c.total;
    });
  });
  return raiz;
}
function NoBaralho({ no, nivel, estudar, abertos, alternar }) {
  const filhos = [...no.filhos.values()].sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR", { numeric: true }));
  const aberto = abertos.has(no.nome);
  return (<>
    <div style={{ display: "flex", alignItems: "center", gap: 6, minHeight: 44, paddingLeft: nivel * 14, borderTop: `1px solid ${C.line}` }}>
      <button aria-label={filhos.length ? (aberto ? "Recolher" : "Expandir") : undefined} onClick={() => filhos.length && alternar(no.nome)}
        style={{ width: 36, minHeight: 44, border: "none", background: "none", color: C.ink2, cursor: filhos.length ? "pointer" : "default", padding: 0, fontSize: 13 }}>
        {filhos.length ? (aberto ? "▾" : "▸") : ""}</button>
      <button onClick={() => estudar(no.nome)} style={{ flex: 1, minWidth: 0, textAlign: "left", border: "none", background: "none", color: C.ink,
        cursor: "pointer", fontFamily: SANS, fontSize: 13.5, padding: 0, minHeight: 44, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{no.rotulo}</button>
      <span style={{ fontSize: 12, color: no.vencidos ? C.ok : C.ink3, minWidth: 34, textAlign: "right" }}>{no.vencidos}</span>
      <span style={{ fontSize: 12, color: no.novos ? C.card : C.ink3, minWidth: 34, textAlign: "right" }}>{no.novos}</span>
    </div>
    {aberto && filhos.map((f) => <NoBaralho key={f.nome} no={f} nivel={nivel + 1} estudar={estudar} abertos={abertos} alternar={alternar} />)}
  </>);
}
const doBaralho = (nome) => (c) => c.nota.baralho === nome || String(c.nota.baralho).startsWith(nome + "::");

function ImportarAnki({ concluido }) {
  const [msg, setMsg] = useState(""), [lido, setLido] = useState(null), [ocupado, setOcupado] = useState(false);
  const arquivo = useRef(null);
  const ler = async (f) => {
    setOcupado(true); setLido(null);
    try { setLido(await importarAnki(f, setMsg)); setMsg(""); }
    catch (e) { setMsg("Não foi possível ler: " + (e.message || e)); }
    finally { setOcupado(false); }
  };
  const gravar = async () => {
    setOcupado(true);
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      const r = await gravarImportacao(lido, setMsg);
      const total = (await BancoCartoes.todos("midia").catch(() => [])).reduce((a, [, m]) => a + (m.tam || 0), 0);
      setMsg(`Importado: ${lido.notas.length} notas, ${lido.midias.length} imagens (${fmtTam(r.antes)} → ${fmtTam(r.depois)} depois da compressão).` +
        (total > 700 * 1048576 ? ` Atenção: as imagens somam ${fmtTam(total)}; o plano gratuito do Firebase guarda 1 GiB no total.` : ""));
      setLido(null); concluido();
    } catch (e) { setMsg("Falha ao gravar: " + (e.message || e)); }
    finally { setOcupado(false); }
  };
  const nCartoes = lido ? lido.notas.reduce((a, n) => a + Object.keys(n.base).length, 0) : 0;
  const jaTem = lido ? lido.notas.filter((n) => Cartoes.notas.has(n.id)).length : 0;
  return (
    <div>
      <div style={nota(0)}>No AnkiDroid: menu ⋮ › Exportar › “Coleção do Anki (.colpkg)”, com “incluir mídia”. Também aceita um baralho (.apkg).
        O estado de memória de cada cartão vem junto (com o FSRS do Anki, ou calculado pelo histórico de revisões).</div>
      <button disabled={ocupado} style={{ ...BOTAO2, marginTop: 9 }} onClick={() => arquivo.current.click()}>Escolher arquivo do Anki</button>
      <input ref={arquivo} type="file" accept=".colpkg,.apkg,.anki2,.anki21,application/zip,application/octet-stream" style={{ display: "none" }}
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) ler(f); }} />
      {msg && <div style={{ ...nota(8), color: /Não|Falha|Atenção/.test(msg) ? (/Atenção/.test(msg) ? C.amber : C.red) : C.acento }}>{msg}</div>}
      {lido && <div style={{ marginTop: 10 }}>
        <Aviso cor={C.card} fundo={C.noite}>
          {lido.notas.length} notas, {nCartoes} cartões, {lido.modelos.length} tipos de nota, {lido.midias.length} imagens.
          {lido.semFsrs > 0 && <> {lido.semFsrs} cartões sem FSRS no Anki: estado calculado pelo histórico.</>}
          {lido.faltando > 0 && <span style={{ color: C.amber }}> {lido.faltando} imagens citadas não estão no pacote (exporte com mídia).</span>}
          {jaTem > 0 && <span style={{ color: C.amber }}> {jaTem} notas já existem aqui e serão substituídas pela versão do arquivo
            (as revisões feitas no app continuam valendo depois do estado importado).</span>}
        </Aviso>
        <button disabled={ocupado} style={{ ...BOTAO, marginTop: 9, width: "100%" }} onClick={gravar}>{ocupado ? "Gravando…" : "Importar para o app"}</button>
      </div>}
    </div>
  );
}

// cartões prontos (ex.: montados pelo Claude): texto + imagens, com as imagens citadas pelo nome original do arquivo
function ImportarTexto({ concluido }) {
  const [texto, setTexto] = useState(""), [baralho, setBaralho] = useState(ultimoBaralho()), [imgs, setImgs] = useState([]), [msg, setMsg] = useState("");
  const arqTexto = useRef(null), arqImg = useRef(null);
  const cartoes = useMemo(() => lerCartoesTexto(texto), [texto]);
  const citadas = useMemo(() => new Set(cartoes.flatMap((c) => [...imagensDoHtml(c.frente), ...imagensDoHtml(c.verso)])), [cartoes]);
  const faltam = [...citadas].filter((n) => !imgs.some((f) => f.name === n));
  const importar = async () => {
    try {
      for (let i = 0; i < imgs.length; i++) {
        setMsg(`Comprimindo imagens ${i + 1} de ${imgs.length}…`);
        await Cartoes.guardarMidia(imgs[i].name, await comprimirImagem(imgs[i]));
      }
      const agora = Date.now(), b = baralho.trim() || "Meus cartões";
      await Cartoes.salvarNotas(cartoes.map((c, i) => ({ id: novoId("n"), modelo: numerosOmissao(c.frente).length ? "m_omissao" : "m_basico",
        campos: [c.frente, c.verso], baralho: c.baralho || b, tags: c.tags, criadaEm: agora + i, origem: "texto", base: {} })));
      lsSet("estudos:ultimo-baralho", b);
      setMsg(`${cartoes.length} notas importadas.`); setTexto(""); setImgs([]); concluido();
    } catch (e) { setMsg("Falha: " + (e.message || e)); }
  };
  return (
    <div>
      <div style={nota(0)}>Uma nota por linha: frente, TAB, verso (e etiquetas, opcional), ou JSON com frente, verso, baralho e tags.
        Imagens: {"<img src=\"nome-do-arquivo.jpg\">"} no texto e os arquivos com o mesmo nome escolhidos abaixo. Texto com {"{{c1::…}}"} vira omissão de palavras.</div>
      <div style={{ display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" }}>
        <button style={BOTAO2} onClick={() => arqTexto.current.click()}>Arquivo de texto</button>
        <button style={BOTAO2} onClick={() => arqImg.current.click()}>Imagens{imgs.length ? ` (${imgs.length})` : ""}</button>
      </div>
      <input ref={arqTexto} type="file" accept=".txt,.tsv,.csv,.json,text/plain,application/json" style={{ display: "none" }}
        onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) setTexto(await f.text()); }} />
      <input ref={arqImg} type="file" accept="image/*" multiple style={{ display: "none" }}
        onChange={(e) => { const fs = [...e.target.files]; e.target.value = ""; setImgs((a) => [...a.filter((x) => !fs.some((f) => f.name === x.name)), ...fs]); }} />
      <textarea rows={4} aria-label="Cartões em texto" style={{ ...CAMPO, marginTop: 8, fontFamily: "monospace", fontSize: 12 }} value={texto}
        placeholder={"Frente\tVerso\tetiqueta\n<img src=\"1000148443.jpg\"> Qual o achado?\tPneumotórax hipertensivo"} onChange={(e) => setTexto(e.target.value)} />
      <label style={{ ...rotulo, marginTop: 8 }}>Baralho (quando a linha não diz)</label>
      <input aria-label="Baralho da importação" style={{ ...CAMPO, marginTop: 5 }} value={baralho} onChange={(e) => setBaralho(e.target.value)} />
      {cartoes.length > 0 && <div style={nota(8)}>{cartoes.length} notas lidas{citadas.size ? ` · ${citadas.size} imagens citadas` : ""}
        {faltam.length > 0 && <span style={{ color: C.amber }}> · faltam: {faltam.slice(0, 4).join(", ")}{faltam.length > 4 ? "…" : ""}</span>}</div>}
      {msg && <div style={{ ...nota(6), color: /Falha/.test(msg) ? C.red : C.acento }}>{msg}</div>}
      <button disabled={!cartoes.length} style={{ ...BOTAO, marginTop: 9, width: "100%", opacity: cartoes.length ? 1 : 0.5 }} onClick={importar}>Importar {cartoes.length || ""} notas</button>
    </div>
  );
}
