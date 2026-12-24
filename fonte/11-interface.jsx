/* ---------- peças de interface reaproveitadas ---------- */
const CARTAO = { background: C.surface, padding: 14, marginBottom: 12, borderRadius: 12 };
const CAMPO = { width: "100%", padding: "9px 11px", border: `1px solid ${C.line}`, fontSize: 15, fontFamily: SANS,
  background: C.noite, color: C.ink, colorScheme: "dark", boxSizing: "border-box", borderRadius: 8 };
const BOTAO = { background: C.acento, color: C.noite, border: "none", padding: "10px 14px", fontSize: 13.5, cursor: "pointer",
  fontFamily: SANS, fontWeight: 600, borderRadius: 8 };
const BOTAO2 = { ...BOTAO, background: "transparent", color: C.acento, border: `1px solid ${C.acentoBorda}` };
const nota = (mt = 7, cor = C.ink2) => ({ fontSize: 12, color: cor, marginTop: mt, lineHeight: 1.5 });
// "i" que mostra ou esconde uma explicação fixa logo abaixo (3.0.1): quem já sabe como funciona não precisa lê-la toda vez.
// Área de toque de 44 px, com o desenho de 20 px.
function BotaoInfo({ aberto, alternar, rotulo = "Como funciona" }) {
  return (
    <button onClick={alternar} aria-expanded={aberto} aria-label={rotulo} title={rotulo}
      style={{ border: "none", background: "none", cursor: "pointer", width: 44, height: 44, margin: "-13px -12px -13px -8px", padding: 0,
        display: "inline-flex", alignItems: "center", justifyContent: "center", verticalAlign: "middle", flexShrink: 0 }}>
      <span aria-hidden="true" style={{ width: 20, height: 20, boxSizing: "border-box", borderRadius: 10, border: `1.5px solid ${aberto ? C.acento : C.ink3}`,
        color: aberto ? C.acento : C.ink2, fontSize: 12, fontWeight: 700, fontFamily: SERIF, fontStyle: "italic",
        display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1 }}>i</span>
    </button>
  );
}
const rotulo = { fontSize: 12.5, color: C.ink2, display: "block" };

// seção da aba Dados: abre e fecha; lembra o que ficou aberto enquanto o app estiver aberto
const GRUPOS_ABERTOS = new Set();
function Grupo({ titulo, resumo, children }) {
  const [aberto, setAberto] = useState(() => GRUPOS_ABERTOS.has(titulo));
  const alternar = () => { if (aberto) GRUPOS_ABERTOS.delete(titulo); else GRUPOS_ABERTOS.add(titulo); setAberto(!aberto); };
  return (
    <div style={{ borderBottom: `1px solid ${C.line}` }}>
      <button data-grupo="" aria-expanded={aberto} onClick={alternar} style={{ width: "100%", display: "flex", alignItems: "center", gap: 10,
        justifyContent: "space-between", background: "none", border: "none", padding: "14px 2px", cursor: "pointer", color: C.ink, textAlign: "left", fontFamily: SANS }}>
        <span style={{ minWidth: 0 }}>
          <span style={{ fontFamily: SERIF, fontSize: 16, display: "block" }}>{titulo}</span>
          {resumo && <span style={{ fontSize: 12, color: C.ink2, display: "block", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{resumo}</span>}
        </span>
        <span aria-hidden="true" style={{ color: C.ink2, fontSize: 18, transform: aberto ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
      </button>
      {aberto && <div style={{ paddingBottom: 16 }}>{children}</div>}
    </div>);
}
const Secao = ({ titulo, resumo, children }) => <Grupo titulo={titulo} resumo={resumo}><div style={CARTAO}>{children}</div></Grupo>;
const Opcao = ({ marcada, aoMudar, cor = C.acento, children }) => (
  <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, cursor: "pointer", minHeight: 44 }}>
    <input type="checkbox" checked={marcada} onChange={(e) => aoMudar(e.target.checked)}
      style={{ accentColor: cor, width: 20, height: 20, flexShrink: 0, margin: 0 }} />
    {children}
  </label>);
const Faixa = ({ cfg, setCfg, chave, min, max, passo = 1, cor = C.acento, mt }) => (
  <input type="range" min={min} max={max} step={passo} value={cfg[chave]}
    style={{ width: "100%", accentColor: cor, ...(mt ? { marginTop: mt } : {}) }}
    onChange={(e) => setCfg({ ...cfg, [chave]: Number(e.target.value) })} />);
const Aviso = ({ cor = C.amber, fundo = C.amberSoft, children }) => (
  <div style={{ background: fundo, borderLeft: `3px solid ${cor}`, padding: "11px 12px", fontSize: 12.5, lineHeight: 1.5, borderRadius: 8 }}>
    {children}
  </div>);

/* ---------- primitivos ---------- */
const SecaoTitulo = ({ texto, cor }) => (
  <h2 style={{ fontFamily: SERIF, fontSize: 16, fontWeight: 500, color: cor || C.ink, margin: "20px 0 10px", lineHeight: 1.3 }}>{texto}</h2>);
const Vazio = ({ texto }) => (
  <div style={{ background: C.surface, padding: "16px 14px", fontSize: 13.5, color: C.ink2, lineHeight: 1.5, borderRadius: 12 }}>{texto}</div>);

/* ---------- montagem ---------- */
// Erro ao desenhar a tela: em vez de uma página em branco, avisa, mostra o erro e oferece recarregar ou baixar o
// backup do plano (os dados continuam no aparelho e na nuvem; nada é apagado aqui)
class Protecao extends React.Component {
  constructor(p) { super(p); this.state = { erro: null }; }
  static getDerivedStateFromError(erro) { return { erro }; }
  componentDidCatch(erro, info) { try { console.error(erro, info && info.componentStack); } catch {} }
  render() {
    const e = this.state.erro;
    if (!e) return this.props.children;
    const backup = () => baixar("estudos-backup-emergencia.json", lsGet(KEY) || "{}");
    return (
      <div role="alert" style={{ fontFamily: SANS, background: C.base, color: C.ink, minHeight: "100vh", padding: "32px 18px" }}>
        <div style={{ fontFamily: SERIF, fontSize: 22 }}>Algo deu errado ao mostrar o app</div>
        <div style={{ ...nota(8), fontSize: 13.5 }}>Seus dados continuam guardados no aparelho e na nuvem. Recarregue; se o erro voltar,
          baixe o backup e mande a mensagem abaixo para o Claude.</div>
        <pre style={{ whiteSpace: "pre-wrap", fontSize: 12, color: C.red, background: C.noite, padding: 10, borderRadius: 8, marginTop: 12 }}>
          {String((e && e.message) || e)} · versão {APP_VERSION}</pre>
        <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
          <button style={{ ...BOTAO, flex: 1 }} onClick={() => location.reload()}>Recarregar</button>
          <button style={{ ...BOTAO2, flex: 1 }} onClick={backup}>Baixar backup do plano</button>
        </div>
      </div>);
  }
}
