/* ============================================================
   IMPORTADOR DE CRONOGRAMA — CSV (exportação do Notion) ou JSON
   Colunas reconhecidas pelo nome: semana, área, aula (principal), aulas bônus, trilha.
   Estrelas das bônus e trilha das aulas vêm do MEDCURSO 2026 quando o título é o mesmo
   (ou quase); o que não tiver correspondência entra sem estrelas e com trilha "ND".
   ============================================================ */
const normal = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
// CSV com aspas, quebras de linha dentro de aspas e separador , ; ou tab (detectado na 1ª linha)
function lerTabela(texto, sepForcado = null) {
  const t = String(texto || "").replace(/^\uFEFF/, "");
  const primeira = t.split(/\r?\n/)[0] || "";
  const sep = sepForcado || [",", ";", "\t"].map((c) => [c, primeira.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  const linhas = []; let campo = "", linha = [], aspas = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (aspas) {
      if (ch === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else aspas = false; }
      else campo += ch;
    } else if (ch === '"' && campo === "") aspas = true;
    else if (ch === sep) { linha.push(campo); campo = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      linha.push(campo); campo = ""; if (linha.some((c) => c.trim())) linhas.push(linha); linha = [];
    } else campo += ch;
  }
  linha.push(campo); if (linha.some((c) => c.trim())) linhas.push(linha);
  return linhas;
}
const areaDeTexto = (s) => {
  const t = normal(s);
  if (!t) return null;
  if (/gineco|obstet|\bgo\b|^go$/.test(t)) return "GO";
  if (/pediat/.test(t)) return "PEDIATRIA";
  if (/cirurg/.test(t)) return "CIRURGIA";
  if (/prevent|coletiva|epidemio/.test(t)) return "PREVENTIVA";
  if (/clinic/.test(t)) return "CLÍNICA";
  return null;
};
// semelhança entre títulos: fração das palavras de cada um encontradas no outro (as duas precisam ser altas)
function semelhanca(a, b) {
  const A = [...new Set(tokens(a))], B = [...new Set(tokens(b))];
  if (!A.length || !B.length) return normal(a) === normal(b) ? 1 : 0;
  const ra = A.filter((x) => B.some((y) => mesmo(x, y))).length / A.length;
  const rb = B.filter((y) => A.some((x) => mesmo(x, y))).length / B.length;
  // um título inteiro dentro do outro ("Abordagem laparoscópica" × "Hérnias: abordagem laparoscópica") também vale,
  // desde que o menor tenha ao menos duas palavras (uma palavra só, como "Miscelânea", é vaga demais)
  const contido = (ra === 1 || rb === 1) && Math.min(A.length, B.length) >= 2 ? 0.8 : 0;
  return Math.max(Math.min(ra, rb), contido);
}
function melhorCorrespondencia(nome, lista, pegar) {
  let melhor = null, nota = 0;
  lista.forEach((x) => { const s = semelhanca(nome, pegar(x)); if (s > nota) { nota = s; melhor = x; } });
  return nota >= 0.75 ? melhor : null;
}
const BONUS_2026 = Object.values(BONUS_PADRAO).flat();
// tira links do Notion, emojis e estrelas de destaque (ex.: "🌟 Triagem Neonatal 🌟")
const limparTitulo = (s) => String(s || "").replace(/\s*\(https?:[^)]*\)/g, "")
  .replace(/[\p{Extended_Pictographic}\u2605\u2606\uFE0F]/gu, "").replace(/\s+/g, " ").trim();
