/* ---------- DADOS ---------- */
function PainelSync({ sync }) {
  const [email, setEmail] = useState(""); const [senha, setSenha] = useState("");
  const configurado = !!(window.FIREBASE_CONFIG && window.FIREBASE_CONFIG.apiKey);
  const [t, cor] = ROTULO_SYNC[sync.status] || ROTULO_SYNC.local;
  return (
    <div style={CARTAO}>
      <div style={{ fontSize: 13, color: cor, marginBottom: 10 }}>● {t}</div>
      {!configurado && (
        <div style={{ fontSize: 12.5, color: C.ink2, lineHeight: 1.55 }}>
          O Firebase ainda não foi configurado, então o progresso fica só neste aparelho. Siga o LEIA-ME para
          preencher o arquivo <code>firebase-config.js</code>.
        </div>
      )}
      {configurado && sync.user && (
        <>
          <div style={{ fontSize: 13, lineHeight: 1.5 }}>Conectado como {sync.user.email || sync.user.nome}</div>
          <div style={nota(6)}>
            Sem internet, as marcações ficam guardadas no aparelho e são enviadas quando a conexão voltar.
          </div>
          <button style={{ ...BOTAO2, marginTop: 11, width: "100%" }} onClick={() => Sync.sair()}>Sair</button>
        </>
      )}
      {configurado && !sync.user && sync.status !== "conectando" && sync.status !== "indisponivel" && (
        <>
          <button style={{ ...BOTAO, width: "100%" }} onClick={() => Sync.entrarGoogle()}>Entrar com Google</button>
          <div style={{ fontSize: 11.5, color: C.ink2, margin: "12px 0 6px", textAlign: "center" }}>ou com e-mail e senha</div>
          <input style={CAMPO} type="email" placeholder="e-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input style={{ ...CAMPO, marginTop: 7 }} type="password" placeholder="senha (mín. 6 caracteres)" value={senha}
            onChange={(e) => setSenha(e.target.value)} />
          <div style={{ display: "flex", gap: 7, marginTop: 8 }}>
            <button style={{ ...BOTAO2, flex: 1 }} onClick={() => Sync.entrarEmail(email, senha, false)}>Entrar</button>
            <button style={{ ...BOTAO2, flex: 1 }} onClick={() => Sync.entrarEmail(email, senha, true)}>Criar conta</button>
          </div>
          <div style={nota(9)}>
            Use a mesma conta nos dois aparelhos. O login precisa de internet só na primeira vez.
          </div>
        </>
      )}
      {sync.erro && <div style={{ fontSize: 12.5, color: C.red, marginTop: 10, lineHeight: 1.5 }}>{sync.erro}</div>}
    </div>
  );
}

function PainelVersao() {
  const tem = useAtualizacao();
  const [info, setInfo] = useState(null); const [busy, setBusy] = useState(false);
  const verificar = async () => {
    setBusy(true);
    const r = await Atualizador.verificar();
    setInfo(r ? r : { erro: true }); setBusy(false);
  };
  return (
    <div style={CARTAO}>
      <div style={{ fontSize: 13 }}>Versão instalada: {APP_VERSION}</div>
      {tem ? (
        <button style={{ ...BOTAO2, marginTop: 11, width: "100%", background: C.acento, color: C.base, border: "none" }}
          onClick={() => Atualizador.aplicar()}>Instalar nova versão</button>
      ) : (
        <button style={{ ...BOTAO2, marginTop: 11, width: "100%" }} onClick={verificar} disabled={busy}>
          {busy ? "Verificando…" : "Verificar atualização"}
        </button>
      )}
      {info && !info.erro && (
        <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 9, lineHeight: 1.5 }}>
          Versão publicada: {info.versao}
          {info.versao === APP_VERSION ? " · você já está na mais recente." : " · baixando; o aviso de atualização aparece em instantes."}
          {info.notas && <><br />{info.notas}</>}
        </div>
      )}
      {info && info.erro && <div style={{ fontSize: 12.5, color: C.amber, marginTop: 9 }}>Sem conexão para verificar agora.</div>}
      <div style={nota(9)}>
        O app também verifica sozinho ao abrir e a cada hora. Seu progresso não é afetado pelas atualizações.
      </div>
    </div>
  );
}

