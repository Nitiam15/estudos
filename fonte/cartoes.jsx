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
  async guardarMidia(nome, blob, sincronizar = true) {
    await BancoCartoes.gravar("midia", [[nome, { tipo: blob.type || tipoPeloNome(nome), blob, tam: blob.size }]]);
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

/* ---------- sincronização dos flashcards (Firestore) ---------- */
// liga e desliga a sincronização dos cartões junto com o login
Sync.on(() => CartoesSync.talvezLigar());
// o Firestore recusa valores undefined (e listas dentro de listas, que o app não usa): ida e volta em JSON
const paraNuvemJSON = (v) => JSON.parse(JSON.stringify(v));
// o que foi alterado sem login vai na primeira conexão; o resto já está na nuvem (não sobrescreve edições mais novas)
const Pendentes = {
  _k: (t) => "estudos:cartoes-pendentes:" + t,
  ler(t) { try { return new Set(JSON.parse(lsGet(this._k(t)) || "[]")); } catch { return new Set(); } },
  somar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.add(i)); lsSet(this._k(t), JSON.stringify([...s])); },
  limpar(t, ids) { const s = this.ler(t); ids.forEach((i) => s.delete(i)); lsSet(this._k(t), JSON.stringify([...s])); },
};
const CartoesSync = {
  _uid: null, _unsubs: [], _fila: Promise.resolve(), status: "", _ouvintes: new Set(),
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _set(s) { this.status = s; this._ouvintes.forEach((f) => f(s)); },
  pronto() { return !!(Sync._fb && Sync._db && Sync.user); },
  _col(nome) { return Sync._fb.collection(Sync._db, "usuarios", Sync.user.uid, nome); },
  _doc(nome, id) { return Sync._fb.doc(Sync._db, "usuarios", Sync.user.uid, nome, id); },
  talvezLigar() {
    if (!this.pronto() || !Cartoes.pronto) { this.desligar(); return; }
    if (this._uid === Sync.user.uid) return;
    this.desligar(); this._uid = Sync.user.uid;
    const F = Sync._fb;
    const erro = (e) => this._set("erro: " + (e.code || e.message));
    // Notas e revisões: só os documentos atualizados depois do último visto (pelo horário do servidor), para que
    // abrir o app não releia tudo a cada vez (o plano gratuito conta leituras por documento).
    const ouvir = (colecao, tipo, aplicar, vazio) => {
      const k = `estudos:cartoes-cursor-${tipo}:${this._uid}`;
      if (vazio) lsSet(k, "0");   // aparelho sem os dados (primeira vez, ou o navegador apagou): lê tudo
      const q = F.query(this._col(colecao), F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
      this._unsubs.push(F.onSnapshot(q, (snap) => {
        let max = 0; const gravacoes = [];
        snap.docChanges().forEach((ch) => {
          if (ch.type === "removed") return;
          const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
          gravacoes.push(aplicar(ch.doc.id, d));
          if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis) max = Math.max(max, d.atualizadoEm.toMillis());
        });
        // o cursor só avança depois que o recebido está gravado no aparelho (fechar o app no meio não perde nada);
        // margem de 1 min: um documento gravado quase junto não fica para trás
        Promise.all(gravacoes).then(() => { if (max) lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3))); }).catch(() => {});
      }, erro));
    };
    ouvir("cartoes_notas", "notas", (id, d) => Cartoes.mesclarNotas(d.notas), !Cartoes.notas.size);
    ouvir("cartoes_revisoes", "revisoes", (id, d) => Cartoes.mesclarRevisoes(id, d.revs || {}), !Cartoes.revisoes.size);
    this._unsubs.push(F.onSnapshot(this._doc("cartoes_meta", "modelos"), (snap) => {
      if (snap.exists()) Cartoes.mesclarModelos((snap.data() || {}).modelos);
    }, erro));
    this.baixarFaltantes();
    this._set("ligado");
    this.enviarPendentes();
  },
  desligar() { this._unsubs.forEach((u) => { try { u(); } catch {} }); this._unsubs = []; this._uid = null; },
  _enfileirar(fn) { this._fila = this._fila.then(fn).catch((e) => this._set("erro: " + (e.code || e.message))); return this._fila; },
  // Fica marcado como pendente até o servidor confirmar: sem login, sem conexão, cota do dia esgotada ou app fechado
  // no meio do envio, a gravação é refeita na próxima conexão (todas podem ser repetidas sem efeito colateral).
  // o status mostra erro enquanto alguma gravação continuar falhando (uma que dá certo não esconde a outra)
  _falhas: new Map(),
  _gravar(tipo, ids, fn) {
    Pendentes.somar(tipo, ids);
    if (!this.pronto()) return Promise.resolve();
    const chave = tipo + ":" + ids.slice(0, 3).join(",");
    return this._enfileirar(async () => {
      try {
        await fn(Sync._fb); Pendentes.limpar(tipo, ids);
        if (this._falhas.delete(chave)) this._set(this._falhas.size ? "erro: " + [...this._falhas.values()][0] : "ligado");
      } catch (e) { Pendentes.somar(tipo, ids); this._falhas.set(chave, e.code || e.message); throw e; }
    });
  },
  // o que foi gravado sem login vai quando a conexão existir: as revisões deste aparelho (documentos só dele) e as
  // notas, tipos de nota e imagens alterados nesse período
  async enviarPendentes() {
    const ms = Pendentes.ler("modelos"), ns = Pendentes.ler("notas"), rs = Pendentes.ler("revisoes"), im = Pendentes.ler("midia");
    const sumiu = (tipo, ids, existe) => Pendentes.limpar(tipo, [...ids].filter((i) => !existe(i)));
    sumiu("modelos", ms, (i) => Cartoes.modelos.has(i)); sumiu("notas", ns, (i) => Cartoes.notas.has(i)); sumiu("revisoes", rs, (i) => Cartoes.revisoes.has(i));
    if (ms.size) this.gravarModelos([...ms].map((id) => Cartoes.modelos.get(id)).filter(Boolean));
    if (ns.size) this.gravarNotas([...ns].map((id) => Cartoes.notas.get(id)).filter(Boolean));
    rs.forEach((docId) => { const revs = Cartoes.revisoes.get(docId); if (revs)
      this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId), { revs: paraNuvemJSON(revs), atualizadoEm: F.serverTimestamp() }, { merge: true })); });
    im.forEach((nome) => this.gravarMidia(nome));
    await this._fila;
  },
  // cada lote é uma gravação independente: um lote com problema não segura os outros
  gravarNotas(notas) {
    if (!notas.length) return Promise.resolve();
    const porLote = new Map();
    notas.forEach((n) => { const l = loteDaNota(n.id); (porLote.get(l) || porLote.set(l, []).get(l)).push(n); });
    const tamanhos = new Map();
    Cartoes.notas.forEach((n) => { const l = loteDaNota(n.id); if (porLote.has(l)) tamanhos.set(l, (tamanhos.get(l) || 0) + JSON.stringify(n).length); });
    return Promise.all([...porLote].map(([lote, l]) => this._gravar("notas", l.map((n) => n.id), async (F) => {
      const tam = tamanhos.get(lote) || 0;
      if (tam > 900e3) throw new Error(`lote ${lote} de notas com ${fmtTam(tam)}, acima do limite de 1 MiB do Firestore`);
      // cada nota substituída inteira (mergeFields): um campo removido não sobrevive na nuvem
      for (let i = 0; i < l.length; i += 400) {
        const parte = l.slice(i, i + 400), dados = { notas: {}, atualizadoEm: F.serverTimestamp() };
        parte.forEach((n) => { dados.notas[n.id] = paraNuvemJSON(n); });
        await F.setDoc(this._doc("cartoes_notas", lote), dados, { mergeFields: [...parte.map((n) => new F.FieldPath("notas", n.id)), "atualizadoEm"] });
      }
    })));
  },
  gravarModelos(lista) {
    if (!lista.length) return Promise.resolve();
    const dados = { modelos: {} }; lista.forEach((m) => { dados.modelos[m.id] = paraNuvemJSON(m); });
    return this._gravar("modelos", lista.map((m) => m.id), (F) => F.setDoc(this._doc("cartoes_meta", "modelos"), dados,
      { mergeFields: lista.map((m) => new F.FieldPath("modelos", m.id)) }));
  },
  gravarRevisao(docId, rid, valor) {
    return this._gravar("revisoes", [docId], (F) => F.setDoc(this._doc("cartoes_revisoes", docId),
      { revs: { [rid]: valor === null ? F.deleteField() : paraNuvemJSON(valor) }, atualizadoEm: F.serverTimestamp() }, { merge: true }));
  },
  // imagem em um documento (ou em partes de até ~900 KB, se for maior)
  // a imagem é lida do aparelho na hora do envio: milhares de imagens na fila não ficam todas na memória
  gravarMidia(nome) {
    const id = idMidia(nome);
    return this._gravar("midia", [nome], async (F) => {
      const m = await BancoCartoes.ler("midia", nome); if (!m) return;
      const blob = m.blob;
      const b = new Uint8Array(await blob.arrayBuffer()), PARTE = 900 * 1024, n = Math.ceil(b.length / PARTE) || 1;
      if (n === 1) { await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), dados: F.Bytes.fromUint8Array(b) }); return; }
      for (let i = 0; i < n; i++) await F.setDoc(this._doc("cartoes_midia", id + "_p" + i), { dados: F.Bytes.fromUint8Array(b.subarray(i * PARTE, (i + 1) * PARTE)) });
      await F.setDoc(this._doc("cartoes_midia", id), { nome, tipo: blob.type || tipoPeloNome(nome), partes: n });
    });
  },
  // imagens citadas nas notas que ainda não estão neste aparelho (para estudar sem internet depois)
  baixarFaltantes() {
    clearTimeout(this._tFaltantes);
    this._tFaltantes = setTimeout(async () => {
      if (!this.pronto() || this._baixando) return;
      // em dados móveis ou com economia de dados ligada, as imagens vêm só quando o cartão aparece
      const con = typeof navigator !== "undefined" && navigator.connection;
      if (con && (con.saveData || con.type === "cellular")) return;
      this._baixando = true;
      try {
        const nomes = new Set();
        Cartoes.notas.forEach((n) => { if (!n.apagada) n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => nomes.add(x))); });
        const tem = new Set(await BancoCartoes.chaves("midia").catch(() => []));
        for (const nome of nomes) {
          if (tem.has(nome) || !this.pronto()) continue;
          const b = await this.baixarMidia(nome);
          if (b) await Cartoes.guardarMidia(nome, b, false);
        }
      } finally { this._baixando = false; }
    }, 5000);
  },
  _ausentes: new Set(),   // imagens que a nuvem não tem (nesta sessão): não pergunta de novo a cada exibição
  async baixarMidia(nome) {
    if (!this.pronto() || this._ausentes.has(nome)) return null;
    const F = Sync._fb, id = idMidia(nome);
    try {
      const s = await F.getDoc(this._doc("cartoes_midia", id)); if (!s.exists()) { this._ausentes.add(nome); return null; }
      const d = s.data();
      if (d.dados) return new Blob([d.dados.toUint8Array()], { type: d.tipo });
      const partes = [];
      for (let i = 0; i < d.partes; i++) { const p = await F.getDoc(this._doc("cartoes_midia", id + "_p" + i)); if (!p.exists()) return null; partes.push(p.data().dados.toUint8Array()); }
      return new Blob(partes, { type: d.tipo });
    } catch { return null; }
  },
};

