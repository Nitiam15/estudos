/* ============================================================
   ANKI — leitura pelo AnkiConnect (Anki de computador aberto)
   A associação tema → baralhos e a última leitura sincronizam pelo
   Firebase; a leitura em si só acontece no aparelho que tem o Anki.
   ============================================================ */
const ANKI_LOCAL = "estudos:anki-local";
const ANKI_PADRAO = { ativo: false, url: "http://127.0.0.1:8765", baralhos: [] };
// de onde vêm as contagens neste aparelho: pasta do AnkiDroid, arquivo exportado ou AnkiConnect (computador).
// Quem já usava o AnkiConnect (ativo, sem fonte gravada) continua com ele.
const ehMovel = () => /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || "");
const fonteAnki = (loc) => loc.fonte || (loc.ativo || !ehMovel() ? "conectar" : temPasta() ? "pasta" : "arquivo");
// Um aparelho lê o Anki por vez (cfg.ankiLeitor, sincronizado): duas coleções fora de sincronia (AnkiDroid já
// revisado × Anki do computador ainda não) fariam as revisões serem marcadas e desmarcadas alternadamente.
// Leituras automáticas só acontecem no aparelho da vez; ler à mão em outro aparelho passa a vez para ele.
const APARELHO = "estudos:aparelho";
const idAparelho = () => { let id = lsGet(APARELHO); if (!id) { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); lsSet(APARELHO, id); } return id; };
const nomeAparelho = () => { const u = navigator.userAgent || "";
  return /Android/i.test(u) ? (/Mobile/i.test(u) ? "celular Android" : "tablet Android") : /iPhone/i.test(u) ? "iPhone" : /iPad/i.test(u) ? "iPad"
    : /Windows/i.test(u) ? "computador Windows" : /Mac/i.test(u) ? "Mac" : "computador"; };
const outroLeitor = (cfg) => (cfg.ankiLeitor && cfg.ankiLeitor.id && cfg.ankiLeitor.id !== idAparelho() ? cfg.ankiLeitor : null);
const ankiLocal = () => { try { return { ...ANKI_PADRAO, ...JSON.parse(lsGet(ANKI_LOCAL) || "{}") }; } catch { return { ...ANKI_PADRAO }; } };
const salvarAnkiLocal = (o) => lsSet(ANKI_LOCAL, JSON.stringify(o));

const Anki = {
  async chamar(url, action, params = {}) {
    let r;
    try {
      // corpo como texto simples: evita a requisição prévia de CORS
      r = await fetch(url, { method: "POST", body: JSON.stringify({ action, version: 6, params }) });
    } catch {
      throw new Error("Anki não encontrado. Abra o Anki no computador e confira o AnkiConnect (veja o LEIA-ME).");
    }
    const j = await r.json();
    if (j.error) throw new Error("AnkiConnect: " + j.error);
    return j.result;
  },
  async baralhos(url) {
    const nomes = await this.chamar(url, "deckNames");
    // só baralhos-folha (sem subbaralhos), que correspondem aos tópicos
    return nomes.filter((n) => n !== "Default" && !nomes.some((m) => m.startsWith(n + "::"))).sort();
  },
  async ler(url, mapa, diasSemana) {
    const ids = Object.keys(mapa).filter((k) => (mapa[k] || []).length);
    if (!ids.length) return {};
    const esc = (d) => d.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    const acoes = [];
    ids.forEach((id) => {
      const q = "(" + mapa[id].map((d) => `deck:"${esc(d)}"`).join(" OR ") + ")";
      acoes.push({ action: "findCards", params: { query: q } });
      acoes.push({ action: "findCards", params: { query: q + " is:due" } });
      acoes.push({ action: "findCards", params: { query: q + " rated:" + diasSemana } });
    });
    const res = await this.chamar(url, "multi", { actions: acoes });
    const val = (x) => (Array.isArray(x) ? x : x && Array.isArray(x.result) ? x.result : []);
    const agora = Date.now(), out = {};
    ids.forEach((id, i) => {
      out[id] = { total: val(res[3 * i]).length, pend: val(res[3 * i + 1]).length, rev: val(res[3 * i + 2]).length, em: agora };
    });
    return out;
  },
};