function PainelAnki({ cfg, setCfg, blocos, lerAnki, ankiMsg, locAnki: loc, setLocAnki }) {
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [verMapa, setVerMapa] = useState(false);
  const [pasta, setPasta] = useState(AnkiLocal.nomePasta);
  const entrada = useRef(null);
  const mapa = cfg.ankiMapa || {};
  const nAssoc = blocos.filter((b) => (mapa[b.id] || []).length).length;
  const usados = new Set(Object.values(mapa).flat());
  const fonte = fonteAnki(loc);
  const atualizarLoc = (o) => setLocAnki(o);
  const setMapa = (m) => setCfg({ ...cfg, ankiMapa: m });
  const ocupado = async (f) => { setBusy(true); setMsg(""); try { return await f(); } catch (e) { setMsg(e.name === "AbortError" ? "" : e.message); return null; } finally { setBusy(false); } };

  const buscarBaralhos = () => ocupado(async () => {
    const lista = await Anki.baralhos(loc.url);
    atualizarLoc({ baralhos: lista }); setMsg(`${lista.length} baralhos encontrados.`); return lista;
  });
  const associar = async () => {
    // AnkiConnect: busca agora; pasta/arquivo: usa os baralhos da última leitura da coleção
    const lista = fonte === "conectar" ? (loc.baralhos.length ? loc.baralhos : await buscarBaralhos()) : loc.baralhos;
    if (!lista || !lista.length) { setMsg(fonte === "conectar" ? "" : "Leia a coleção uma vez primeiro (botão “Ler do Anki”)."); return; }
    const novo = { ...associarAutomatico(blocos, lista) };
    Object.keys(mapa).forEach((k) => { if ((mapa[k] || []).length) novo[k] = mapa[k]; }); // mantém o que você já ajustou
    setMapa(novo);
    setMsg(`${blocos.filter((b) => (novo[b.id] || []).length).length} de ${blocos.length} aulas associadas. Confira a lista abaixo.`);
    setVerMapa(true);
  };
  const conectar = () => ocupado(async () => {
    const nome = await AnkiLocal.conectarPasta(); setPasta(nome);
    setMsg(`Pasta “${nome}” conectada.`); await lerAnki({ manual: true });
  });
  const FONTES = [["pasta", "AnkiDroid neste aparelho (pasta)"], ["arquivo", "Arquivo exportado do Anki"], ["conectar", "Anki no computador (AnkiConnect)"]];

  const porSemana = {};
  blocos.forEach((b) => (porSemana[b.semana] ||= []).push(b));
  const chip = { display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11.5, padding: "3px 4px 3px 8px",
    border: `1px solid ${C.line}`, color: C.card, margin: "4px 5px 0 0", maxWidth: "100%" };

  return (
    <div style={CARTAO}>
      {cfgCartoes(cfg).ativo && <div style={{ fontSize: 12.5, color: C.amber, marginBottom: 10, lineHeight: 1.45 }}>Os flashcards do app estão ativos
        (aba Cartões): a leitura do Anki fica desligada. A associação aula → baralho abaixo continua valendo, agora com os baralhos do app.</div>}
      <Opcao marcada={loc.ativo} aoMudar={(v) => {
        atualizarLoc({ ativo: v, fonte });
        if (!v && cfg.ankiLeitor && cfg.ankiLeitor.id === idAparelho()) setCfg({ ...cfg, ankiLeitor: null });   // libera a vez
      }}>Ler do Anki neste aparelho</Opcao>
      <div style={nota(7)}>
        As contagens lidas aqui chegam aos outros aparelhos pela sincronização: basta ativar em um deles.
      </div>
      {loc.ativo && (
        <>
          <div role="radiogroup" aria-label="De onde ler" style={{ display: "grid", gap: 8, marginTop: 12 }}>
            {FONTES.map(([v, t]) => (
              <label key={v} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, cursor: "pointer" }}>
                <input type="radio" name="fonte-anki" checked={fonte === v} onChange={() => atualizarLoc({ fonte: v })}
                  style={{ accentColor: C.acento, width: 17, height: 17, flexShrink: 0 }} />{t}</label>))}
          </div>
          {outroLeitor(cfg) && <div style={{ ...nota(9), color: C.amber }}>
            As contagens vêm agora do {outroLeitor(cfg).nome}. Uma leitura feita aqui (botão abaixo ou “Ler do Anki” na semana)
            passa a leitura para este aparelho.</div>}
          {fonte === "pasta" && (temPasta() ? <>
            <div style={nota(9)}>
              Uma vez só: toque em conectar e escolha a pasta <b>AnkiDroid</b> (Armazenamento interno › AnkiDroid). O app só
              lê a pasta; nunca altera a sua coleção. Depois, a leitura acontece ao abrir o app e ao voltar do AnkiDroid.
            </div>
            <button style={{ ...BOTAO2, marginTop: 9, width: "100%" }} disabled={busy} onClick={conectar}>
              {pasta ? `Pasta conectada: ${pasta} · trocar` : "Conectar pasta do AnkiDroid"}</button>
          </> : <div style={{ ...nota(9), color: C.amber }}>
            Este navegador não permite ler pastas. Use “Arquivo exportado” (ou atualize o Chrome para a versão 132 ou mais nova).
          </div>)}
          {fonte === "arquivo" && <>
            <div style={nota(9)}>
              No AnkiDroid: ⋮ › <b>Exportar coleção</b> (sem mídia) e compartilhe com <b>Estudos</b>; ou salve o arquivo e escolha-o
              aqui. Também servem os backups do AnkiDroid (pasta AnkiDroid › backup).
            </div>
            <button style={{ ...BOTAO2, marginTop: 9, width: "100%" }} disabled={busy} onClick={() => entrada.current.click()}>Escolher arquivo exportado</button>
            <input ref={entrada} type="file" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) ocupado(() => lerAnki({ arquivo: f, manual: true })); }} />
          </>}
          {fonte === "conectar" && <>
            <label style={{ ...rotulo, marginTop: 11 }}>Endereço do AnkiConnect</label>
            <input style={{ ...CAMPO, marginTop: 4 }} value={loc.url} onChange={(e) => atualizarLoc({ url: e.target.value.trim() })} />
            <button style={{ ...BOTAO2, marginTop: 9, width: "100%" }} disabled={busy} onClick={buscarBaralhos}>{busy ? "Conectando…" : "Testar conexão"}</button>
          </>}
          <div style={{ display: "flex", gap: 7, marginTop: 9, flexWrap: "wrap" }}>
            <button style={{ ...BOTAO, flex: 1 }} disabled={busy} onClick={associar}>Associar baralhos</button>
            {fonte !== "arquivo" && <button style={{ ...BOTAO2, flex: 1 }} disabled={busy} onClick={() => ocupado(() => lerAnki({ manual: true }))}>Ler do Anki agora</button>}
          </div>
        </>
      )}
      <div role="status" aria-live="polite">
        {msg && <div style={{ fontSize: 12.5, color: C.acento, marginTop: 9, lineHeight: 1.5 }}>{msg}</div>}
        {loc.ativo && ankiMsg && <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 }}>{ankiMsg}</div>}
      </div>

      <div style={{ marginTop: 13 }}><Opcao marcada={cfg.ankiAuto} aoMudar={(v) => setCfg({ ...cfg, ankiAuto: v })} cor={C.card}>Marcar a revisão sozinho quando o baralho zerar</Opcao></div>
      <div style={nota(7)}>
        A revisão de flashcards é marcada quando o baralho do tema não tem mais cartões vencidos e você revisou
        pelo menos um cartão dele desde sábado.
      </div>

      <button onClick={() => setVerMapa(!verMapa)} style={{ border: "none", background: "none", color: C.acento, fontSize: 13,
        cursor: "pointer", padding: 0, marginTop: 12, textDecoration: "underline" }}>
        {verMapa ? "Ocultar associações" : `Ver associações (${nAssoc} de ${blocos.length} aulas)`}
      </button>
      {verMapa && (
        <div style={{ marginTop: 8 }}>
          {Object.keys(porSemana).sort().map((sem) => (
            <div key={sem} style={{ borderTop: `1px solid ${C.line}`, padding: "7px 0" }}>
              <div style={{ fontSize: 12, color: C.ink2 }}>Semana {sem}</div>
              {porSemana[sem].map((b) => {
                const decks = mapa[b.id] || [];
                return (
                  <div key={b.id} style={{ marginTop: 6 }}>
                    <div style={{ fontSize: 13, color: decks.length ? C.ink : C.amber }}>{b.tema}</div>
                    <div>
                      {decks.map((d) => (
                        <span key={d} style={chip}>
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.split("::").pop()}</span>
                          <button aria-label="Remover baralho" onClick={() => setMapa({ ...mapa, [b.id]: decks.filter((x) => x !== d) })}
                            style={{ border: "none", background: "none", color: C.ink2, cursor: "pointer", padding: "0 3px", fontSize: 12 }}>✕</button>
                        </span>))}
                    </div>
                    {loc.baralhos.length > 0 && (
                      <select value="" onChange={(e) => e.target.value && setMapa({ ...mapa, [b.id]: [...decks, e.target.value] })}
                        style={{ ...CAMPO, fontSize: 12.5, padding: "5px 6px", marginTop: 5 }}>
                        <option value="">+ adicionar baralho</option>
                        {loc.baralhos.filter((d) => !decks.includes(d)).map((d) => (
                          <option key={d} value={d}>{usados.has(d) ? "• " : ""}{d}</option>))}
                      </select>
                    )}
                  </div>);
              })}
            </div>))}
          {loc.baralhos.length > 0 && (() => {
            const livres = loc.baralhos.filter((d) => !usados.has(d));
            return livres.length > 0 && (
              <div style={{ borderTop: `1px solid ${C.line}`, paddingTop: 8, marginTop: 4 }}>
                <div style={{ fontSize: 12, color: C.ink2 }}>Baralhos sem aula ({livres.length})</div>
                <div style={{ fontSize: 12.5, color: C.amber, lineHeight: 1.6, marginTop: 3 }}>
                  {livres.map((d) => d.split("::").pop()).join(" · ")}
                </div>
              </div>);
          })()}
          <div style={{ fontSize: 11.5, color: C.ink2, marginTop: 8, lineHeight: 1.5 }}>
            Aulas em amarelo estão sem baralho. Na lista de adicionar, "•" indica baralho já usado em outra aula.
            Um mesmo baralho pode servir a duas aulas (ex.: Trauma I e II).
          </div>
        </div>
      )}
    </div>
  );
}

