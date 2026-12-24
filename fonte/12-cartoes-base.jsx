/* ============================================================
   FLASHCARDS NO APP
   Notas e cartões vivem no próprio app (IndexedDB no aparelho, Firestore na nuvem), com o
   agendamento do FSRS-6 (ts-fsrs, empacotado em fsrs.js). A coleção do Anki entra uma vez,
   com o estado de memória de cada cartão, e depois o Anki deixa de ser necessário.

   Sincronização sem conflito:
   - revisões: cada aparelho grava só os próprios documentos, um por dia ("aparelho_AAAA-MM-DD"),
     com as respostas daquele dia. O estado de um cartão é sempre o estado importado mais as
     revisões em ordem de horário: todos os aparelhos chegam ao mesmo resultado;
   - notas: 512 documentos ("lotes"), cada nota substituída inteira quando editada;
   - imagens: um documento por imagem, já comprimida (o limite do Firestore é 1 MiB por documento);
     as maiores são divididas em partes. Nada vai para o Cloud Storage (exigiria plano pago).
   ============================================================ */
const CARTOES_PADRAO = { ativo: false, novosPorDia: 20, retencao: 0.9, segundosPorCartao: 10 };
const cfgCartoes = (cfg) => ({ ...CARTOES_PADRAO, ...((cfg && cfg.cartoes) || {}) });
const ETAPAS = ["1m", "10m"], REETAPAS = ["10m"];
// o dia de estudo vira às 4 h de São Paulo, como no Anki (o Brasil não tem horário de verão desde 2019)
const VIRADA_HORA = 4, FUSO_SP = "-03:00";
// (fuso fixo de -3 h: o cálculo roda dezenas de milhares de vezes ao refazer o agendamento, e o Intl é lento)
const diaDeEstudo = (ms) => new Date(ms - (3 + VIRADA_HORA) * 3600e3).toISOString().slice(0, 10);
const inicioDoDia = (dia) => Date.parse(`${dia}T0${VIRADA_HORA}:00:00${FUSO_SP}`);
const fimDoDia = (ms) => inicioDoDia(addDays(diaDeEstudo(ms), 1));
const NOTAS_RESPOSTA = [[1, "Errei"], [2, "Difícil"], [3, "Bom"], [4, "Fácil"]];

// hash curto e estável (FNV-1a de 32 bits), para distribuir notas em lotes e nomear imagens na nuvem
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
// conteúdo de frente e verso (o que o Claude manda num lote) → impressão curta, para saber se mudou. Compara o texto
// e as imagens, não a marcação: abrir e salvar no editor (que reescreve o HTML) não conta como edição.
const textoComparavel = (h) => String(h || "").replace(/<img[^>]*?(?:src|data-nome)=["']?([^"'>\s]+)[^>]*>/gi, " [img:$1] ")
  .replace(/<br\s*\/?>|<\/(div|p|li)>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const hashTexto = (frente, verso) => fnv(textoComparavel(frente) + "\x1f" + textoComparavel(verso)).toString(36);
const hashConteudo = (n) => hashTexto((n.campos || [])[0], (n.campos || [])[1]);
// base com todos os cartões da nota suspensos (ou não): ocultar um cartão avaliado como mal feito
function baseOculta(n, modelo, v) {
  const base = { ...(n.base || {}) };
  ordsDaNota(n, modelo).forEach((o) => { base[o] = { ...(base[o] || paraGravar(cartaoVazio(n.criadaEm || 0))), suspenso: !!v }; });
  return base;
}
// 512 lotes: com 20 mil notas, ~40 por documento, longe do limite de 1 MiB do Firestore mesmo com notas longas
const LOTES = 512;
const loteDaNota = (id) => "l" + String(fnv(String(id)) % LOTES).padStart(3, "0");
const idMidia = (nome) => "m" + fnv(nome).toString(36) + "_" + fnv(nome + "#").toString(36);
const novoId = (p) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- armazenamento no aparelho (IndexedDB) ---------- */
const BancoCartoes = {
  _db: null,
  abrir() {
    if (!this._db) this._db = new Promise((ok, erro) => {
      const r = indexedDB.open("estudos-cartoes", 1);
      r.onupgradeneeded = () => ["notas", "modelos", "revisoes", "midia", "meta", "estados"]
        .forEach((s) => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); });
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    }).catch((e) => { this._db = null; throw e; });
    return this._db;
  },
  async todos(loja) {
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const st = db.transaction(loja).objectStore(loja), out = [];
      const r = st.openCursor();
      r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } else ok(out); };
      r.onerror = () => erro(r.error);
    });
  },
  async chaves(loja) { const db = await this.abrir(); return new Promise((ok, erro) => {
    const r = db.transaction(loja).objectStore(loja).getAllKeys(); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); },
  async ler(loja, k) { const db = await this.abrir(); return new Promise((ok, erro) => {
    const r = db.transaction(loja).objectStore(loja).get(k); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); },
  // pares [[chave, valor]]; valor undefined apaga
  async gravar(loja, pares) {
    if (!pares.length) return;
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const t = db.transaction(loja, "readwrite"), st = t.objectStore(loja);
      pares.forEach(([k, v]) => (v === undefined ? st.delete(k) : st.put(v, k)));
      t.oncomplete = () => ok(); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error);
    });
  },
};