/* ---------- importação da coleção do Anki (.colpkg/.apkg) ---------- */
// protobuf mínimo: campo -> lista de valores (varint como número, bytes como Uint8Array)
function lerProto(b) {
  const out = {}; let i = 0;
  const varint = () => { let r = 0, m = 1, x; do { x = b[i++]; r += (x & 0x7f) * m; m *= 128; } while (x & 0x80); return r; };
  while (i < b.length) {
    const k = varint(), campo = Math.floor(k / 8), tipo = k & 7; let v;
    if (tipo === 0) v = varint();
    else if (tipo === 2) { const n = varint(); v = b.subarray(i, i + n); i += n; }
    else if (tipo === 1) { v = b.subarray(i, i + 8); i += 8; }
    else if (tipo === 5) { v = b.subarray(i, i + 4); i += 4; }
    else break;
    (out[campo] || (out[campo] = [])).push(v);
  }
  return out;
}
const texto8 = (v) => (v ? new TextDecoder().decode(v) : "");
async function importarAnki(arquivo, progresso = (_msg) => {}) {
  progresso("Abrindo o pacote…");
  const { SQL, L } = await AnkiLocal.carregar();
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const ehZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  const itens = ehZip ? L.listarZip(bytes) : null;
  const { db } = await L.abrir(SQL, { principal: ehZip ? bytes : bytes.slice() }, (b) => AnkiLocal.inflar(b));
  const todas = (sql) => { const st = db.prepare(sql), out = []; try { while (st.step()) out.push(st.get()); } finally { st.free(); } return out; };
  try {
    const tabelas = new Set(todas("SELECT name FROM sqlite_master WHERE type='table'").map((r) => r[0]));
    const crt = Number(todas("SELECT crt FROM col")[0][0]) * 1000;
    progresso("Lendo tipos de nota…");
    const modelos = new Map();
    if (tabelas.has("notetypes")) {
      todas("SELECT id, name, config FROM notetypes").forEach(([id, nome, conf]) => {
        const p = lerProto(conf || new Uint8Array());
        modelos.set(String(id), { id: "a" + id, nome: String(nome), tipo: Number((p[1] || [0])[0]) === 1 ? 1 : 0, css: texto8((p[3] || [])[0]), campos: [], modelos: [] });
      });
      todas("SELECT ntid, ord, name FROM fields ORDER BY ntid, ord").forEach(([nt, ord, nome]) => { const m = modelos.get(String(nt)); if (m) m.campos[ord] = String(nome); });
      todas("SELECT ntid, ord, name, config FROM templates ORDER BY ntid, ord").forEach(([nt, ord, nome, conf]) => {
        const m = modelos.get(String(nt)), p = lerProto(conf || new Uint8Array());
        if (m) m.modelos[ord] = { nome: String(nome), frente: texto8((p[1] || [])[0]), verso: texto8((p[2] || [])[0]) };
      });
    } else {
      const js = JSON.parse(todas("SELECT models FROM col")[0][0] || "{}");
      Object.values(js).forEach((m) => modelos.set(String(m.id), { id: "a" + m.id, nome: m.name, tipo: m.type === 1 ? 1 : 0, css: m.css || "",
        campos: (m.flds || []).sort((a, b) => a.ord - b.ord).map((f) => f.name),
        modelos: (m.tmpls || []).sort((a, b) => a.ord - b.ord).map((t) => ({ nome: t.name, frente: t.qfmt, verso: t.afmt })) }));
    }
    const baralhos = new Map(L.baralhosDaColecao({ db }).map((d) => [String(d.id), d.nome]));
    progresso("Lendo o histórico de revisões…");
    const revlog = new Map();
    todas("SELECT id, cid, ease, type FROM revlog ORDER BY id").forEach(([id, cid, ease, tipo]) => {
      if (!(ease >= 1 && ease <= 4) || tipo === 4 || tipo === 5) return;   // 4 e 5 = reagendamento manual
      const l = revlog.get(String(cid)) || []; l.push([Number(id), Number(ease)]); revlog.set(String(cid), l);
    });
    progresso("Lendo notas e cartões…");
    const notas = new Map();
    todas("SELECT id, mid, flds, tags FROM notes").forEach(([id, mid, flds, tags]) => {
      const m = modelos.get(String(mid));
      notas.set(String(id), { id: "a" + id, modelo: m ? m.id : "m_basico", campos: String(flds).split("\x1f"),
        tags: String(tags || "").trim().split(/\s+/).filter(Boolean), baralho: "", criadaEm: Number(id), atualizadaEm: 0, origem: "anki", base: {} });
    });
    const agora = Date.now(), semFsrs = { n: 0 };
    const ag = agendador(0.9, 36500, false);
    let posicao = 0;
    todas("SELECT id, nid, did, odid, ord, type, queue, due, odue, ivl, reps, lapses, data FROM cards ORDER BY nid, ord").forEach(
      ([id, nid, did, odid, ord, tipo, fila, due, odue, ivl, reps, lapses, data]) => {
        const n = notas.get(String(nid)); if (!n) return;
        if (!n.baralho) n.baralho = baralhos.get(String(Number(odid) ? odid : did)) || "Sem baralho";
        let dados = {}; try { dados = JSON.parse(data || "{}"); } catch {}
        const venc = Number(odid) && Number(odue) ? Number(odue) : Number(due);
        const hist = revlog.get(String(id)) || [];
        const ultima = hist.length ? hist[hist.length - 1][0] : null;
        let card;
        if (Number(tipo) === 0) { card = paraGravar(cartaoVazio(n.criadaEm)); n.posicao = n.posicao ?? (Number(due) || posicao++); }
        else {
          let s = Number(dados.s), d = Number(dados.d);
          if (!(s > 0 && d > 0)) {
            // sem o FSRS ligado no Anki: o estado de memória vem do histórico de revisões, como faz o FSRS Helper
            semFsrs.n++;
            let c = cartaoVazio(hist.length ? hist[0][0] : n.criadaEm);
            hist.forEach(([ts, e]) => { c = ag.next(c, new Date(ts), e).card; });
            s = hist.length ? c.stability : Math.max(0.5, Number(ivl) || 1); d = hist.length ? c.difficulty : 5;
          }
          // revisão e aprendizado entre dias (fila 3): "due" em dias desde a criação da coleção (crt já está na hora
          // da virada do dia); aprendizado do mesmo dia: segundos desde 1970
          const emDias = Number(tipo) === 2 || Number(fila) === 3;
          const dueMs = emDias ? crt + venc * 86400e3 : venc * 1000;
          card = { due: dueMs, stability: s, difficulty: d, elapsed_days: 0, scheduled_days: Math.max(0, Number(ivl) || 0),
            learning_steps: 0, reps: Number(reps) || hist.length, lapses: Number(lapses) || 0,
            state: Number(tipo) === 2 ? FSRSLIB.State.Review : Number(tipo) === 3 ? FSRSLIB.State.Relearning : FSRSLIB.State.Learning,
            last_review: ultima || (Number(tipo) === 2 ? dueMs - Math.max(1, Number(ivl) || 1) * 86400e3 : agora) };
        }
        if (Number(fila) === -1) card.suspenso = true;
        n.base[Number(ord)] = card;
      });
    // imagens citadas nas notas
    progresso("Lendo as imagens…");
    const citadas = new Set(); notas.forEach((n) => n.campos.forEach((c) => imagensDoHtml(c).forEach((x) => citadas.add(x))));
    // imagens fixas dos modelos (ex.: "_logo.png") e do CSS (url(...))
    modelos.forEach((m) => {
      m.modelos.forEach((t) => [t.frente, t.verso].forEach((h) => imagensDoHtml(h).forEach((x) => citadas.add(x))));
      String(m.css || "").replace(/url\(\s*["']?([^"')]+)["']?\s*\)/gi, (_, x) => { if (!/^(data|https?):/i.test(x)) citadas.add(decod(x)); return ""; });
    });
    const midias = [];
    if (itens && itens.media) {
      let bruto = await L.extrairZip(bytes, itens.media, (b) => AnkiLocal.inflar(b)), nomes = {};
      if (bruto[0] === 0x7b) nomes = JSON.parse(new TextDecoder().decode(bruto));
      else {
        if (bruto[0] === 0x28 && bruto[1] === 0xb5) bruto = L.descomprimirZstd(bruto);
        (lerProto(bruto)[1] || []).forEach((ent, i) => { const p = lerProto(ent); nomes[String(p[255] ? p[255][0] : i)] = texto8((p[1] || [])[0]); });
      }
      Object.entries(nomes).forEach(([arq, nome]) => { if (citadas.has(nome) && itens[arq]) midias.push({ arq, nome }); });
    }
    const lista = [...notas.values()].filter((n) => Object.keys(n.base).length);
    lista.forEach((n) => { n.atualizadaEm = agora; });
    return { modelos: [...modelos.values()].filter((m) => m.modelos.length), notas: lista, midias, semFsrs: semFsrs.n,
      lerMidia: async (m) => { let b = await L.extrairZip(bytes, itens[m.arq], (x) => AnkiLocal.inflar(x)); if (b[0] === 0x28 && b[1] === 0xb5 && b[2] === 0x2f && b[3] === 0xfd) b = L.descomprimirZstd(b); return b; },
      faltando: [...citadas].filter((x) => !midias.some((m) => m.nome === x)).length };
  } finally { db.close(); }
}
// grava o que foi lido; imagens comprimidas uma a uma (para não esgotar a memória do aparelho)
async function gravarImportacao(r, progresso = (_msg) => {}) {
  await Cartoes.salvarModelos(r.modelos);
  for (let i = 0; i < r.notas.length; i += 500) {
    progresso(`Gravando notas ${Math.min(i + 500, r.notas.length)} de ${r.notas.length}…`);
    await Cartoes.salvarNotas(r.notas.slice(i, i + 500).map((n) => ({ ...n, atualizadaEm: Date.now() })), true, false);
  }
  Cartoes._emit();
  let antes = 0, depois = 0;
  for (let i = 0; i < r.midias.length; i++) {
    if (i % 10 === 0) progresso(`Comprimindo imagens ${i + 1} de ${r.midias.length}…`);
    const m = r.midias[i];
    try {
      const b = await r.lerMidia(m), blob = new Blob([b], { type: tipoPeloNome(m.nome) }), c = await comprimirImagem(blob);
      antes += blob.size; depois += c.size;
      await Cartoes.guardarMidia(m.nome, c);
    } catch { /* imagem ilegível: o cartão mostra o nome no lugar */ }
  }
  return { antes, depois };
}