// curso ativo e importação de outro cronograma (CSV exportado do Notion ou JSON)
function PainelCurso({ curso, trocarCurso, blocos }) {
  const [nomeC, setNomeC] = useState("MED 2027");
  const [inicio, setInicio] = useState("2027-01-10");
  const [texto, setTexto] = useState("");
  const [res, setRes] = useState(null);
  const arquivo = useRef(null);
  const avaliar = (t) => { setTexto(t); setRes(t.trim() ? montarCurso(t, { nome: nomeC, inicio }) : null); };
  const semanas = ordemDe(cronoDe(curso));
  return (
    <div style={CARTAO}>
      <div style={{ fontSize: 13.5 }}>Curso ativo: <b>{nomeDoCurso(curso)}</b></div>
      <div style={nota(4)}>{blocos.length} aulas em {semanas.length} semanas{curso && curso.inicio ? ` · início em ${fmt(curso.inicio)}` : ""}</div>
      <div style={{ marginTop: 12, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
        <div style={{ fontSize: 13 }}>Importar outro cronograma</div>
        <div style={nota(4)}>CSV exportado do Notion (colunas de semana, área, aula e aulas bônus) ou JSON. As estrelas das
          bônus e as trilhas de questões vêm do MEDCURSO 2026 quando o título coincide.</div>
        <label style={{ ...rotulo, marginTop: 10 }}>Nome do curso</label>
        <input style={{ ...CAMPO, marginTop: 5 }} value={nomeC} onChange={(e) => { setNomeC(e.target.value); if (texto) setRes(montarCurso(texto, { nome: e.target.value, inicio })); }} />
        <label style={{ ...rotulo, marginTop: 10 }}>Início do curso</label>
        <input style={{ ...CAMPO, marginTop: 5 }} type="date" value={inicio}
          onChange={(e) => { setInicio(e.target.value); if (texto) setRes(montarCurso(texto, { nome: nomeC, inicio: e.target.value })); }} />
        {inicio && <div style={nota(5)}>A semana do app começa no sábado: a semana 1 vai de {fmt(sabado(inicio))} a {fmt(addDays(sabado(inicio), 6))}.</div>}
        <div style={{ display: "flex", gap: 7, marginTop: 10 }}>
          <button style={BOTAO2} onClick={() => arquivo.current.click()}>Escolher arquivo</button>
          <input ref={arquivo} type="file" accept=".csv,.tsv,.txt,.json,text/csv,application/json" style={{ display: "none" }}
            onChange={async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) avaliar(await f.text()); }} />
        </div>
        <textarea rows={3} style={{ ...CAMPO, marginTop: 8, fontFamily: "monospace", fontSize: 12 }}
          placeholder="…ou cole aqui o CSV ou o JSON" value={texto} onChange={(e) => avaliar(e.target.value)} />
        {res && res.erro && <div style={{ fontSize: 12.5, color: C.red, marginTop: 8 }}>{res.erro}</div>}
        {res && res.curso && (<div style={{ marginTop: 10 }}>
          <Aviso cor={C.card} fundo={C.noite}>
            <b>{res.curso.nome}</b>: {res.resumo.aulas} aulas em {res.resumo.semanas} semanas · {res.resumo.bonus} aulas bônus,
            {" "}{res.resumo.comEstrelas} com estrelas de banca.
            {res.resumo.trilhaHerdada > 0 && <> Trilha de questões herdada em {res.resumo.trilhaHerdada} aulas.</>}
            {res.resumo.semArea > 0 && <span style={{ color: C.amber }}> {res.resumo.semArea} aulas sem área reconhecida entraram como Clínica.</span>}
            <div style={{ marginTop: 6, color: C.ink2 }}>
              Primeiras aulas: {res.curso.crono.slice(0, 3).map((c) => `${c[0]} · ${c[2]}`).join("; ")}</div>
          </Aviso>
          <button style={{ ...BOTAO, marginTop: 10, width: "100%" }} onClick={() => {
            if (!window.confirm(`Ativar ${res.curso.nome}?\n\nO progresso de ${nomeDoCurso(curso)} vai para um backup, baixado agora, ` +
              "e o novo cronograma começa do zero. Histórico semanal, escala, questões e ajustes continuam.")) return;
            trocarCurso({ ...res.curso, inicio }); setTexto(""); setRes(null);
          }}>Ativar este cronograma</button>
        </div>)}
      </div>
    </div>
  );
}