/* ---------- agendamento (FSRS-6) ---------- */
const agendadores = new Map();
function agendador(retencao, maxIntervalo, variacao = false) {
  const k = retencao + "|" + maxIntervalo + "|" + variacao;
  if (!agendadores.has(k)) agendadores.set(k, FSRSLIB.fsrs(FSRSLIB.generatorParameters({
    request_retention: retencao, maximum_interval: maxIntervalo, enable_fuzz: variacao, enable_short_term: true,
    learning_steps: ETAPAS, relearning_steps: REETAPAS })));
  return agendadores.get(k);
}
// intervalo máximo: a próxima revisão não passa da data da prova (enquanto ela estiver a mais de uma semana)
const maxIntervaloAte = (ms, dataProva) => {
  const d = dataProva ? diffDays(diaDeEstudo(ms), dataProva) : 0;
  return d >= 7 ? d : 36500;
};
// dia de estudo como número (dias desde 1970) e de volta: contas rápidas no sorteio da data
const numDia = (ms) => Math.floor((ms - (3 + VIRADA_HORA) * 3600e3) / 86400e3);
const numDeData = (d) => Math.floor(Date.parse(d + "T00:00:00Z") / 86400e3);
const dataDeNum = (n) => new Date(n * 86400e3).toISOString().slice(0, 10);
// variação do intervalo, como a do Anki: ±15% de 3 a 7 dias, ±10% até 20, ±5% acima
const faixaVariacao = (ivl) => (ivl < 2.5 ? 0 : ivl < 7 ? 0.15 : ivl < 20 ? 0.1 : 0.05);
// Variação e dias leves: a revisão cai num dia da faixa sorteado com peso igual ao tempo de estudo do dia (pela
// escala e pelo bloco do internato). Dias de plantão recebem poucas revisões, "sem estudo" nenhuma, e a carga se
// espalha como a variação do Anki. O sorteio vem do cartão e do horário da resposta: o mesmo histórico dá a mesma
// data em qualquer aparelho.
function ajustarDiaLeve(c, ts, ctx, id) {
  if (!ctx || !ctx.cfg || c.state !== FSRSLIB.State.Review) return c;
  const f = faixaVariacao(c.scheduled_days); if (!f) return c;
  const dia = numDia(c.due.getTime()), delta = Math.max(1, Math.round(c.scheduled_days * f)), amanha = numDia(ts) + 1;
  const teto = ctx.cfg.dataProva && maxIntervaloAte(ts, ctx.cfg.dataProva) < 36500 ? numDeData(ctx.cfg.dataProva) : Infinity;
  const cap = (n) => { let v = ctx.capMemo.get(n); if (v === undefined) { v = Math.max(0, infoDia(dataDeNum(n), ctx.cfg, ctx.escala, ctx.blocosInt).min); ctx.capMemo.set(n, v); } return v; };
  let total = 0;
  const ini = Math.max(dia - delta, amanha), fim = Math.min(dia + delta, teto);
  ctx.janela = [ini, fim];   // dias consultados: uma mudança na escala só refaz os cartões que olharam para eles
  for (let n = ini; n <= fim; n++) total += cap(n);
  if (!total) return c;
  let r = (fnv(String(id) + ":" + ts) / 4294967296) * total, alvo = fim;
  for (let n = ini; n <= fim; n++) { const w = cap(n); if (r < w) { alvo = n; break; } r -= w; }
  const k = alvo - dia;
  if (!k) return c;
  return { ...c, due: new Date(c.due.getTime() + k * 86400e3), scheduled_days: c.scheduled_days + k };
}
function aplicarResposta(card, ts, nota, ctx, id = "") {
  const c0 = card.due instanceof Date ? card : { ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined };
  const cc = cfgCartoes(ctx && ctx.cfg);
  const r = agendador(cc.retencao, maxIntervaloAte(ts, ctx && ctx.cfg && ctx.cfg.dataProva), false).next(c0, new Date(ts), nota);
  return ajustarDiaLeve(r.card, ts, ctx, id);
}
// Ordem dos cartões novos (pedido do Renato, 16/12/2026): primeiro os baralhos da aula assistida mais recente; depois
// os das outras aulas assistidas nos últimos 14 dias, da mais recente para a mais antiga (mesma data: ordem do curso);
// depois a ordem do curso (posição mandada pelo lote). Baralho ligado a duas aulas recentes fica com o melhor posto.
function postoDosBaralhos(blocos, mapa, dia, janelaDias = 14) {
  const recentes = (blocos || []).map((b, i) => [b, i])
    .filter(([b]) => b && b.etapa >= 1 && b.dataAula && b.dataAula <= dia && diffDays(b.dataAula, dia) <= janelaDias)
    .sort((x, y) => (x[0].dataAula < y[0].dataAula ? 1 : x[0].dataAula > y[0].dataAula ? -1 : 0) || x[1] - y[1]);
  const posto = new Map();
  recentes.forEach(([b], r) => ((mapa || {})[b.id] || []).forEach((d) => { if (!posto.has(d)) posto.set(d, r); }));
  return posto;
}
function ordenarNovos(novos, posto = new Map()) {
  const R = (c) => (posto.has(c.nota.baralho) ? posto.get(c.nota.baralho) : 1e9);
  return novos.sort((a, b) => R(a) - R(b) || (a.nota.posicao ?? 0) - (b.nota.posicao ?? 0)
    || (a.nota.criadaEm || 0) - (b.nota.criadaEm || 0) || a.ord - b.ord);
}
const cartaoVazio = (ms) => FSRSLIB.createEmptyCard(new Date(ms));
// estado gravado (datas como número) <-> cartão do ts-fsrs
const paraGravar = (c) => ({ ...c, due: c.due.getTime(), last_review: c.last_review ? c.last_review.getTime() : null });
const doGravado = (g) => ({ ...g, due: new Date(g.due), last_review: g.last_review ? new Date(g.last_review) : undefined });
// estado guardado de um cartão (núcleo + último passo, com a chave da configuração em que foi calculado)
const nucleoParaGravar = (n) => ({ ...n, antes: paraGravar(n.antes), fim: n.fim ? { ...n.fim, card: paraGravar(n.fim.card) } : null });
const nucleoDoGravado = (v) => ({ ...v, antes: doGravado(v.antes), fim: v.fim && v.fim.card ? { ...v.fim, card: doGravado(v.fim.card) } : null });