/* ---------- importação de texto + imagens (cartões montados fora, ex.: pelo Claude) ---------- */
// linhas "frente<TAB>verso[<TAB>tags]" (ou ; ou ,), ou JSON [{ frente, verso, baralho, tags }]
function lerCartoesTexto(texto) {
  const t = String(texto || "").replace(/^\uFEFF/, "").trim();
  if (!t) return [];
  if (t[0] === "[" || t[0] === "{") {
    let j; try { j = JSON.parse(t); } catch { return []; }
    return (Array.isArray(j) ? j : j.cartoes || []).map((c) => ({ frente: String(c.frente ?? c.front ?? ""), verso: String(c.verso ?? c.back ?? ""),
      baralho: c.baralho || c.deck || "", tags: Array.isArray(c.tags) ? c.tags : String(c.tags || "").split(/\s+/).filter(Boolean) }))
      .filter((c) => c.frente);
  }
  const linhas = t.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#"));
  const sep = /\t/.test(linhas[0]) ? "\t" : ";";
  const tab = sep === "\t" ? linhas.map((l) => l.split("\t")) : lerTabela(linhas.join("\n"), ";");
  return tab.map((c) => ({ frente: c[0] || "", verso: c[1] || "", baralho: "", tags: String(c[2] || "").split(/\s+/).filter(Boolean) }))
    .filter((c) => c.frente.trim());
}