// blocos do internato (na ordem, com a duração de cada um) e perfis de carga
function PreencherUnifesp({ preencher }) {
  const [g, setG] = useState("F"), [sub, setSub] = useState("2");
  const campo = { ...CAMPO, padding: "7px 8px", fontSize: 13.5, width: "auto" };
  return (
    <div style={{ marginBottom: 12, paddingBottom: 12, borderBottom: `1px solid ${C.line}` }}>
      <div style={{ fontSize: 13 }}>Calendário do 6º ano · EPM/Unifesp 2027</div>
      <div style={{ display: "flex", gap: 7, marginTop: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ fontSize: 12, color: C.ink2 }}>Grupo{" "}
          <select aria-label="Grupo do internato" style={campo} value={g} onChange={(e) => setG(e.target.value)}>
            {"ABCDEFGHIJ".split("").map((x) => <option key={x}>{x}</option>)}</select></label>
        <label style={{ fontSize: 12, color: C.ink2 }}>Subgrupo{" "}
          <select aria-label="Subgrupo do internato" style={campo} value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="1">{g}1</option><option value="2">{g}2</option></select></label>
        <button style={{ ...BOTAO2, padding: "7px 11px", fontSize: 12.5 }} onClick={() => preencher(blocosUnifesp2027(g, sub))}>Preencher os blocos</button>
      </div>
      <div style={nota(5)}>Rodízios de 04/01 a 31/10/2027, com as férias de 31/05 a 06/06. Os perfis de carga são uma estimativa inicial
        (emergências e UTI pesados, enfermarias médios): ajuste nos perfis abaixo. Os feriados de 27 e 28/05 entram como folga na escala de maio.</div>
    </div>
  );
}
function PainelInternato({ cfg, setCfg }) {
  const it = cfg.internato || { inicio: "", blocos: [], perfis: {} };
  const perfis = perfisDe(cfg);
  // sobre a configuração mais recente (outro aparelho pode ter mudado algo enquanto a tela estava aberta)
  const salvar = (n) => setCfg((c) => ({ ...c, internato: { ...(c.internato || { inicio: "", blocos: [], perfis: {} }), ...n } }));
  const blocosDatados = blocosInternato({ ...cfg, internato: it.inicio ? it : { ...it, inicio: "2000-01-01" } });
  const mudarBloco = (i, campo, v) => salvar({ blocos: it.blocos.map((b, k) => (k === i ? { ...b, [campo]: v } : b)) });
  const mover = (i, d) => { const l = [...it.blocos], j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; salvar({ blocos: l }); };
  const [perfilAberto, setPerfilAberto] = useState("");
  const pequeno = { ...CAMPO, padding: "7px 8px", fontSize: 13.5 };
  const botaoMini = { width: 28, height: 30, border: `1px solid ${C.line}`, background: "transparent", color: C.ink2, borderRadius: 6,
    cursor: "pointer", padding: 0, fontSize: 13, flexShrink: 0 };
  return (
    <div style={CARTAO}>
      <PreencherUnifesp preencher={(blocos) => {
        if (it.blocos.length && !window.confirm("Substituir os blocos atuais pelos do calendário?")) return;
        salvar({ inicio: UNIFESP_2027.inicio, blocos: blocos.map((x, i) => ({ ...x, id: "u" + Date.now().toString(36) + i })) });
      }} />
      <label style={{ ...rotulo, marginTop: 12 }}>Início do primeiro bloco</label>
      <input style={{ ...CAMPO, marginTop: 5 }} type="date" value={it.inicio || ""} onChange={(e) => salvar({ inicio: e.target.value })} />
      <div style={nota(6)}>Coloque os blocos na ordem, com a duração em semanas. As datas de cada bloco saem daí.</div>
      {it.blocos.map((b, i) => (
        <div key={b.id} style={{ borderTop: `1px solid ${C.line}`, marginTop: 10, paddingTop: 10 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input aria-label="Nome do bloco" style={{ ...pequeno, flex: 1 }} value={b.nome} onChange={(e) => mudarBloco(i, "nome", e.target.value)} />
            <button aria-label="Subir bloco" style={botaoMini} onClick={() => mover(i, -1)}>↑</button>
            <button aria-label="Descer bloco" style={botaoMini} onClick={() => mover(i, 1)}>↓</button>
            <button aria-label="Remover bloco" style={{ ...botaoMini, color: C.red }} onClick={() => salvar({ blocos: it.blocos.filter((_, k) => k !== i) })}>✕</button>
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <select aria-label="Perfil de carga" style={{ ...pequeno, flex: 1.6 }} value={b.perfil} onChange={(e) => mudarBloco(i, "perfil", e.target.value)}>
              {Object.entries(perfis).map(([k, p]) => <option key={k} value={k}>{p.nome}</option>)}
            </select>
            <input aria-label="Semanas" inputMode="decimal" style={{ ...pequeno, flex: 0.7 }} value={String(b.semanas ?? "").replace(".", ",")}
              onChange={(e) => { const t = e.target.value.replace(",", ".");
                // aceita decimais durante a digitação ("1," → "1,5"); o cálculo das datas usa o número
                if (/^\d{0,2}(\.\d?)?$/.test(t)) mudarBloco(i, "semanas", t === "" || t.endsWith(".") ? t : Number(t)); }} />
            <span style={{ fontSize: 12, color: C.ink2, alignSelf: "center" }}>sem.</span>
          </div>
          {it.inicio && blocosDatados[i] && <div style={nota(5)}>{fmt(blocosDatados[i].ini)} a {fmt(blocosDatados[i].fim)}</div>}
        </div>))}
      <button style={{ ...BOTAO2, marginTop: 12, width: "100%" }} onClick={() => salvar({
        blocos: [...it.blocos, { id: "i" + Date.now().toString(36), nome: `Bloco ${it.blocos.length + 1}`, perfil: "enfermaria", semanas: 8 }] })}>
        Acrescentar bloco</button>
      {cfg.internato && <button style={{ ...BOTAO2, marginTop: 8, width: "100%", color: C.red, borderColor: C.red }}
        onClick={() => { if (window.confirm("Desligar o internato? A capacidade volta a ser a fixa em pontos por semana.")) setCfg({ ...cfg, internato: null }); }}>
        Desligar o internato</button>}

      <div style={{ marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
        <div style={{ fontSize: 13 }}>Perfis de carga (minutos de estudo por dia)</div>
        <div style={nota(4)}>Valores iniciais para calibrar com o uso. Plantões por semana: quantos o app supõe enquanto a escala do mês não sai.</div>
        {Object.entries(perfis).map(([k, p]) => (
          <div key={k} style={{ marginTop: 8 }}>
            <button onClick={() => setPerfilAberto(perfilAberto === k ? "" : k)} style={{ border: "none", background: "none", padding: 0,
              cursor: "pointer", color: C.acento, fontSize: 13, fontFamily: SANS, textAlign: "left" }}>
              {p.nome}: {p.util} min no dia comum · {p.plantao} no plantão · {p.pos} no pós · {p.folga} na folga</button>
            {perfilAberto === k && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginTop: 6 }}>
              {[["util", "Dia comum"], ["plantao", "Plantão"], ["pos", "Pós-plantão"], ["folga", "Folga e fim de semana"], ["plantoesSemana", "Plantões/semana"]].map(([c, r]) => (
                <label key={c} style={{ fontSize: 12, color: C.ink2 }}>{r}
                  <input inputMode="numeric" style={pequeno} value={p[c]} onChange={(e) => {
                    const v = Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0);
                    salvar({ perfis: { ...(it.perfis || {}), [k]: { ...((it.perfis || {})[k] || {}), [c]: v } } });
                  }} /></label>))}
            </div>}
          </div>))}
      </div>
      <div style={{ marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
        <Faixa cfg={cfg} setCfg={setCfg} chave="minPorPonto" min="10" max="30" passo="1" />
        <div style={{ fontSize: 13, marginTop: 6 }}>1 ponto = {cfg.minPorPonto} minutos</div>
        <div style={nota(4)}>Aula {5 * cfg.minPorPonto} min · bônus {3 * cfg.minPorPonto} · questões {2 * cfg.minPorPonto} · revisão {cfg.minPorPonto}.</div>
      </div>
    </div>
  );
}

function Dados({ estado, aplicarEstado, setCfg, setBlocos, setAdiados, plano, hoje, sync, lerAnki, ankiMsg, locAnki, setLocAnki, trocarCurso, roteiros = null }) {
  const { cfg, blocos, bonus, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso } = estado;
  const [saida, setSaida] = useState(""); const [nome, setNome] = useState("");
  const [texto, setTexto] = useState(""); const [msg, setMsg] = useState("");

  const exportar = (tipo) => {
    let out = "", n = "";
    if (tipo === "backup") { n = "estudos-backup.json"; out = JSON.stringify({ versao: 9, exportadoEm: hoje, cfg, blocos, bonus, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso }, null, 2); }
    else if (tipo === "historico") {
      n = "cumprimento-semanal.csv";
      const l = ["semana_iniciada_em;itens_planejados;itens_cumpridos;pontos_planejados;pontos_cumpridos;meta_inicial_pontos"];
      Object.keys(registro).sort().forEach((k) => { const r = registro[k];
        const tp = r.planejados.reduce((a, p) => a + (p.peso || 0), 0);
        const fp = r.planejados.filter((p) => r.feitos.includes(p.id)).reduce((a, p) => a + (p.peso || 0), 0);
        l.push([k, r.planejados.length, r.feitos.length, tp, fp, r.meta0 ?? ""].join(";")); });
      out = l.join("\n");
    } else if (tipo === "questoes") {
      n = "questoes.csv";
      const l = ["data;tema;etapa;banca;feitas;acertos;percentual"];
      Object.values(questoes || {}).sort((a, b) => String(a.em).localeCompare(String(b.em))).forEach((r) =>
        l.push([r.em, String(r.tema || "").replace(/;/g, ","), r.etapa || "", r.banca || "", r.feitas, r.acertos, pctAcerto(r)].join(";")));
      out = l.join("\n");
    } else {
      n = "plano-semanal.csv";
      const l = ["semana_de;capacidade;tipo;etapa;semana_curso;tema;pontos;adiada_vezes"];
      plano.semanas.forEach((s) => s.itens.forEach((i) =>
        l.push([s.seg, s.cap, i.tipo, i.rotulo, i.semana, i.tema.replace(/;/g, ","), i.peso, i.adiado || 0].join(";"))));
      out = l.join("\n");
    }
    setSaida(out); setNome(n); setMsg("");
    baixar(n, out);
  };

  return (
    <div>
      <div style={{ ...nota(14), marginBottom: 4 }}>Toque numa seção para abrir.</div>
      <Grupo titulo="Sincronização" resumo={(ROTULO_SYNC[sync && sync.status] || ROTULO_SYNC.local)[0] + (sync && sync.user && sync.user.email ? ` · ${sync.user.email}` : "")}>
        <PainelSync sync={sync} /></Grupo>
      <Grupo titulo="Versão e atualizações" resumo={`Versão ${APP_VERSION}`}><PainelVersao /></Grupo>
      <Grupo titulo="Curso e cronograma" resumo={nomeDoCurso(curso)}>
        <PainelCurso curso={curso} trocarCurso={trocarCurso} blocos={blocos} /></Grupo>
      <Grupo titulo="Internato" resumo={cfg.internato && (cfg.internato.blocos || []).length ? `${cfg.internato.blocos.length} blocos a partir de ${fmt(cfg.internato.inicio)}` : "não configurado"}>
        <PainelInternato cfg={cfg} setCfg={setCfg} />
        {roteiros && <div style={{ fontSize: 12, color: C.ink2, marginTop: 10, lineHeight: 1.6 }}>
          Roteiros dos rodízios ({roteiros.lista.length}): {roteiros.fonte === "rede" ? "arquivo do repositório" : roteiros.fonte === "guardado" ? "cópia guardada no aparelho" : "os que vieram com esta versão"}
          {roteiros.atualizadoEm ? `, atualizado em ${roteiros.atualizadoEm}` : ""}{roteiros.recebidoEm ? ` (recebido ${new Date(roteiros.recebidoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })})` : ""}.
          {roteiros.erro && <span style={{ color: C.amber }}> A última busca falhou ({roteiros.erro}); segue valendo o que estava.</span>}
          {" "}Chegam sem versão nova do app: {roteiros.lista.map((r) => r.titulo || r.casa).join(", ")}.</div>}</Grupo>
      <Grupo titulo="Anki" resumo={cfgCartoes(cfg).ativo ? "flashcards do app em uso" : locAnki && locAnki.ativo ? "leitura ligada" : "leitura desligada"}>
        <PainelAnki cfg={cfg} setCfg={setCfg} blocos={blocos} lerAnki={lerAnki} ankiMsg={ankiMsg} locAnki={locAnki} setLocAnki={setLocAnki} /></Grupo>

      <Secao titulo={cfg.internato ? "Capacidade fora do internato" : "Capacidade semanal"} resumo={`${cfg.pontosSemana} pontos por semana`}>
        <Faixa cfg={cfg} setCfg={setCfg} chave="pontosSemana" min="10" max="60" passo="1" />
        <div style={{ fontSize: 13, marginTop: 6 }}>{cfg.pontosSemana} pontos por semana</div>
        <div style={{ fontSize: 12, color: C.ink2, marginTop: 8, lineHeight: 1.6 }}>
          Aula 5 · aula bônus 3 · questões 2 · revisão 1.<br />
          {cfg.internato ? "Vale para os dias fora dos blocos do internato. Dentro deles, a meta sai dos minutos de cada dia."
            : "Uma semana típica do curso custa cerca de 10 pontos só de aulas novas."}
        </div>
        {cfgCartoes(cfg).ativo && (
          <div style={{ fontSize: 12, color: C.ink2, marginTop: 8, lineHeight: 1.6 }}>
            Flashcards fora das revisões do plano: ~{fmtMin(flashPorDia(cfg))} por dia (média prevista dos próximos 7 dias, revista uma vez por
            semana). Saem do tempo de cada dia, na meta da semana e no plano do dia{cfg.internato ? ", também fora do internato" : ""}: os
            pontos por semana são o tempo total de estudo, com os flashcards dentro dele.{" "}
            <button style={{ border: "none", background: "none", padding: 0, cursor: "pointer", color: C.acento, fontSize: 12, fontFamily: SANS }}
              onClick={() => setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), flashSemana: null } }))}>recalcular agora</button>
          </div>)}
      </Secao>

      <Secao titulo="Horizonte do planejamento" resumo={`carga cheia até ${fmt(cfg.fimPrimario)}`}>
        <label style={rotulo}>Última aula do curso</label>
        <input style={{ ...CAMPO, marginTop: 5, marginBottom: 12 }} type="date" value={cfg.fimCronograma}
          onChange={(e) => setCfg({ ...cfg, fimCronograma: e.target.value })} />
        <label style={rotulo}>Fim do planejamento em carga cheia</label>
        <input style={{ ...CAMPO, marginTop: 5, marginBottom: 12 }} type="date" value={cfg.fimPrimario}
          onChange={(e) => setCfg({ ...cfg, fimPrimario: e.target.value })} />
        <label style={rotulo}>Fim do período de carga reduzida</label>
        <input style={{ ...CAMPO, marginTop: 5 }} type="date" value={cfg.fimReduzido}
          onChange={(e) => setCfg({ ...cfg, fimReduzido: e.target.value })} />
        <div style={{ marginTop: 12 }}>
          <Faixa cfg={cfg} setCfg={setCfg} chave="reducao" min="0.33" max="0.7" passo="0.01" />
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 }}>
            Redução de {Math.round(cfg.reducao * 100)}% entre {fmt(cfg.fimPrimario)} e {fmt(cfg.fimReduzido)}:
            {" "}{Math.round(cfg.pontosSemana * (1 - cfg.reducao))} pontos por semana. O mínimo permitido é 33%.
          </div>
        </div>
      </Secao>

      <Secao titulo="Redistribuição de metas" resumo={`em ${cfg.janelaRedistribuicao} semanas · até ${cfg.maxRevisoes} revisões e ${cfg.maxBonus} bônus`}>
        <Faixa cfg={cfg} setCfg={setCfg} chave="janelaRedistribuicao" min="1" max="6" passo="1" />
        <div style={{ fontSize: 13, marginTop: 6 }}>Espalhar por {cfg.janelaRedistribuicao} semanas</div>
        <div style={{ marginTop: 12 }}>
          <Faixa cfg={cfg} setCfg={setCfg} chave="tetoAdiado" min="0.1" max="0.6" passo="0.05" />
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 }}>
            Teto de {Math.round(cfg.tetoAdiado * 100)}% da semana ({Math.round(cfg.pontosSemana * cfg.tetoAdiado)} pontos) para metas adiadas.
          </div>
        </div>
        <div style={{ marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
          <Faixa cfg={cfg} setCfg={setCfg} chave="maxRevisoes" min="2" max="12" passo="1" />
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 6 }}>Máximo de {cfg.maxRevisoes} revisões por semana</div>
          <Faixa cfg={cfg} setCfg={setCfg} chave="maxBonus" min="1" max="8" passo="1" mt={12} />
          <div style={{ fontSize: 12.5, color: C.ink2, marginTop: 6, lineHeight: 1.5 }}>
            Máximo de {cfg.maxBonus} aulas bônus por semana. Os tetos valem além do limite de pontos e são reduzidos
            proporcionalmente nas semanas de carga menor.
          </div>
        </div>
        <button style={{ ...BOTAO2, marginTop: 14, width: "100%", color: C.red, borderColor: C.red }}
          onClick={() => { setAdiados({}); setMsg("Contador de adiamentos zerado."); }}>Zerar contador de adiamentos</button>
      </Secao>

      <Secao titulo="Aulas bônus" resumo={cfg.incluirBaixaPrioridade ? "com as de baixa prioridade" : "só as prioritárias"}>
        <Faixa cfg={cfg} setCfg={setCfg} chave="semanasAdiamentoBonus" min="1" max="12" passo="1" cor={C.star} />
        <div style={{ fontSize: 13, marginTop: 6 }}>Bônus trocada volta à fila depois de {cfg.semanasAdiamentoBonus} semanas</div>
        <div style={nota(7)}>
          No começo de cada semana o app pergunta se você quer trocar as bônus sugeridas. As trocadas saem da
          semana e entram outras do mesmo nível de estrelas, enquanto houver.
        </div>
        <div style={{ marginTop: 14, borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
        <Opcao marcada={cfg.incluirBaixaPrioridade} aoMudar={(v) => setCfg({ ...cfg, incluirBaixaPrioridade: v })} cor={C.card}>Incluir bônus de até uma estrela na agenda</Opcao>
        <div style={{ fontSize: 12, color: C.ink2, marginTop: 10, lineHeight: 1.55 }}>
          Ligado, entram no fim da fila. Desligado, ficam disponíveis só na aba Bônus.
        </div>
        </div>
      </Secao>

      <Secao titulo="Exportar e restaurar" resumo="backup, plano, histórico e questões">
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <button style={BOTAO} onClick={() => exportar("backup")}>Backup completo</button>
          <button style={BOTAO2} onClick={() => exportar("plano")}>Plano semanal</button>
          <button style={BOTAO2} onClick={() => exportar("historico")}>Histórico</button>
          <button style={BOTAO2} onClick={() => exportar("questoes")}>Questões</button>
        </div>
        {saida && (<div style={{ marginTop: 11 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: C.ink2 }}>{nome}</span>
            <button style={{ ...BOTAO2, padding: "6px 12px", fontSize: 12.5 }}
              onClick={async () => { try { await navigator.clipboard.writeText(saida); setMsg("Copiado."); } catch { setMsg("Selecione e copie."); } }}>Copiar</button>
          </div>
          <textarea readOnly rows={6} value={saida} onClick={(e) => e.target.select()} style={{ ...CAMPO, fontFamily: "monospace", fontSize: 11.5 }} />
        </div>)}
        <textarea rows={3} style={{ ...CAMPO, marginTop: 11, fontFamily: "monospace", fontSize: 12.5 }}
          placeholder="Cole o JSON do backup" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button style={{ ...BOTAO2, marginTop: 8, width: "100%" }} onClick={() => {
          try { const d = JSON.parse(texto); if (!d.blocos) throw new Error();
            const cur = lerCurso(d.curso);
            aplicarEstado({ cfg: { ...DEFAULT_CFG, ...(d.cfg || {}) }, blocos: d.blocos, bonus: d.bonus || seedBonus(bonusDe(cur), prefixoDe(cur)),
              registro: d.registro || {}, adiados: d.adiados || {}, excluidos: d.excluidos || {}, anki: d.anki, bonusAdiado: d.bonusAdiado,
              escala: d.escala || {}, questoes: d.questoes || {}, curso: cur });
            setMsg("Backup restaurado."); setTexto("");
          } catch { setMsg("JSON inválido."); } }}>Restaurar backup</button>
        {msg && <div style={{ fontSize: 12.5, color: C.acento, marginTop: 9 }}>{msg}</div>}
      </Secao>

      <Secao titulo="Semana atual e prova" resumo={`semana ${cfg.semanaAtual} · ${cfg.nomeProva} em ${fmt(cfg.dataProva)}`}>
        <input style={CAMPO} type="number" min="1" max={ORDEM_SEMANAS[ORDEM_SEMANAS.length - 1] || 46} value={cfg.semanaAtual}
          onChange={(e) => setCfg({ ...cfg, semanaAtual: Number(e.target.value) || 1, semanaBaseSeg: sabado(hoje) })} />
        <div style={nota(7)}>
          A semana avança sozinha todo sábado. Ajuste aqui só se o curso pausar ou se você quiser pular.
        </div>
        <button style={{ ...BOTAO2, marginTop: 9, width: "100%" }}
          onClick={() => { setBlocos(seed(cfg, hoje)); setMsg("Estado recalculado."); }}>Recalcular estado das semanas</button>
        <input style={{ ...CAMPO, marginTop: 13 }} value={cfg.nomeProva} onChange={(e) => setCfg({ ...cfg, nomeProva: e.target.value })} />
        <input style={{ ...CAMPO, marginTop: 8 }} type="date" value={cfg.dataProva}
          onChange={(e) => setCfg({ ...cfg, dataProva: e.target.value, provisorio: false })} />
        {cfg.provisorio && <div style={{ fontSize: 12.5, color: C.amber, marginTop: 8, lineHeight: 1.45 }}>
          Data provisória até o edital. No ciclo de 2026, a Unifesp foi em 29/11 e a USP-SP em 06/12.</div>}
      </Secao>
    </div>
  );
}