const VAZIOS = new Set(["-", "–", "—", "nenhuma", "nenhum", "n/a", "na", "nao ha", "sem bonus"]);
// bônus numa célula: uma por linha (ou separadas por ";"); vírgulas só separam se os pedaços forem bônus conhecidas
function separarBonus(cel) {
  const partes = String(cel || "").split(/\r?\n|;|\s\|\s/).map(limparTitulo).filter((p) => p && !VAZIOS.has(normal(p)));
  return partes.flatMap((p) => {
    if (!p.includes(",")) return [p];
    const pedacos = p.split(/\s*,\s*/).filter(Boolean);
    const conhecidos = pedacos.filter((x) => melhorCorrespondencia(x, BONUS_2026, (b) => b[0])).length;
    return conhecidos >= Math.ceil(pedacos.length / 2) ? pedacos : [p];
  });
}
// texto do arquivo -> { curso, resumo } ou { erro }; um arquivo de formato inesperado vira mensagem, não exceção
function montarCurso(texto, opc) {
  try { return montarCursoBruto(texto, opc); }
  catch (e) { return { erro: "Formato não reconhecido: " + (e && e.message ? e.message : e) }; }
}
function montarCursoBruto(texto, { nome, inicio }) {
  let aulas = [], bonusLista = [];
  const bruto = String(texto || "").trim();
  if (!bruto) return { erro: "Arquivo vazio." };
  if (bruto[0] === "{" || bruto[0] === "[") {
    let j; try { j = JSON.parse(bruto); } catch { return { erro: "JSON inválido." }; }
    if (Array.isArray(j)) j = { aulas: j };
    if (Array.isArray(j.crono)) aulas = j.crono.map(([semana, area, tema, tier]) => ({ semana, area, tema, tier }));
    else aulas = (j.aulas || []).map((a) => ({ semana: a.semana, area: a.area, tema: a.tema || a.aula || a.titulo, tier: a.trilha || a.tier }));
    if (j.bonus && !Array.isArray(j.bonus)) Object.entries(j.bonus).forEach(([s, l]) => l.forEach(([n, u, f, e]) => bonusLista.push({ semana: s, nome: n, usp: u, uni: f, extra: e })));
    else (j.bonus || []).forEach((b) => bonusLista.push({ semana: b.semana, nome: b.nome, usp: b.usp, uni: b.unifesp ?? b.uni, extra: b.extra }));
    if (!nome && j.nome) nome = j.nome;
    if (!inicio && j.inicio) inicio = j.inicio;
  } else {
    const linhas = lerTabela(bruto);
    if (linhas.length < 2) return { erro: "A tabela precisa de um cabeçalho e ao menos uma linha." };
    const cab = linhas[0].map(normal);
    const col = (...padroes) => cab.findIndex((c) => padroes.some((p) => p.test(c)));
    const cSem = col(/^semana$/, /semana/), cArea = col(/^area$/, /grande area/, /area/, /especialidade/);
    const cBon = col(/bonus/);
    const cAula = col(/aula principal/, /^aula$/, /^aulas?$/, /^tema$/, /titulo/, /^nome$/, /^name$/, /aula(?!.*bonus)/);
    const cTier = col(/trilha/, /^tier$/, /prioridade/, /questoes/);
    if (cSem < 0 || cAula < 0) return { erro: "Não encontrei as colunas de semana e de aula no cabeçalho." };
    linhas.slice(1).forEach((l) => {
      const n = (String(l[cSem] || "").match(/\d+/) || [])[0];
      if (!n) return;
      const semana = String(Number(n)).padStart(2, "0");
      const area = cArea >= 0 ? l[cArea] : "";
      // uma aula por linha da tabela; linhas seguintes da célula são anotações (ex.: "Dever de casa: ...")
      const tema = String(l[cAula] || "").split(/\r?\n/).map(limparTitulo).find((x) => x && !VAZIOS.has(normal(x)));
      if (tema) aulas.push({ semana, area, tema, tier: cTier >= 0 ? l[cTier] : "" });
      if (cBon >= 0) separarBonus(l[cBon]).forEach((b) => bonusLista.push({ semana, nome: b }));
    });
  }
  aulas = aulas.filter((a) => a.tema && String(a.semana || "").match(/\d/))
    .map((a) => ({ ...a, semana: String(Number(String(a.semana).match(/\d+/)[0])).padStart(2, "0") }));
  if (!aulas.length) return { erro: "Nenhuma aula reconhecida." };
  const vistos = new Set();
  aulas = aulas.filter((a) => { const k = a.semana + "|" + normal(a.tema); if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => Number(a.semana) - Number(b.semana));
  let semArea = 0, trilhaHerdada = 0, comEstrelas = 0;
  const crono = aulas.map((a) => {
    const igual = melhorCorrespondencia(a.tema, CRONO_PADRAO, (c) => TITULO_ORIGINAL[c[2]] ? c[2] + " " + TITULO_ORIGINAL[c[2]] : c[2]);
    let area = areaDeTexto(a.area) || (igual ? igual[1] : null);
    if (!area) { area = "CLÍNICA"; semArea++; }
    // trilha: letra (A, B, C) ou a sequência de questões do MEDPlanner ("25-20-15-10-5" = A)
    let tier = String(a.tier || "").trim().toUpperCase();
    const seq = tier.replace(/\s/g, ""); const porSeq = Object.keys(TRILHAS).find((k) => k !== "ND" && TRILHAS[k].join("-") === seq);
    if (porSeq) tier = porSeq;
    if (!TRILHAS[tier]) { tier = igual ? igual[3] : "ND"; if (igual) trilhaHerdada++; }
    return [a.semana, area, a.tema, tier];
  });
  const bonus = {};
  const vistasB = new Set();
  bonusLista.forEach((b) => {
    const s = String(Number(String(b.semana).match(/\d+/)[0])).padStart(2, "0"), nomeB = limparTitulo(b.nome);
    if (!nomeB || vistasB.has(s + "|" + normal(nomeB))) return; vistasB.add(s + "|" + normal(nomeB));
    let usp = Number(b.usp), uni = Number(b.uni), extra = b.extra ? 1 : 0;
    if (!(usp >= 0 && usp <= 3 && uni >= 0 && uni <= 3) || b.usp === undefined) {
      const ref = melhorCorrespondencia(nomeB, BONUS_2026, (x) => x[0]);
      usp = ref ? ref[1] : 0; uni = ref ? ref[2] : 0; extra = ref && ref[3] ? 1 : 0;
    }
    if (usp > 0 || uni > 0) comEstrelas++;
    (bonus[s] ||= []).push(extra ? [nomeB, usp, uni, 1] : [nomeB, usp, uni]);
  });
  const nomeFinal = String(nome || "").trim() || "Curso importado";
  const curso = { id: "c" + Date.now().toString(36), nome: nomeFinal, inicio: inicio || hojeISO(), crono, bonus };
  const nBonus = Object.values(bonus).reduce((a, l) => a + l.length, 0);
  return { curso, resumo: { semanas: ordemDe(crono).length, aulas: crono.length, bonus: nBonus, comEstrelas, semArea, trilhaHerdada } };
}