/* ---------- lotes do Claude: cartões enviados direto ao app ----------
   O Claude, no projeto de flashcards, publica cada lote aprovado na pasta lotes/ deste site, cifrado (AES-GCM com
   chave derivada da "chave dos lotes" por PBKDF2): o repositório é público, e só quem tem a chave lê. O índice
   (lotes/indice.bin) lista os lotes; o app importa os novos ou reenviados e guarda o que já importou na configuração,
   que sincroniza entre os aparelhos (um lote importado num aparelho não é importado de novo no outro). */
const LOTES_SAL = "estudos-lotes-v1", LOTES_ITER = 200000, LOTES_MAGICO = "ELT1";
const Lotes = {
  _k: null, _kTexto: null,
  async chave(texto) {
    if (this._kTexto === texto && this._k) return this._k;
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(texto), "PBKDF2", false, ["deriveKey"]);
    this._k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: enc.encode(LOTES_SAL), iterations: LOTES_ITER, hash: "SHA-256" },
      base, { name: "AES-GCM", length: 256 }, false, ["decrypt", "encrypt"]);
    this._kTexto = texto;
    return this._k;
  },
  // arquivo: "ELT1" + nonce (12 bytes) + JSON comprimido (gzip) e cifrado
  async abrir(buf, texto) {
    const b = new Uint8Array(buf), mag = new TextEncoder().encode(LOTES_MAGICO);
    if (b.length < 32 || mag.some((x, i) => b[i] !== x)) throw new Error("arquivo de lote inválido");
    let claro;
    try { claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.slice(4, 16), additionalData: mag }, await this.chave(texto), b.slice(16)); }
    catch { throw new Error("a chave dos lotes não abre este arquivo (confira a chave em Ajustes)"); }
    const txt = await new Response(new Blob([claro]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
    return JSON.parse(txt);
  },
  // o mesmo formato, no sentido contrário (o relatório de avaliações que vai para o Claude)
  async cifrar(obj, texto) {
    const mag = new TextEncoder().encode(LOTES_MAGICO), iv = crypto.getRandomValues(new Uint8Array(12));
    const gz = new Uint8Array(await new Response(new Blob([JSON.stringify(obj)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: mag }, await this.chave(texto), gz));
    const out = new Uint8Array(4 + 12 + c.length); out.set(mag); out.set(iv, 4); out.set(c, 16);
    return out;
  },
  async baixar(nome, texto) {
    const r = await fetch(`lotes/${nome}?t=${Date.now()}`, { cache: "no-store" });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`não foi possível baixar ${nome} (HTTP ${r.status})`);
    return this.abrir(await r.arrayBuffer(), texto);
  },
  async indice(texto) {
    const d = await this.baixar("indice.bin", texto);
    return d && Array.isArray(d.lotes) ? d.lotes.filter((l) => l && l.id && l.arquivo && /^[\w.-]+$/.test(l.arquivo)) : [];
  },
  pendentes(lista, feitos) { return lista.filter((l) => (feitos || {})[l.id] !== l.hash); },
  // Nota: id fixo pelo GUID do lote. Reenviar um lote corrigido troca o texto e mantém o agendamento e as respostas.
  // O que é do usuário não se perde: "Minhas anotações" (cartão do Claude) nunca é trocado; frente e verso editados
  // no app ficam como ele deixou, e a versão nova do Claude fica guardada em loteNovo (o editor oferece usar);
  // nota apagada por ele não volta. Cartão ocultado como mal feito volta quando o Claude manda uma versão diferente.
  notasDoLote(d, agora = Date.now()) {
    const ids = new Set(), r = { notas: [], sairam: [], novas: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
    (d.notas || []).filter((n) => n && n.guid && n.frente).forEach((n, i) => {
      const id = "g_" + String(n.guid).replace(/[^\w.-]/g, "_"), ex = Cartoes.notas.get(id);
      ids.add(id);
      if (ex && ex.apagada && !ex.apagadaPeloLote) { r.apagadasVoce++; return; }
      const frente = String(n.frente), verso = String(n.verso || ""), h = hashTexto(frente, verso);
      const modelo = n.modelo === "claude" ? "m_claude" : n.modelo === "omissao" || (n.modelo !== "basico" && numerosOmissao(frente).length > 0) ? "m_omissao" : "m_basico";
      const anot = ex && ex.modelo === "m_claude" ? (ex.campos || [])[2] || "" : "";
      const editada = !!(ex && !ex.apagada && ex.loteHash && hashConteudo(ex) !== ex.loteHash);
      const nota = { ...(ex || {}), id, baralho: String(n.baralho || d.titulo || "Lotes do Claude"), tags: Array.isArray(n.tags) ? n.tags.map(String) : [],
        criadaEm: ex ? ex.criadaEm : agora + i, origem: "lote:" + d.id, base: ex ? ex.base || {} : {}, apagada: false };
      // ordem do curso mandada pelo lote (vale também para nota que já existia; sem posição no lote, fica a anterior)
      const pos = n.posicao === null || n.posicao === undefined || n.posicao === "" ? NaN : Number(n.posicao);
      if (Number.isFinite(pos)) nota.posicao = pos; else if (ex && ex.posicao !== undefined) nota.posicao = ex.posicao; else delete nota.posicao;
      delete nota.apagadaPeloLote;
      if (editada) {
        // fica o texto do usuário; a versão nova do Claude (se mudou) fica à disposição no editor
        if (h !== ex.loteHash) nota.loteNovo = { frente, verso, hash: h, em: agora }; else delete nota.loteNovo;
        if (modelo === "m_claude" && ex.modelo !== "m_claude") { nota.modelo = "m_claude"; nota.campos = [...(ex.campos || []).slice(0, 2), ""]; }
        r.editadas++;
      } else {
        nota.modelo = modelo;
        nota.campos = modelo === "m_claude" ? [frente, verso, anot] : [frente, verso];
        nota.loteHash = h; delete nota.loteNovo;
      }
      const fb = ex && ex.feedback;
      if (fb && fb.nota === "ruim" && fb.ocultar && !fb.corrigido && !editada && fb.hash && fb.hash !== h) {
        nota.feedback = { ...fb, corrigido: agora };
        nota.base = baseOculta(nota, Cartoes.modelos.get(nota.modelo) || MODELOS_APP[nota.modelo], false);
        r.corrigidas++;
      }
      if (!ex || ex.apagada) r.novas++;
      r.notas.push(nota);
    });
    // nota que saiu do lote é apagada, a menos que o usuário tenha mexido nela (texto ou anotações)
    r.sairam = [...Cartoes.notas.values()].filter((n) => n.origem === "lote:" + d.id && !ids.has(n.id) && !n.apagada
      && !(n.loteHash && hashConteudo(n) !== n.loteHash) && !(n.modelo === "m_claude" && (n.campos || [])[2]))
      .map((n) => ({ ...n, apagada: true, apagadaPeloLote: true }));
    return r;
  },
  async importar(meta, texto, progresso = (_m) => {}) {
    progresso(`Baixando ${meta.titulo || meta.id}…`);
    const d = await this.baixar(meta.arquivo, texto);
    if (!d || d.formato !== "lote-estudos" || d.id !== meta.id) throw new Error(`o arquivo do lote ${meta.id} não confere com o índice`);
    const nomes = Object.keys(d.midia || {});
    for (let i = 0; i < nomes.length; i++) {
      if (i % 5 === 0) progresso(`Imagens ${i + 1} de ${nomes.length}…`);
      const bin = Uint8Array.from(atob(d.midia[nomes[i]]), (ch) => ch.charCodeAt(0));
      const tipo = bin[0] === 0x89 ? "image/png" : bin[0] === 0xff ? "image/jpeg" : bin[8] === 0x57 && bin[9] === 0x45 ? "image/webp" : tipoPeloNome(nomes[i]);
      await Cartoes.guardarMidia(nomes[i], await comprimirImagem(new Blob([bin], { type: tipo })));
    }
    const { notas, sairam, novas, editadas, corrigidas, apagadasVoce } = this.notasDoLote(d);
    for (let i = 0; i < notas.length; i += 500) {
      progresso(`Gravando notas ${Math.min(i + 500, notas.length)} de ${notas.length}…`);
      await Cartoes.salvarNotas(notas.slice(i, i + 500), true, false);
    }
    if (sairam.length) await Cartoes.salvarNotas(sairam, true, false);
    Cartoes._emit();
    return { notas: notas.length, novas, atualizadas: notas.length - novas, removidas: sairam.length, imagens: nomes.length,
      editadas, corrigidas, apagadasVoce };
  },
};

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
    let tot = { notas: 0, novas: 0, atualizadas: 0, removidas: 0, imagens: 0, editadas: 0, corrigidas: 0, apagadasVoce: 0 };
    try {
      for (const l of alvo) {
        const r = await Lotes.importar(l, chave, setMsg);
        Object.keys(tot).forEach((k) => { tot[k] += r[k]; });
        setCfg((c) => { const x = cfgCartoes(c); return { ...c, cartoes: { ...x, lotes: { ...(x.lotes || {}), [l.id]: l.hash } } }; });
      }
      const ret = substituir ? await retirar() : "";
      refazerAssociacao(substituir);
      setMsg(`Importado: ${tot.notas} notas (${tot.novas} novas, ${tot.atualizadas} atualizadas${tot.removidas ? `, ${tot.removidas} retiradas` : ""}), ${tot.imagens} imagens.`
        + (tot.editadas ? ` ${tot.editadas} editados por você mantidos (a versão nova do Claude fica no editor).` : "")
        + (tot.corrigidas ? ` ${tot.corrigidas} que você marcou como mal feitos voltaram corrigidos.` : "")
        + (tot.apagadasVoce ? ` ${tot.apagadasVoce} apagados por você continuam fora.` : "") + ret);
      concluido && concluido();
    } catch (e) { setErro(e.message || String(e)); setMsg(""); }
    setOcupado(false);
  };
  // 2.9.3: com 2 lotes ou mais, o botão "Importar todos" vem primeiro e a lista fica recolhida
  const varios = pend.length > 1, tamTotal = pend.reduce((s, l) => s + (l.tamanho || 0), 0);
  const corrigidos = pend.filter((l) => (cc.lotes || {})[l.id]).length;
  const botaoTodos = pend.length > 0 && (varios || mostrarAntigos) && <button disabled={ocupado} style={{ ...BOTAO, width: "100%", marginTop: 12, minHeight: 44 }}
    onClick={() => importar(pend, mostrarAntigos && escolhidos.length > 0)}>
    {varios ? `Importar todos (${pend.length})` : "Importar"}{mostrarAntigos && escolhidos.length ? " e retirar os antigos" : ""}</button>;
  return (
    <div style={{ ...CARTAO, marginBottom: 10, borderColor: C.acentoBorda }}>
      <div style={{ fontFamily: SERIF, fontSize: 16 }}>Lotes do Claude</div>
      {varios && <div style={nota(4)}>{pend.length} lotes para importar{corrigidos ? ` (${corrigidos === pend.length ? "todos" : corrigidos} com versão corrigida)` : ""} ·
        {" "}{pend.reduce((s, l) => s + (l.cartoes || 0), 0).toLocaleString("pt-BR")} cartões{tamTotal ? ` · ${fmtTam(tamTotal)} para baixar` : ""}</div>}
      {!mostrarAntigos && botaoTodos}
      {varios && <button onClick={() => setVerLotes((v) => !v)} style={{ border: "none", background: "none", color: C.acento, fontSize: 12.5,
        cursor: "pointer", fontFamily: SANS, padding: "12px 0", minHeight: 44, display: "block" }}>{verLotes ? "Esconder a lista" : `Ver os ${pend.length} lotes`}</button>}
      {(!varios || verLotes) && pend.map((l) => (
        <div key={l.id} style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 8 }}>
          <div style={{ flex: 1, fontSize: 13 }}>{l.titulo || l.id}
            <div style={{ fontSize: 11.5, color: C.ink2 }}>{l.cartoes || 0} cartões{l.imagens ? ` · ${l.imagens} imagens` : ""}{l.tamanho ? ` · ${fmtTam(l.tamanho)}` : ""}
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
          <span style={{ fontSize: 11.5, color: C.ink2 }}>{r.feitosHoje ? `${r.feitosHoje} respostas hoje` : ""}</span>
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