// ---------- coleção do Anki lida no próprio aparelho: pasta do AnkiDroid ou arquivo exportado ----------
// O leitor (sql.js + vendor/anki-leitor.js) só é carregado quando usado. Só lê: nunca grava na coleção.
const temPasta = () => typeof window !== "undefined" && "showDirectoryPicker" in window;
const PASTA_NOME = "estudos:pasta-anki", PASTA_TRAVA = "estudos:pasta-anki-trava";
const Guarda = {   // IndexedDB mínimo: guarda o acesso à pasta entre aberturas do app
  abrir() { return new Promise((ok, erro) => { const r = indexedDB.open("estudos-anki", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("k"); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); },
  async ler(k) { const db = await this.abrir(); return new Promise((ok, erro) => {
    const r = db.transaction("k").objectStore("k").get(k); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); }); },
  async gravar(k, v) { const db = await this.abrir(); return new Promise((ok, erro) => {
    const t = db.transaction("k", "readwrite"); t.objectStore("k").put(v, k); t.oncomplete = () => ok(); t.onerror = () => erro(t.error); }); },
};
const AnkiLocal = {
  _libs: null,
  carregar() {
    if (!this._libs) this._libs = (async () => {
      const script = (src) => new Promise((ok, erro) => { const el = document.createElement("script"); el.src = src; el.onload = ok;
        el.onerror = () => erro(new Error("Não foi possível carregar o leitor do Anki.")); document.head.appendChild(el); });
      if (!window.initSqlJs) await script("./vendor/sql-wasm.js");
      if (!window.AnkiLeitor) await script("./vendor/anki-leitor.js");
      return { SQL: await window.initSqlJs({ locateFile: (f) => "./vendor/" + f }), L: window.AnkiLeitor };
    })().catch((e) => { this._libs = null; throw e; });
    return this._libs;
  },
  // descompacta (deflate) com teto de tamanho: um pacote corrompido ou malicioso não esgota a memória do aparelho
  async inflar(b) {
    const leitor = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader(), partes = [];
    let n = 0;
    for (;;) {
      const { done, value } = await leitor.read(); if (done) break;
      n += value.length;
      if (n > 1 << 30) { leitor.cancel().catch(() => {}); throw new Error("Pacote grande demais para este aparelho."); }
      partes.push(value);
    }
    const out = new Uint8Array(n); let o = 0;
    partes.forEach((p) => { out.set(p, o); o += p.length; });
    return out;
  },
  _pasta: null,   // acesso à pasta nesta sessão
  async conectarPasta() {
    const h = await window.showDirectoryPicker({ id: "ankidroid", mode: "read" });
    this._pasta = h; lsSet(PASTA_NOME, h.name); lsSet(PASTA_TRAVA, "");
    try { await Guarda.gravar("pasta", h); } catch { /* sem guardar: pede a pasta de novo na próxima abertura */ }
    return h.name;
  },
  nomePasta: () => lsGet(PASTA_NOME) || "",
  // Recupera o acesso guardado. Se a recuperação derrubar a página (navegador com falha nisso), a marca fica
  // gravada e as próximas aberturas não tentam de novo sozinhas: pedem para reconectar a pasta.
  async pasta() {
    if (this._pasta) return this._pasta;
    if (lsGet(PASTA_TRAVA) === "1") throw Object.assign(new Error("Reconecte a pasta do AnkiDroid em Dados › Anki (a última tentativa de abri-la falhou)."), { semPermissao: true });
    if (!lsGet(PASTA_NOME)) return null;
    // uma recuperação por vez (duas ao mesmo tempo veriam a trava uma da outra)
    if (!this._recuperando) this._recuperando = (async () => {
      lsSet(PASTA_TRAVA, "1");
      try { this._pasta = (await Guarda.ler("pasta")) || null; } finally { lsSet(PASTA_TRAVA, ""); }
      return this._pasta;
    })().finally(() => { this._recuperando = null; });
    return this._recuperando;
  },
  // pedir = true só quando você toca no botão (o navegador só mostra o pedido de permissão nesse caso).
  // anterior: assinatura (data e tamanho dos arquivos) da última leitura; se nada mudou, não relê.
  async lerPasta(pedir, anterior) {
    const h = await this.pasta().catch((e) => { if (e.semPermissao) throw e; return null; });
    if (!h) throw new Error("Conecte a pasta do AnkiDroid em Dados › Anki.");
    let perm = await h.queryPermission({ mode: "read" });
    if (perm !== "granted" && pedir) perm = await h.requestPermission({ mode: "read" });
    if (perm !== "granted") throw Object.assign(new Error("Toque em “Ler do Anki” para liberar a leitura da pasta."), { semPermissao: true });
    const alca = async (dir, nome) => { try { return await dir.getFileHandle(nome); } catch { return null; } };
    const arq = async (a) => { try { return a ? await a.getFile() : null; } catch { return null; } };
    const marca = (...fs) => fs.map((f) => (f ? f.lastModified + "/" + f.size : "-")).join(":");
    for (let tentativa = 1; ; tentativa++) {
      try {
        let dir = h, colA = await alca(h, "collection.anki2");
        if (!colA) { try { dir = await h.getDirectoryHandle("AnkiDroid"); colA = await alca(dir, "collection.anki2"); } catch {} }
        if (colA) {
          const walA = await alca(dir, "collection.anki2-wal");
          const col = await colA.getFile(), wal = await arq(walA), assinatura = marca(col, wal);
          if (anterior && assinatura === anterior) return { inalterado: true, assinatura };
          const principal = new Uint8Array(await col.arrayBuffer()), w = wal ? new Uint8Array(await wal.arrayBuffer()) : null;
          // o AnkiDroid pode ter gravado entre a leitura do banco e a do -wal: confere e, se mudou, lê de novo
          if (marca(await arq(colA), await arq(walA)) !== assinatura) {
            if (tentativa < 3) continue;
            throw new Error("A coleção estava sendo gravada pelo AnkiDroid. Tente de novo em instantes.");
          }
          return { arquivos: { principal, wal: w }, quando: Date.now(), origem: "pasta do AnkiDroid", assinatura };
        }
        // sem a coleção (pasta errada ou bloqueada): usa o backup automático mais recente
        let melhor = null;
        try { const bk = await dir.getDirectoryHandle("backup");
          for await (const [nome, fh] of bk.entries()) if (fh.kind === "file" && /\.colpkg$/i.test(nome)) {
            const f = await fh.getFile(); if (!melhor || f.lastModified > melhor.lastModified) melhor = f; } } catch {}
        if (!melhor) throw new Error("Não encontrei a coleção nessa pasta. Conecte a pasta “AnkiDroid” (Armazenamento interno › AnkiDroid).");
        const assinatura = "backup:" + melhor.name + ":" + marca(melhor);
        if (anterior && assinatura === anterior) return { inalterado: true, assinatura };
        return { arquivos: { principal: new Uint8Array(await melhor.arrayBuffer()) }, quando: Math.min(melhor.lastModified, Date.now()),
          origem: "backup do AnkiDroid", assinatura };
      } catch (e) {
        // arquivo alterado durante a leitura (o Chrome recusa ler): espera um pouco e tenta de novo
        if (e && e.name === "NotReadableError") {
          if (tentativa < 3) { await new Promise((ok) => setTimeout(ok, 400)); continue; }
          throw new Error("A coleção estava sendo gravada pelo AnkiDroid. Tente de novo em instantes.");
        }
        throw e;
      }
    }
  },
  // data do arquivo no futuro (relógio errado, cópia estranha) vira "agora": senão travaria as leituras seguintes
  async lerArquivo(f) {
    const agora = Date.now();
    return { arquivos: { principal: new Uint8Array(await f.arrayBuffer()) }, quando: Math.min(f.lastModified || agora, agora),
      origem: "arquivo exportado", parcial: /\.apkg$/i.test(f.name || "") };
  },
  // abre a coleção, lista os baralhos e conta por aula; mapaPara(baralhos) decide o mapa (associa na 1ª vez)
  async processar(leitura, mapaPara) {
    const { SQL, L } = await this.carregar();
    const col = await L.abrir(SQL, leitura.arquivos, this.inflar);
    leitura.arquivos = null;
    try {
      if (!L.temAgendamento(col)) throw new Error("Este arquivo não tem o histórico de revisões (exportado sem agendamento). No AnkiDroid, use ⋮ › Exportar coleção.");
      const baralhos = L.nomesFolha(col), mapa = mapaPara(baralhos), dia = dataISO(leitura.quando);
      const dias = Math.min(365, diffDays(sabado(dia), dia) + 1);
      return { baralhos, mapa, contagens: L.contar(col, mapa, dias, leitura.quando) };
    } finally { col.db.close(); }
  },
};

// associação automática por semelhança de nomes (tema do cronograma × nome do baralho)
// títulos completos do MEDPlanner, usados só para comparar com os nomes dos baralhos
const TITULO_ORIGINAL = {
  "Amenorreia e ovário policístico": "Amenorreia e Ovário Policístico",
  "Diagnóstico de gravidez e pré-natal": "Diagnóstico de Gravidez, Modificações do Organismo Materno e Pré-Natal",
  "Assistência ao parto e parto prematuro": "Assistência Clínica ao Parto e Parto Prematuro",
  "Saúde do trabalhador + ética médica": "Saúde do Trabalhador e Ética Médica",
  "Crescimento, desenvolvimento e puberdade": "Crescimento e Desenvolvimento Normais; Puberdade Normal",
  "Anemias II (hemolíticas, falciforme)": "Anemia II Anemias Hemolíticas Anemia Falciforme",
  "Pré-operatório, risco cirúrgico e complicações": "Preparo Pré-Operatório, Risco Cirúrgico e Complicações em Cirurgia",
  "Doenças cirúrgicas do intestino I": "Doenças Cirúrgicas do Intestino I Vascular e Obstrução",
  "Doenças cirúrgicas do intestino II": "Doenças Cirúrgicas do Intestino II Diverticulose, Polipose, Câncer e Apendicite",
  "Sangramentos na gravidez II e DHP": "Sangramentos na Gravidez II e Doença Hemolítica Perinatal",
  "Pancreatite e câncer de pâncreas": "Pancreatite Aguda e Crônica, Câncer de Pâncreas",
  "Hepatologia; hepatites virais": "Introdução à Hepatologia; Hepatites Virais",
  "Cirrose: complicações e hipertensão porta": "Cirrose e suas Complicações, Hipertensão Porta, Ascite, Encefalopatia",
  "Climatério, distopia e incontinência": "Climatério, Distopia e Incontinência Urinária",
  "Desnutrição e baixa estatura": "Distúrbios do Crescimento: Desnutrição e Baixa Estatura",
  "HAS e crise hipertensiva": "Hipertensão Arterial Sistêmica; Crise Hipertensiva",
  "Doença arterial coronariana: IAM e angina": "Doença Arterial Coronariana: IAM e Angina",
  "SUS I: histórico e legislação": "SUS I Evolução Histórica e Legislação",
  "SUS II: atenção básica e financiamento": "SUS II Atenção Básica e Financiamento",
  "Distúrbios hipertensivos da gestação, DM e gemelaridade": "Distúrbios Hipertensivos da Gestação, Diabetes e Gemelaridade",
  "Sofrimento fetal, fórcipe e puerpério": "Sofrimento Fetal, Avaliação da Vitalidade Fetal, Fórcipe e Puerpério",
  "AIDS": "AIDS HIV",
};
// matéria do baralho (nível acima do tópico) → grande área do cronograma; evita misturar áreas
const MATERIA_AREA = { ginecologia: "GO", obstetricia: "GO", pediatria: "PEDIATRIA", preventiva: "PREVENTIVA",
  cirurgia: "CIRURGIA", urologia: "CIRURGIA", ortopedia: "CIRURGIA", oftalmologia: "CIRURGIA",
  nefrologia: "CLÍNICA", reumatologia: "CLÍNICA", hematologia: "CLÍNICA", gastroenterologia: "CLÍNICA",
  cardiologia: "CLÍNICA", hepatologia: "CLÍNICA", endocrinologia: "CLÍNICA", pneumologia: "CLÍNICA",
  infectologia: "CLÍNICA", neurologia: "CLÍNICA", psiquiatria: "CLÍNICA", dermatologia: "CLÍNICA" };
const areaDoBaralho = (d) => {
  const partes = d.split("::").slice(0, -1).reverse();
  for (const p of partes) {
    const t = p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().split(/\s+/)[0];
    if (MATERIA_AREA[t]) return MATERIA_AREA[t];
  }
  return null;
};
const GENERICAS = new Set(("de da do das dos e a o as os na no nas nos em com para por sua seu suas seus " +
  "doenca doencas sindrome sindromes disturbio disturbios parte introducao complicacoes causas tratamento " +
  "geral aula resumo normal normais agudo aguda cronico cronica suas").split(" "));
const SINONIMOS = { sop: "ovario policistico", tiroide: "tireoide", has: "hipertensao arterial sistemica",
  op: "operatorio", imunizacao: "vacinacao", sus: "sistema unico saude", iam: "infarto", gestacional: "gravidez",
  tep: "tromboembolismo pulmonar", dpoc: "dpoc", ist: "infeccoes sexualmente transmissiveis", pcr: "parada cardiorrespiratoria", base: "basico", disabsortivas: "diarreia cronica" };
const ROMANOS = new Set(["i", "ii", "iii", "iv", "v"]);
const tokens = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim().split(" ")
  .flatMap((t) => (SINONIMOS[t] ? SINONIMOS[t].split(" ") : [t]))
  .filter((t) => t && !GENERICAS.has(t));
// mesma palavra, plural ou flexão próxima (ex.: mama/mamas, anticoncepção/anticoncepcionais)
const mesmo = (a, b) => {
  if (a === b) return true;
  if (a.length >= 7 && b.length >= 7) return a.slice(0, 7) === b.slice(0, 7);
  const [c, l] = a.length <= b.length ? [a, b] : [b, a];
  return c.length >= 4 && l.startsWith(c) && l.length - c.length <= 2;
};
// Pontuação = fração do nome do baralho coberta pela aula, com peso maior para palavras raras
// (palavras que aparecem em muitas aulas, como "clínica" ou "câncer", pesam pouco).
// Baralhos dos lotes do Claude → aulas do curso (mapa da conversa de flashcards, 16/12/2026). O baralho de lote é
// reconhecido pelo GUID das notas (mc-<baralho>-NNN) e a aula pelo começo do tema (vale para qualquer curso com os
// mesmos nomes de aula; o que não casar fica com a associação automática). Baralho que cobre duas aulas liga às duas.
const AULAS_DOS_LOTES = {
  "ciclo-menstrual": ["Ciclo menstrual e anticoncepção"],
  "anticoncepcionais": ["Ciclo menstrual e anticoncepção"],
  "glomerulopatias": ["Glomerulopatias I", "Glomerulopatias II"],
  "amenorreia-sop": ["Amenorreia e ovário policístico"],
  "trauma-abcde": ["Trauma I", "Trauma II"],
  "trauma-torax-abdome": ["Trauma I", "Trauma II"],
  "disturbios-hidroeletroliticos": ["Distúrbio hidroeletrolítico"],
  "diagnostico-gestacional": ["Diagnóstico de gravidez e pré-natal"],
  "prenatal": ["Diagnóstico de gravidez e pré-natal"],
  "insuficiencia-renal": ["Insuficiência renal"],
  "disturbios-acido-base": ["Distúrbio ácido-básico"],
  "medidas-saude-coletiva": ["Medidas de saúde coletiva"],
  "neonatologia": ["Neonatologia I", "Neonatologia II"],
  "estudos-epidemiologicos": ["Estudos epidemiológicos"],
  "obstrucoes-urinarias": ["Urologia"],
  "artrites-1": ["Introdução à reumatologia e artrites"],
  "artrites-2": ["Gota; febre reumática"],
  "epidemiologia-clinica": ["Epidemiologia clínica"],
  "cicatrizacao-queimaduras": ["Queimadura e cirurgia plástica"],
  "estatica-assistencia-parto": ["Assistência ao parto e parto prematuro"],
  "prematuridade-bolsa-rota": ["Assistência ao parto e parto prematuro"],
  "cesariana": ["Assistência ao parto e parto prematuro"],
  "colagenoses": ["Colagenoses"],
  "niveis-prevencao": ["Vigilância da saúde"],
  "saude-trabalhador": ["Saúde do trabalhador + ética médica"],
  "do-etica": ["Saúde do trabalhador + ética médica"],
  "cirurgia-pediatrica": ["Cirurgia pediátrica"],
  "aleitamento": ["Aleitamento materno"],
  "vasculites": ["Vasculites"],
  "anemias": ["Anemias I"],
  "crescimento-desenvolvimento-puberdade": ["Crescimento, desenvolvimento e puberdade"],
  "leucemia": ["Leucemias agudas e crônicas"],
  "anemias-hemoliticas": ["Anemias II"],
  "preop-complicacoes": ["Pré-operatório, risco cirúrgico e complicações"],
  "linfomas-mieloma": ["Linfomas e mieloma múltiplo"],
  "hemostasia": ["Distúrbios da hemostasia"],
  "hernias": ["Hérnias da parede abdominal"],
  "doencas-esofago": ["Doenças do esôfago"],
  "sua": ["Sangramento uterino anormal, endometriose e infertilidade"],
  "infertilidade": ["Sangramento uterino anormal, endometriose e infertilidade"],
  "sindromes-disabsortivas": ["Doenças clínicas do intestino"],
  "dii": ["Doenças clínicas do intestino"],
  "doencas-estomago": ["Doenças do estômago"],
  "apendicite-diverticular": ["Doenças cirúrgicas do intestino I"],
  "obstrucao-intestinal": ["Doenças cirúrgicas do intestino I"],
  "sangramentos-1a-metade": ["Sangramentos na gravidez I"],
  "sangramentos-2a-metade": ["Sangramentos na gravidez II e DHP"],
  "doenca-hemolitica-rh": ["Sangramentos na gravidez II e DHP"],
  "polipos-cancer-colorretal": ["Doenças cirúrgicas do intestino II"],
  "doenca-vascular-intestinal": ["Doenças cirúrgicas do intestino II"],
  "proctologia": ["Doenças cirúrgicas do intestino II"],
  "via-biliar": ["Doença das vias biliares"],
  "pancreas": ["Pancreatite e câncer de pâncreas"],
  "hepatites-virais": ["Hepatologia; hepatites virais"],
  "cirrose": ["Cirrose e suas causas"],
  "complicacoes-cirrose": ["Cirrose: complicações e hipertensão porta"],
  "climaterio": ["Climatério, distopia e incontinência"],
  "uroginecologia": ["Climatério, distopia e incontinência"],
  "taquiarritmias": ["Arritmias I"],
  "disturbios-crescimento": ["Desnutrição e baixa estatura"],
  "bradiarritmias": ["Arritmias II"],
  "pcr": ["Arritmias II"],
  "vacinacao": ["Imunização"],
  "cancer-mama": ["Doença das mamas e ovários"],
  "cancer-ovario": ["Doença das mamas e ovários"],
  "insuficiencia-cardiaca": ["Insuficiência cardíaca"],
  "valvopatias": ["Valvopatias"],
  "has": ["HAS e crise hipertensiva"],
  "diarreia-aguda": ["Diarreia aguda e desidratação"],
  "diarreia-cronica": ["Diarreia aguda e desidratação"],
  "sindromes-coronarianas-1": ["Doença arterial coronariana"],
  "sindromes-coronarianas-2": ["Doença arterial coronariana"],
  "complicacoes-pos-iam": ["Doença arterial coronariana"],
  "sus": ["SUS I"],
  "neoplasias-colo-endometrio": ["Lesões precursoras, câncer de colo e endométrio"],
  "tiroide": ["Tireoide"],
  "atencao-basica": ["SUS II"],
  "infeccoes-respiratorias-agudas": ["Infecções respiratórias agudas I", "Infecções respiratórias agudas II"],
  "suprarrenal": ["Doenças da suprarrenal"],
  "diabetes-mellitus": ["Diabetes mellitus"],
  "doencas-clinicas-gestacao": ["Distúrbios hipertensivos da gestação, DM e gemelaridade"],
  "asma": ["Asma e DPOC"],
  "dpoc": ["Asma e DPOC"],
  "cancer-pulmao": ["Câncer de pulmão, TEP"],
  "tep": ["Câncer de pulmão, TEP"],
  "nefrologia-pediatrica": ["Nefrologia pediátrica"],
  "pneumonia-comunitaria": ["Pneumonia e complicações"],
  "pneumonia-hospitalar": ["Pneumonia e complicações"],
  "derrame-pleural": ["Pneumonia e complicações"],
  "tuberculose": ["Tuberculose"],
  "tuberculose-tratamento": ["Tuberculose"],
  "hiv-aids": ["AIDS"],
  "parasitoses": ["Parasitoses intestinais"],
  "endocardite": ["Endocardite infecciosa / meningite"],
  "meningite": ["Endocardite infecciosa / meningite"],
  "sofrimento-fetal-forcipe-puerperio": ["Sofrimento fetal, fórcipe e puerpério"],
  "ist-violencia-sexual": ["Infecções sexualmente transmissíveis"],
  "sindromes-febris": ["Síndromes febris"],
  "cefaleia-epilepsia": ["Neurologia I"],
  "ave": ["Neurologia II"],
  "doencas-exantematicas": ["Doenças exantemáticas"],
  "fraqueza-parkinson-demencia": ["Neurologia III"],
  "psiquiatria": ["Psiquiatria I", "Psiquiatria II"],
  "cirurgia-bariatrica": ["Especialidade cirúrgica I"],
  "cirurgia-vascular": ["Especialidade cirúrgica I"],
  "dermato-piodermites": ["Dermatologia I"],
  "dermato-infectoparasitarias": ["Dermatologia I"],
  "dermato-eczema": ["Dermatologia II"],
  "dermato-farmacodermias": ["Dermatologia II"],
  "dermato-psoriase-bulhoses-cancer": ["Dermatologia II"],
  "ortopedia": ["Ortopedia I", "Ortopedia II"],
  "ortopedia-pediatrica": ["Ortopedia I", "Ortopedia II"]
};
// tema da aula começa pelo nome dado (sem confundir "Neurologia I" com "Neurologia II")
const casaTema = (tema, nome) => { const t = normal(tema), n = normal(nome); return t === n || (t.startsWith(n) && !/[a-z0-9]/.test(t[n.length])); };
function associarBaralhos(blocos, baralhos, slugs = new Map()) {
  const out = {}, resto = [];
  baralhos.forEach((d) => {
    const nomes = [...(slugs.get(d) || [])].flatMap((s) => AULAS_DOS_LOTES[s] || []);
    const alvo = nomes.length ? blocos.filter((b) => nomes.some((n) => casaTema(b.tema, n))) : [];
    if (alvo.length) alvo.forEach((b) => { (out[b.id] ||= []); if (!out[b.id].includes(d)) out[b.id].push(d); });
    else resto.push(d);
  });
  const auto = associarAutomatico(blocos, resto);
  Object.entries(auto).forEach(([id, l]) => { out[id] = [...new Set([...(out[id] || []), ...l])]; });
  return out;
}
// Associação completada com os baralhos do app: cada aula mantém o que já tinha (baralho que não existe aqui só não
// conta cartões, e volta a valer se a leitura do Anki for religada), menos os baralhos de lote, que são refeitos pelo
// mapa acima (a 2.6 os ligava só pela associação automática, que errava em alguns), e ganha os encontrados agora
function remapearBaralhos(mapa, blocos, baralhos, slugs = new Map()) {
  const novo = associarBaralhos(blocos, baralhos, slugs), out = {};
  blocos.forEach((b) => {
    const l = [...new Set([...(mapa[b.id] || []).filter((d) => !slugs.has(d)), ...(novo[b.id] || [])])];
    if (l.length) out[b.id] = l;
  });
  return out;
}
function associarAutomatico(blocos, baralhos) {
  const textos = blocos.map((b) => {
    const t = [...new Set([...tokens(b.tema), ...tokens(TITULO_ORIGINAL[b.tema] || "")])];
    return { b, romanos: t.filter((x) => ROMANOS.has(x)), pal: t.filter((x) => !ROMANOS.has(x)) };
  });
  const N = textos.length;
  // aulas que contêm cada palavra (calculado uma vez por palavra: os baralhos repetem muito as mesmas)
  const cobertura = new Map();
  const aulasCom = (u) => { if (!cobertura.has(u)) cobertura.set(u, new Set(textos.flatMap((x, i) => (x.pal.some((t) => mesmo(t, u)) ? [i] : []))));
    return cobertura.get(u); };
  // palavras raras pesam mais; palavras que não aparecem em nenhuma aula não ajudam a escolher e pesam o mínimo
  const peso = (u) => { const df = aulasCom(u).size; return df === 0 ? 0.2 : Math.log(1 + N / df); };
  const mapa = {};
  baralhos.forEach((d) => {
    const B = tokens(d.split("::").pop());
    const rB = B.filter((t) => ROMANOS.has(t)), pal = [...new Set(B.filter((t) => !ROMANOS.has(t)))];
    if (!pal.length) return;
    const pesos = pal.map(peso), totalPeso = pesos.reduce((a, x) => a + x, 0);
    const area = areaDoBaralho(d);
    const notas = textos.map((x, i) => {
      if (area && x.b.area !== area) return [x.b, 0];
      if (rB.length && x.romanos.length && rB.join() !== x.romanos.join()) return [x.b, 0];
      const cob = pal.reduce((a, u, k) => a + (aulasCom(u).has(i) ? pesos[k] : 0), 0) / totalPeso;
      return [x.b, cob];
    });
    const max = Math.max(0, ...notas.map((x) => x[1]));
    if (max < 0.5) return;
    notas.filter((x) => x[1] >= max - 0.001).forEach(([b]) => { (mapa[b.id] ||= []); if (!mapa[b.id].includes(d)) mapa[b.id].push(d); });
  });
  return mapa;
}
const ehAndroid = () => /Android/i.test(navigator.userAgent || "");
const ABRIR_ANKIDROID = "intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.ichi2.anki;end";
const horaCurta = (ms) => new Date(ms).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