/* ---------- exibição: modelos, omissão de palavras e oclusão de imagem ---------- */
const MODELOS_APP = {
  m_basico: { id: "m_basico", nome: "Básico", tipo: 0, campos: ["Frente", "Verso"],
    modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}" }], css: "" },
  m_invertido: { id: "m_invertido", nome: "Básico e invertido", tipo: 0, campos: ["Frente", "Verso"],
    modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}" },
      { nome: "Cartão 2", frente: "{{Verso}}", verso: "{{FrontSide}}<hr id=answer>{{Frente}}" }], css: "" },
  m_omissao: { id: "m_omissao", nome: "Omissão de palavras", tipo: 1, campos: ["Texto", "Extra"],
    modelos: [{ nome: "Omissão", frente: "{{cloze:Texto}}", verso: "{{cloze:Texto}}<br>{{Extra}}" }], css: "" },
  // cartões dos lotes do Claude: "Minhas anotações" é do usuário e nunca é trocado ao reimportar o lote
  m_claude: { id: "m_claude", nome: "Cartão do Claude", tipo: 0, campos: ["Frente", "Verso", "Minhas anotações"],
    modelos: [{ nome: "Cartão 1", frente: "{{Frente}}", verso: "{{FrontSide}}<hr id=answer>{{Verso}}{{#Minhas anotações}}"
      + "<div class=anotacoes><div class=anotacoes-titulo>Minhas anotações</div>{{Minhas anotações}}</div>{{/Minhas anotações}}" }], css: "" },
};
// limpeza por texto (reserva para quando não há DOMParser; no navegador vale prepararHtml): os atributos só são
// procurados dentro das tags, para não apagar texto comum como "onda = 3"
const limparHtml = (h) => String(h || "")
  .replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<(iframe|object|embed)[\s\S]*?>/gi, "")
  .replace(/<[a-z][^>]*>/gi, (tag) => tag.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["']?)\s*javascript:[^"'\s>]*\2/gi, ""))
  .replace(/\[sound:[^\]]*\]/g, "");
const decod = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const entidades = (s) => String(s).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
// Limpeza pelo próprio navegador (DOMParser, sem executar nada): tira scripts, quadros, formulários, atributos on* e
// endereços javascript:. Baralhos baixados da internet podem trazer scripts nos modelos; aqui eles não rodam.
// As imagens saem sem src (o nome do arquivo vai para data-nome), para não pedir o arquivo ao servidor do app.
const SVG_PROIBIDOS = new Set(["animate", "animatemotion", "animatetransform", "set", "discard", "handler", "listener", "foreignobject"]);
function prepararHtml(html) {
  if (typeof DOMParser === "undefined") return limparHtml(html);
  const doc = new DOMParser().parseFromString("<!doctype html><body>" + String(html || "") + "</body>", "text/html");
  doc.body.querySelectorAll("script,iframe,frame,frameset,object,embed,base,meta,link,form,input,button,textarea,select,noscript,template")
    .forEach((e) => e.remove());
  doc.body.querySelectorAll("*").forEach((e) => {
    // animações do SVG podem trocar o href de um link para javascript: sem que o atributo apareça na marcação
    if (SVG_PROIBIDOS.has(e.localName.toLowerCase())) { e.remove(); return; }
    [...e.attributes].forEach((a) => {
      const n = a.name.toLowerCase(), v = a.value.replace(/[\u0000-\u0020]/g, "").toLowerCase();
      if (n.startsWith("on") || n === "srcdoc" || n === "srcset" || (/^(javascript|vbscript|data:text)/.test(v) && /(href|src|action|background|poster|data)$/.test(n)))
        e.removeAttribute(a.name);
    });
    // <use> só para desenhos da própria imagem (#id), nunca para arquivos de fora
    if (e.localName.toLowerCase() === "use") ["href", "xlink:href"].forEach((a) => { if (!String(e.getAttribute(a) || "#").startsWith("#")) e.removeAttribute(a); });
    if (e.tagName === "IMG" && e.hasAttribute("src")) { e.setAttribute("data-nome", e.getAttribute("src")); e.removeAttribute("src"); }
    if (e.tagName === "A") { e.setAttribute("target", "_blank"); e.setAttribute("rel", "noopener noreferrer"); }
  });
  return doc.body.innerHTML;
}
const semHtml = (h) => String(h || "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
// campo vazio como o Anki entende: só espaços, <br> e <div> (uma imagem sozinha conta como conteúdo)
const campoVazio = (h) => !String(h || "").replace(/<\/?(br|div)\s*\/?>|&nbsp;|\s/gi, "");
const tem = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const RX_OMISSAO = /\{\{c(\d+)::([\s\S]*?)(?:::([^}]*?))?\}\}/g;
// números das omissões de um texto ({{c1::...}}, {{c2::...}})
const numerosOmissao = (t) => { const s = new Set(); String(t || "").replace(RX_OMISSAO, (_, n) => { s.add(Number(n)); return ""; }); return [...s].sort((a, b) => a - b); };
function renderOmissao(t, alvo, lado) {
  return String(t || "").replace(RX_OMISSAO, (_, n, txt, dica) => Number(n) !== alvo ? txt
    : lado === "frente" ? `<span class="cloze">[${dica ? dica : "…"}]</span>` : `<span class="cloze">${txt}</span>`);
}
// {{Campo}}, {{#Campo}}…{{/Campo}}, {{^Campo}}…{{/Campo}}, filtros (cloze:, text:, hint:, type:) e {{FrontSide}}
function preencherModelo(tmpl, campos, extras, alvo, lado) {
  let t = String(tmpl || "");
  for (let i = 0; i < 20; i++) {   // seções (inclusive aninhadas), de dentro para fora
    const antes = t;
    t = t.replace(/\{\{([#^])\s*([^}]+?)\s*\}\}((?:(?!\{\{[#^])[\s\S])*?)\{\{\/\s*\2\s*\}\}/g, (_, tipo, nome, dentro) => {
      const v = tem(campos, nome) ? campos[nome] : tem(extras, nome) ? String(extras[nome] || "") : "";
      return (tipo === "#") === !campoVazio(v) ? dentro : "";
    });
    if (t === antes) break;
  }
  return t.replace(/\{\{\s*([^}#^/][^}]*?)\s*\}\}/g, (_, expr) => {
    const partes = expr.split(":").map((x) => x.trim()), nome = partes.pop(), filtros = partes;
    let v = tem(extras, nome) ? extras[nome] : tem(campos, nome) ? campos[nome] : "";
    if (filtros.includes("type")) return "";
    if (filtros.includes("cloze")) v = renderOmissao(v, alvo, lado);
    if (filtros.includes("text")) v = semHtml(v);
    if (filtros.includes("hint") && !campoVazio(v)) v = `<details><summary>Dica</summary>${v}</details>`;
    return v == null ? "" : String(v);
  });
}
// oclusão de imagem do Anki: {{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}
function formasOclusao(t) {
  const out = [];
  String(t || "").replace(/\{\{c(\d+)::image-occlusion:([a-z]+)((?::[^:}]+)*)\}\}/gi, (_, n, forma, resto) => {
    const p = {}; resto.split(":").filter(Boolean).forEach((kv) => { const i = kv.indexOf("="); if (i > 0) p[kv.slice(0, i)] = kv.slice(i + 1); });
    out.push({ n: Number(n), forma: forma.toLowerCase(), p });
    return "";
  });
  return out;
}
const ehOclusao = (modelo) => !!modelo && modelo.modelos.some((m) => /image-occlusion/.test(m.frente + m.verso));
// cartões (ords) que uma nota gera
// Omissão: um cartão por número presente no texto (apagar o {{c2::}} apaga o cartão 2). Normal: os modelos com
// frente não vazia, mais os que vieram do Anki (o Anki mantém o cartão mesmo que a frente fique vazia).
function ordsDaNota(nota, modelo) {
  if (!modelo) return [];
  const base = nota.base ? Object.keys(nota.base).map(Number) : [];
  if (modelo.tipo === 1) {
    const nums = new Set();
    nota.campos.forEach((c) => { numerosOmissao(c).forEach((n) => nums.add(n)); formasOclusao(c).forEach((f) => nums.add(f.n)); });
    const l = [...nums].map((n) => n - 1);
    return (l.length ? l : base).sort((a, b) => a - b);
  }
  const campos = Object.fromEntries(modelo.campos.map((n, k) => [n, nota.campos[k] || ""]));
  const calc = modelo.modelos.map((m, i) => i).filter((i) => {
    if (base.includes(i)) return false;
    return !campoVazio(semHtml(preencherModelo(modelo.modelos[i].frente, campos, {}, 1, "frente").replace(/<img/gi, "x<img")));
  });
  return [...base.filter((o) => o < modelo.modelos.length), ...calc].sort((a, b) => a - b);
}
// html (ou oclusão) de um lado do cartão
function renderCartao(nota, modelo, ord, lado) {
  if (!modelo) return { html: nota.campos.join("<br>") };
  const campos = Object.fromEntries(modelo.campos.map((n, k) => [n, nota.campos[k] || ""]));
  const partes = String(nota.baralho || "").split("::");
  const extras = { Tags: (nota.tags || []).join(" "), Deck: nota.baralho || "", Subdeck: partes[partes.length - 1] || "",
    Card: (modelo.modelos[modelo.tipo === 1 ? 0 : ord] || {}).nome || "", Type: modelo.nome };
  const alvo = ord + 1, m = modelo.modelos[modelo.tipo === 1 ? 0 : ord] || modelo.modelos[0];
  if (ehOclusao(modelo)) {
    const formas = nota.campos.flatMap(formasOclusao);
    const imgCampo = nota.campos.find((c) => /<img/i.test(c)) || "";
    const src = (imgCampo.match(/src=["']?([^"'>\s]+)/i) || [])[1] || "";
    const textos = modelo.campos.map((n, k) => [n, nota.campos[k]]).filter(([, v]) => v && !/<img|image-occlusion/i.test(v));
    return { oclusao: { src: decod(src), formas, alvo, lado }, html: lado === "verso" ? textos.map(([, v]) => v).join("<br>") : textos.slice(0, 1).map(([, v]) => v).join("") };
  }
  const frente = limparHtml(preencherModelo(m.frente, campos, extras, alvo, "frente"));
  if (lado === "frente") return { html: frente };
  return { html: limparHtml(preencherModelo(m.verso, campos, { ...extras, FrontSide: frente }, alvo, "verso")) };
}
const imagensDoHtml = (h) => { const out = []; String(h || "").replace(/<img[^>]*?\ssrc=["']?([^"'>\s]+)/gi, (_, s) => { out.push(decod(entidades(s))); return ""; }); return out; };
const fmtTam = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/* ---------- imagens: compressão no aparelho ---------- */
const dadosMoveis = () => { const c = typeof navigator !== "undefined" && navigator.connection; return !!(c && (c.saveData || c.type === "cellular")); };
// tipo pela assinatura do arquivo (a extensão do nome nem sempre confere)
const tipoImagem = (b, nome) => b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b[0] === 0x47 && b[1] === 0x49 ? "image/gif"
  : b[8] === 0x57 && b[9] === 0x45 ? "image/webp" : tipoPeloNome(nome);
const TIPOS_IMG = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", bmp: "image/bmp" };
const tipoPeloNome = (n) => TIPOS_IMG[String(n).split(".").pop().toLowerCase()] || "application/octet-stream";
async function comprimirImagem(blob) {
  const tipo = blob.type || "";
  if (/svg|gif/.test(tipo) && blob.size < 900e3) return blob;
  if (!/^image\//.test(tipo)) return blob;
  let bmp; try { bmp = await createImageBitmap(blob); } catch { return blob; }
  const lado = Math.max(bmp.width, bmp.height), escala = Math.min(1, 1600 / lado);
  if (escala === 1 && blob.size < 300e3) { bmp.close && bmp.close(); return blob; }
  const w = Math.max(1, Math.round(bmp.width * escala)), h = Math.max(1, Math.round(bmp.height * escala));
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  cv.getContext("2d").drawImage(bmp, 0, 0, w, h); bmp.close && bmp.close();
  const out = await new Promise((ok) => cv.toBlob(ok, "image/webp", 0.82));
  return out && out.size < blob.size ? out : blob;
}
