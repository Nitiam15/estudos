/* ============================================================
   INTERNATO — capacidade em minutos por dia
   Cada bloco do internato tem um perfil (minutos num dia comum, em dia de plantão, no
   pós-plantão e na folga). A escala do mês marca os dias: pd = plantão diurno, pn = plantão
   noturno ou de 24 h (o dia seguinte vira pós-plantão), fo = folga, se = sem estudo.
   Enquanto a escala de um mês não sai, o app desconta os plantões esperados do perfil e
   planeja com folga de segurança. A meta da semana continua em pontos: minutos ÷ minPorPonto.
   ============================================================ */
const PERFIS_PADRAO = {
  ambulatorio: { nome: "Ambulatório", util: 180, folga: 240, plantao: 30, pos: 90, plantoesSemana: 0 },
  enfermaria: { nome: "Enfermaria", util: 120, folga: 240, plantao: 30, pos: 60, plantoesSemana: 1 },
  uti: { nome: "UTI ou pronto-socorro", util: 60, folga: 240, plantao: 20, pos: 45, plantoesSemana: 1 },
  leve: { nome: "Férias ou estágio leve", util: 300, folga: 300, plantao: 30, pos: 90, plantoesSemana: 0 },
};
const MARGEM_SEM_ESCALA = 0.8;
const MARCAS = { pd: "Plantão diurno", pn: "Plantão noturno ou 24 h", fo: "Folga", se: "Sem estudo" };
const SEQUENCIA_MARCAS = ["", "pd", "pn", "fo", "se"];
const TIPO_DIA = { util: "Dia comum", fds: "Fim de semana", pd: "Plantão diurno", pn: "Plantão noturno ou 24 h",
  pos: "Pós-plantão", fo: "Folga", se: "Sem estudo", fixo: "Capacidade fixa" };
const perfisDe = (cfg) => {
  const proprios = (cfg.internato && cfg.internato.perfis) || {}, out = {};
  [...new Set([...Object.keys(PERFIS_PADRAO), ...Object.keys(proprios)])]
    .forEach((k) => { out[k] = { ...(PERFIS_PADRAO[k] || PERFIS_PADRAO.enfermaria), ...(proprios[k] || {}) }; });
  return out;
};
// Calendário do 6º ano da EPM/Unifesp 2027 (matriz dos dois blocos, 1º e 2º semestres). Cada rodízio lista o grupo
// de cada ciclo; os rodízios de meio ciclo trazem [1ª metade, 2ª metade] com o subgrupo. O perfil de carga é uma
// estimativa inicial (pronto-socorro e UTI pesados; enfermarias médios), para ajustar em Dados › Internato.
const UNIFESP_2027 = {
  inicio: "2027-01-04",
  // [início, início da 2ª metade, fim]
  ciclos: [["2027-01-04", "2027-01-18", "2027-01-31"], ["2027-02-01", "2027-02-19", "2027-03-07"], ["2027-03-08", "2027-03-22", "2027-04-04"],
    ["2027-04-05", "2027-04-19", "2027-05-02"], ["2027-05-03", "2027-05-17", "2027-05-30"],
    ["2027-06-07", "2027-06-21", "2027-07-04"], ["2027-07-05", "2027-07-19", "2027-08-01"], ["2027-08-02", "2027-08-16", "2027-08-29"],
    ["2027-08-30", "2027-09-20", "2027-10-03"], ["2027-10-04", "2027-10-18", "2027-10-31"]],
  ferias: ["2027-05-31", "2027-06-06"],
  rodizios: [
    ["Anestesiologia, Dor e Medicina Intensiva", "uti", "AEDCB" + "FJIHG"],
    ["Emergências Cirúrgicas e Atendimento Pré-Hospitalar", "uti", "BAEDC" + "GFJIH"],
    ["Atenção Integral ao Idoso (Geriatria e Cuidados Paliativos)", "enfermaria", "CBAED" + "HGFJI"],
    ["Emergências Clínicas", "uti", "DCBAE" + "IHGFJ"],
    ["Emergências Cardiovasculares", "uti", "E1E2 D1D2 C1C2 B1B2 A1A2 J1J2 I1I2 H1H2 G1G2 F1F2"],
    ["Pronto-Socorro de Neurologia", "uti", "E2E1 D2D1 C2C1 B2B1 A2A1 J2J1 I2I1 H2H1 G2G1 F2F1"],
    ["Emergências Ortopédicas e Traumatológicas", "uti", "F1F2 J1J2 I1I2 H1H2 G1G2 A1A2 E1E2 D1D2 C1C2 B1B2"],
    ["Neurocirurgia", "enfermaria", "F2F1 J2J1 I2I1 H2H1 G2G1 A2A1 E2E1 D2D1 C2C1 B2B1"],
    ["Emergências Pediátricas", "uti", "GFJIH" + "BAEDC"],
    ["Enfermaria de Pediatria", "enfermaria", "HGFJI" + "CBAED"],
    ["Pediatria Neonatal", "enfermaria", "IHGFJ" + "DCBAE"],
    ["Obstetrícia", "enfermaria", "JIHGF" + "EDCBA"],
  ],
};
// blocos do internato de um grupo (A a J) e subgrupo (1 ou 2), em ordem, com as férias de junho
function blocosUnifesp2027(grupo, sub) {
  const g = String(grupo).toUpperCase(), sg = g + sub, dias = (a, b) => diffDays(a, b) + 1, out = [];
  const add = (nome, perfil, ini, fim) => out.push({ id: "u" + out.length, nome, perfil, semanas: dias(ini, fim) / 7, ini });
  UNIFESP_2027.ciclos.forEach(([ini, meio, fim], c) => {
    if (c === 5) add("Férias", "leve", UNIFESP_2027.ferias[0], UNIFESP_2027.ferias[1]);
    UNIFESP_2027.rodizios.forEach(([nome, perfil, seq]) => {
      if (seq.includes(" ")) {
        const [m1, m2] = [seq.split(" ")[c].slice(0, 2), seq.split(" ")[c].slice(2)];
        if (m1 === sg) add(nome, perfil, ini, addDays(meio, -1));
        if (m2 === sg) add(nome, perfil, meio, fim);
      } else if (seq[c] === g) add(nome, perfil, ini, fim);
    });
  });
  return out.sort((a, b) => (a.ini < b.ini ? -1 : 1)).map(({ ini, ...b }) => b);
}
// blocos com as datas calculadas: cada um começa no dia seguinte ao fim do anterior
function blocosInternato(cfg) {
  const it = cfg.internato;
  if (!it || !it.inicio || !Array.isArray(it.blocos)) return [];
  let d = it.inicio;
  return it.blocos.map((b) => {
    const dias = Math.max(1, Math.round((Number(b.semanas) || 1) * 7));
    const ini = d, fim = addDays(d, dias - 1); d = addDays(fim, 1);
    // tempo de estudo do roteiro do rodízio (campo estudo do arquivo de roteiros), se houver
    const r = roteiroDe({ nome: b.nome }, ROTEIROS_VIGENTES || ROTEIROS_EMBUTIDOS);
    return { ...b, ini, fim, ...(r && r.estudo ? { estudo: r.estudo } : {}) };
  });
}
/* Roteiro de cada rodízio (horários, aulas, entregas, frequência, avaliação, avisos), a partir dos documentos da
   disciplina. Não muda os minutos de estudo: é a agenda e as regras do bloco no cartão "Rodízio" da aba Semana.
   Desde a 2.9.1 os roteiros vêm do arquivo roteiros/roteiros.json do repositório, lido ao abrir o app (e ao voltar a
   ele), sem versão nova; a última cópia válida fica no aparelho para usar sem rede, e ROTEIROS (abaixo) é a reserva
   embutida. O bloco é reconhecido pelo nome (casa, sem acentos), então vale para qualquer grupo. Campos, todos
   opcionais menos id e casa:
     semana: { 1..5, 0, 6: { fixos: [[hora, o quê, onde?]], aula? } }   (dia da semana; 1 = segunda)
     semHorario, depois, fds: textos   ·   avisos, confirmar: [textos]   ·   frequencia: texto
     avaliacao: { itens: [[nome, peso]], texto }   ·   aulas: { titulo?, itens: [nome ou [id, nome]] }
     entregas: um ou vários { id?, titulo, dia (dias corridos desde o início do bloco), ajuda?, itens: [[id, nome]] }
     secoes: [{ titulo, itens: [textos] }]   (qualquer outra informação, sem mudar o app)
   O que foi marcado fica em cfg["entrega|<data do início>|<id>"] (entregas e aulas), uma chave por item, para dois
   aparelhos não se sobrescreverem; ids estáveis mantêm as marcas quando o arquivo é corrigido.
   O repositório é público: sem e-mails nem nomes de professores aqui nem no arquivo. */
const ROTEIROS = [{
  id: "neurocirurgia",
  casa: "neurocirurgia",
  semana: {
    1: { fixos: [["07h50", "Reunião científica", "Anf. 6º andar"], ["", "Evolução na enfermaria, depois da reunião"]], aula: "TCE grave" },
    2: { fixos: [["07h30", "Evolução na enfermaria, após a visita"], ["08h30", "Reunião do Tumor", "Anf. 6º andar"]], aula: "HSA espontânea" },
    3: { fixos: [["08h00", "Evolução na enfermaria"], ["08h30", "Reunião da Vascular", "Anf. 6º andar"],
      ["10h30", "Centro de Habilidades: exame neurológico e politrauma", "3º andar, Ed. Octávio de Carvalho"]], aula: "Pressão intracraniana" },
    4: { fixos: [["07h30", "Evolução na enfermaria, após a visita"], ["08h30", "Discussão de casos"]], aula: "TCE leve" },
    5: { fixos: [["08h00", "Discussão de casos", "Anf. 6º andar"]], aula: "Gliomas de baixo grau" },
  },
  depois: "Depois: metade do grupo na cirurgia, metade no PS.",
  fds: "Evolução diária na enfermaria. A folha de frequência inclui o fim de semana; horário não informado.",
  avisos: ["Assinar a folha de frequência todos os dias (entrada e saída)."],
  entregas: { titulo: "Questões da Neurocirurgia", dia: 4, ajuda: "Último dia da primeira semana; entendido como sexta-feira, confirme com a disciplina.",
    itens: [["tce-grave", "TCE grave"], ["hsa", "HSA espontânea"], ["pic", "Pressão intracraniana"], ["tce-leve", "TCE leve"],
      ["glioma", "Gliomas de baixo grau"], ["envio", "Respostas enviadas por e-mail"]] },
}];
const semAcento = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const idDe = (s) => semAcento(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
// confere o arquivo de roteiros e devolve a lista (normalizada) ou lança um erro com o motivo; campos desconhecidos são
// ignorados (um arquivo de versão futura continua valendo no que o app conhece)
function validarRoteiros(d) {
  const erro = (m) => { throw new Error(m); };
  const txt = (x, onde, max = 600) => { if (typeof x !== "string" || !x.trim() || x.length > max) erro(`${onde}: texto vazio ou longo demais`); return x.trim(); };
  const txtOpc = (x, onde, max) => (x === undefined || x === null || x === "" ? undefined : txt(x, onde, max));
  const lista = (x, onde, max = 60) => { if (!Array.isArray(x) || x.length > max) erro(`${onde}: lista esperada (até ${max})`); return x; };
  if (!d || typeof d !== "object" || d.formato !== "roteiros-estudos") erro("formato desconhecido");
  if (d.versao !== 1) erro("versão do formato não suportada");
  const ids = new Set();
  const roteiros = lista(d.roteiros, "roteiros").map((r, k) => {
    const onde = `roteiro ${k + 1}`;
    if (!r || typeof r !== "object") erro(`${onde}: inválido`);
    const id = txt(r.id, `${onde}: id`, 60);
    if (!/^[a-z0-9-]+$/.test(id) || ids.has(id)) erro(`${onde}: id inválido ou repetido (${id})`);
    ids.add(id);
    const o = { id, casa: semAcento(txt(r.casa, `${id}: casa`, 80)) };
    ["titulo", "semHorario", "depois", "fds", "frequencia"].forEach((c) => { const v = txtOpc(r[c], `${id}: ${c}`, 1200); if (v) o[c] = v; });
    ["avisos", "confirmar"].forEach((c) => { if (r[c] !== undefined) o[c] = lista(r[c], `${id}: ${c}`).map((x, i) => txt(x, `${id}: ${c} ${i + 1}`)); });
    if (r.semana !== undefined) {
      if (!r.semana || typeof r.semana !== "object" || Array.isArray(r.semana)) erro(`${id}: semana inválida`);
      o.semana = {};
      Object.entries(r.semana).forEach(([dia, v]) => {
        if (!/^[0-6]$/.test(dia) || !v || typeof v !== "object") erro(`${id}: semana, dia ${dia} inválido`);
        o.semana[dia] = { fixos: lista(v.fixos || [], `${id}: semana ${dia}`, 20).map((f, i) => {
          const l = lista(f, `${id}: semana ${dia}, linha ${i + 1}`, 3);
          return [txtOpc(l[0], "hora", 20) || "", txt(l[1], `${id}: semana ${dia}, linha ${i + 1}`), txtOpc(l[2], "onde", 200)]; }) };
        const aula = txtOpc(v.aula, `${id}: semana ${dia}, aula`); if (aula) o.semana[dia].aula = aula;
      });
    }
    if (r.avaliacao !== undefined) {
      const v = r.avaliacao || {};
      o.avaliacao = { itens: lista(v.itens || [], `${id}: avaliação`, 20).map((x, i) => { const l = lista(x, `${id}: avaliação ${i + 1}`, 2); return [txt(l[0], "nome", 200), txtOpc(l[1], "peso", 40) || ""]; }),
        texto: txtOpc(v.texto, `${id}: avaliação, texto`, 1200) };
    }
    const itemIds = new Set();
    const item = (x, i, onde) => {
      const [iid, nome] = Array.isArray(x) ? [txt(x[0], `${onde} ${i + 1}: id`, 60), txt(x[1], `${onde} ${i + 1}`)] : [idDe(x), txt(x, `${onde} ${i + 1}`)];
      if (!/^[a-z0-9-]+$/.test(iid) || itemIds.has(iid)) erro(`${onde}: id de item inválido ou repetido (${iid})`);
      itemIds.add(iid); return [iid, nome];
    };
    if (r.aulas !== undefined) o.aulas = { titulo: txtOpc((r.aulas || {}).titulo, `${id}: aulas, título`, 200), itens: lista((r.aulas || {}).itens, `${id}: aulas`).map((x, i) => item(x, i, `${id}: aula`)) };
    if (r.entregas !== undefined) {
      const ls = Array.isArray(r.entregas) ? lista(r.entregas, `${id}: entregas`, 10) : [r.entregas];
      o.entregas = ls.map((e, k2) => {
        if (!e || typeof e !== "object") erro(`${id}: entrega ${k2 + 1} inválida`);
        const dia = Number(e.dia); if (!Number.isInteger(dia) || dia < 0 || dia > 120) erro(`${id}: entrega ${k2 + 1}, dia inválido`);
        return { titulo: txt(e.titulo, `${id}: entrega ${k2 + 1}, título`, 200), dia, ajuda: txtOpc(e.ajuda, `${id}: entrega ${k2 + 1}, ajuda`, 1200),
          itens: lista(e.itens, `${id}: entrega ${k2 + 1}, itens`).map((x, i) => item(x, i, `${id}: entrega ${k2 + 1}, item`)) };
      });
    }
    if (r.estudo !== undefined) {
      // tempo livre para estudar: { semana: { dia: minutos ou { min, extra, motivo } }, dias: { dia do bloco: idem },
      // plantoesSemana, nota }
      const e = r.estudo; if (!e || typeof e !== "object" || Array.isArray(e)) erro(`${id}: estudo inválido`);
      const reg = (v, onde) => {
        const x = typeof v === "number" ? { min: v } : v;
        if (!x || typeof x !== "object") erro(`${onde}: inválido`);
        const out = {};
        if (x.min !== undefined) { if (!Number.isFinite(x.min) || x.min < 0 || x.min > 900) erro(`${onde}: min entre 0 e 900`); out.min = Math.round(x.min); }
        if (x.extra !== undefined) { if (!Number.isFinite(x.extra) || x.extra < -600 || x.extra > 600) erro(`${onde}: extra entre -600 e 600`); out.extra = Math.round(x.extra); }
        if (out.min === undefined && out.extra === undefined) erro(`${onde}: falta min ou extra`);
        const m = txtOpc(x.motivo, `${onde}: motivo`, 120); if (m) out.motivo = m;
        return out;
      };
      o.estudo = {};
      if (e.semana !== undefined) { o.estudo.semana = {}; Object.entries(e.semana || {}).forEach(([k, v]) => { if (!/^[0-6]$/.test(k)) erro(`${id}: estudo, dia da semana ${k}`); o.estudo.semana[k] = reg(v, `${id}: estudo, dia ${k}`); }); }
      if (e.dias !== undefined) { o.estudo.dias = {}; Object.entries(e.dias || {}).forEach(([k, v]) => { if (!/^\d{1,3}$/.test(k) || Number(k) > 365) erro(`${id}: estudo, dia do bloco ${k}`); o.estudo.dias[k] = reg(v, `${id}: estudo, dia do bloco ${k}`); }); }
      if (e.plantoesSemana !== undefined) { if (!Number.isFinite(e.plantoesSemana) || e.plantoesSemana < 0 || e.plantoesSemana > 7) erro(`${id}: estudo, plantoesSemana entre 0 e 7`); o.estudo.plantoesSemana = e.plantoesSemana; }
      const n = txtOpc(e.nota, `${id}: estudo, nota`, 600); if (n) o.estudo.nota = n;
    }
    if (r.secoes !== undefined) o.secoes = lista(r.secoes, `${id}: seções`, 20).map((s, i) => ({ titulo: txt((s || {}).titulo, `${id}: seção ${i + 1}`, 200),
      itens: lista((s || {}).itens, `${id}: seção ${i + 1}, itens`).map((x, k3) => txt(x, `${id}: seção ${i + 1}, item ${k3 + 1}`, 1200)) }));
    return o;
  });
  return { roteiros, atualizadoEm: typeof d.atualizadoEm === "string" ? d.atualizadoEm.slice(0, 25) : "" };
}
// reserva embutida, normalizada pelo mesmo caminho do arquivo
const ROTEIROS_EMBUTIDOS = validarRoteiros({ formato: "roteiros-estudos", versao: 1, roteiros: ROTEIROS }).roteiros;
// lista efetiva: os do arquivo, mais os embutidos que o arquivo não trouxer (pelo id)
const juntarRoteiros = (doArquivo) => [...doArquivo, ...ROTEIROS_EMBUTIDOS.filter((r) => !doArquivo.some((x) => x.id === r.id))];
const CHAVE_ROTEIROS = "estudos:roteiros";
// o que já está no aparelho: a última cópia válida do arquivo, ou só a reserva embutida
function roteirosGuardados() {
  try {
    const g = JSON.parse(localStorage.getItem(CHAVE_ROTEIROS) || "null");
    if (g && g.dados) { const v = validarRoteiros(g.dados); return { lista: juntarRoteiros(v.roteiros), fonte: "guardado", atualizadoEm: v.atualizadoEm, recebidoEm: g.recebidoEm || 0 }; }
  } catch { /* cópia estragada: fica a reserva */ }
  return { lista: ROTEIROS_EMBUTIDOS, fonte: "embutido", atualizadoEm: "", recebidoEm: 0 };
}
// busca o arquivo na rede; válido, guarda e devolve; inválido, devolve só o erro (o app segue com o que tinha); sem rede, null
async function buscarRoteiros() {
  let r;
  try { r = await fetch("./roteiros/roteiros.json?t=" + Date.now(), { cache: "no-store" }); } catch { return null; }
  if (!r.ok) return r.status === 404 ? null : { erro: `arquivo indisponível (HTTP ${r.status})` };
  try {
    const texto = await r.text();
    if (texto.length > 300000) throw new Error("arquivo grande demais");
    const dados = JSON.parse(texto), v = validarRoteiros(dados), recebidoEm = Date.now();
    try { localStorage.setItem(CHAVE_ROTEIROS, JSON.stringify({ dados, recebidoEm })); } catch { /* sem espaço: vale só nesta abertura */ }
    return { lista: juntarRoteiros(v.roteiros), fonte: "rede", atualizadoEm: v.atualizadoEm, recebidoEm };
  } catch (e) { return { erro: e.message || "arquivo inválido" }; }
}
// roteiros em vigor (os do arquivo ou a reserva) e a assinatura do tempo de estudo deles: o App define ao receber o
// arquivo; os cálculos de minutos (blocosInternato → infoDia) usam a lista, e a assinatura entra nas chaves de memória
let ROTEIROS_VIGENTES = null, ASSIN_ESTUDO = "";
function definirRoteirosVigentes(lista) {
  ROTEIROS_VIGENTES = lista || null;
  ASSIN_ESTUDO = (lista || []).filter((r) => r.estudo).map((r) => r.id + "=" + estavel([r.casa, r.estudo])).join("|");
  return ASSIN_ESTUDO;
}
const roteiroDe = (bloco, lista = ROTEIROS_EMBUTIDOS) => { const n = semAcento(bloco && bloco.nome); return lista.find((r) => r.casa && n.includes(r.casa)) || null; };
const chaveEntrega = (bloco, id) => `entrega|${bloco.ini}|${id}`;
// bloco com roteiro em andamento e, se faltar até 14 dias, o próximo com roteiro (também durante um bloco em andamento)
function rodiziosAtuais(cfg, hoje, lista = ROTEIROS_EMBUTIDOS) {
  const l = blocosInternato(cfg), out = [];
  const agora = l.find((b) => b.ini <= hoje && hoje <= b.fim);
  if (agora && roteiroDe(agora, lista)) out.push({ bloco: agora, roteiro: roteiroDe(agora, lista), faltam: 0 });
  const prox = l.find((x) => x.ini > hoje && diffDays(hoje, x.ini) <= 14 && roteiroDe(x, lista));
  if (prox) out.push({ bloco: prox, roteiro: roteiroDe(prox, lista), faltam: diffDays(hoje, prox.ini) });
  return out;
}
const mesConfirmado = (escala, data) => !!(escala && escala[data.slice(0, 7)]);
// minutos disponíveis num dia e o motivo
function infoDia(data, cfg, escala = {}, blocosInt = blocosInternato(cfg)) {
  const marca = escala[data] || "", anterior = escala[addDays(data, -1)];
  const bl = blocosInt.find((b) => b.ini <= data && data <= b.fim) || null;
  if (!bl) {
    // fora do internato: os pontos fixos da semana, divididos igualmente pelos 7 dias
    const base = (cfg.pontosSemana * cfg.minPorPonto) / 7;
    return { data, min: marca === "se" ? 0 : base, tipo: marca === "se" ? "se" : "fixo", marca, bloco: null, provisorio: false };
  }
  const p = perfisDe(cfg)[bl.perfil] || PERFIS_PADRAO.enfermaria;
  const dow = parse(data).getDay(), fds = dow === 0 || dow === 6;
  let tipo, min;
  if (marca === "se") { tipo = "se"; min = 0; }
  else if (marca === "pd" || marca === "pn") { tipo = marca; min = p.plantao; }
  else if (marca === "fo") { tipo = "fo"; min = p.folga; }
  else if (anterior === "pn") { tipo = "pos"; min = p.pos; }
  else { tipo = fds ? "fds" : "util"; min = fds ? p.folga : p.util; }
  // roteiro do rodízio (sem marca na escala, que sempre vale mais): minutos do dia (min) e/ou acréscimo certo (extra,
  // ex.: tarde livre), por dia do bloco ou por dia da semana
  const e = bl.estudo; let extra = 0, roteiro = null;
  if (e && !marca && (tipo === "util" || tipo === "fds")) {
    const r = (e.dias && e.dias[diffDays(bl.ini, data)]) || (e.semana && e.semana[dow]);
    if (r) { if (r.min !== undefined) min = r.min; extra = r.extra || 0; roteiro = r.motivo || "pelo roteiro do rodízio"; }
  }
  const plantoesSem = e && e.plantoesSemana !== undefined ? e.plantoesSemana : p.plantoesSemana;
  let provisorio = false;
  if (!marca && tipo !== "pos" && !mesConfirmado(escala, data) && plantoesSem > 0) {
    // escala ainda não saiu: desconta, espalhado pela semana, o que os plantões esperados tiram (o dia e o pós)
    const perda = (plantoesSem * Math.max(0, 2 * p.util - p.plantao - p.pos)) / 7;
    min = Math.max(0, (min - perda) * MARGEM_SEM_ESCALA);
    provisorio = true;
  }
  // o acréscimo do roteiro é tempo certo: entra depois da margem da escala
  min = Math.max(0, min + extra);
  return { data, min: Math.round(min), tipo, marca, bloco: bl, provisorio, ...(roteiro ? { roteiro } : {}) };
}
// minutos por dia de flashcards fora das revisões do plano (cartões do app ligados). Saem do tempo de cada dia, na meta
// da semana e no plano do dia, para as duas medirem a mesma coisa e a carga do dia (plano + flashcards) caber no tempo
// dele. Desde a 2.9.2 também fora do internato: os pontos fixos da semana passam a ser o tempo total de estudo.
const flashPorDia = (cfg) => { const cc = typeof cfgCartoes === "function" ? cfgCartoes(cfg) : {}; return cc.ativo ? Math.max(0, Number(cc.minutosForaDoPlano) || 0) : 0; };
// arredonda uma lista de minutos sem perder o total (a soma dos arredondados = o total arredondado)
const repartir = (vals) => { let acc = 0, ant = 0; return vals.map((v) => { acc += v; const r = Math.round(acc + 1e-9), out = r - ant; ant = r; return out; }); };
// os 7 dias de uma semana (sábado a sexta), o tempo de cada um para os itens do plano e a capacidade em pontos.
// A capacidade nunca passa da soma dos dias (pontos × min/ponto ≤ minutos), e o plano do dia usa esses mesmos minutos:
// assim a meta da semana sempre cabe nos dias e o plano dos dias soma a meta da semana.
function capacidadeSemana(seg, cfg, escala = {}, blocosInt = blocosInternato(cfg)) {
  const dias = Array.from({ length: 7 }, (_, i) => infoDia(addDays(seg, i), cfg, escala, blocosInt));
  const f = fatorCarga(seg, cfg), fl = flashPorDia(cfg), mpp = Math.max(1, cfg.minPorPonto);
  // sem internato nem marcas na semana: a capacidade fixa, espalhada igualmente pelos 7 dias
  const fixa = dias.every((d) => !d.bloco && !d.marca);
  const capFixa = Math.max(3, Math.round(cfg.pontosSemana * f));
  // total: o tempo de estudo de cada dia (na semana fixa, os pontos da semana em minutos)
  const total = fixa ? repartir(dias.map(() => (capFixa * mpp) / 7)) : repartir(dias.map((d) => d.min * f));
  // os flashcards fora das revisões saem de todo dia com tempo (internato ou não): a carga do dia cabe no tempo dele
  const flashDia = total.map((t) => (t > 0 ? Math.min(t, fl) : 0));
  const plano = total.map((t, i) => t - flashDia[i]);
  const minutos = plano.reduce((s, x) => s + x, 0);
  const cap = fixa && !fl ? capFixa : Math.floor(minutos / mpp + 1e-9);
  return { dias, cap, f, fixa, total, plano, flashDia, flash: fl, flashDesc: flashDia.some((x) => x > 0), minutos,
    provisoria: dias.some((d) => d.provisorio) };
}
const minutosItem = (it, cfg) => Math.round((it.peso || 0) * cfg.minPorPonto);

// tempo já feito na semana em andamento: hojeMin, os minutos feitos hoje (itens concluídos hoje, sem as partes de dias
// anteriores, e partes feitas hoje); partes, os minutos já feitos de cada item ainda aberto (de qualquer dia)
function tempoFeito(reg, cfg, hoje) {
  const s = reg || {}, feitos = new Set(s.feitos || []), quando = s.dia || {}, parcial = s.parcial || {};
  const parteAntes = (id) => Object.entries(parcial[id] || {}).reduce((a, [d, m]) => a + (d !== hoje ? Number(m) || 0 : 0), 0);
  const abertos = Object.keys(parcial).filter((id) => !feitos.has(id));
  const hojeMin = (s.planejados || []).filter((p) => feitos.has(p.id) && quando[p.id] === hoje)
    .reduce((a, p) => a + Math.max(0, Math.round((p.peso || 0) * cfg.minPorPonto) - parteAntes(p.id)), 0)
    + abertos.reduce((a, id) => a + (Number((parcial[id] || {})[hoje]) || 0), 0);
  const partes = {};
  abertos.forEach((id) => { const m = Object.values(parcial[id] || {}).reduce((x, v) => x + (Number(v) || 0), 0); if (m > 0) partes[id] = m; });
  return { hojeMin, partes };
}

// Plano do dia: distribui o que falta da meta da semana pelos dias que restam, sem passar dos minutos de cada um.
// Cada item vai para o primeiro dia em que cabe; as questões pós-aula, nunca antes da própria aula. Item maior que o
// tempo livre de qualquer dia (uma aula de 1 h 30 em dias de 1 h 09) é dividido em partes pelos dias seguintes, para
// o plano do dia somar exatamente a meta da semana. Só o que não cabe na soma dos dias fica como excedente (na última
// parte do item, ou no último dia). Hoje desconta o que já foi feito hoje, inclusive partes de itens divididos.
// reserva: minutos de flashcards previstos por dia (fora das revisões do plano), descontados do tempo de cada dia
function planoDosDias(sem, cfg, escala, hoje, regSemana) {
  if (!sem) return [];
  const blocosInt = blocosInternato(cfg);
  const fim = addDays(sem.seg, 6), c = capacidadeSemana(sem.seg, cfg, escala, blocosInt);
  const s = regSemana || { planejados: [], feitos: [], dia: {} };
  const feitos = new Set(s.feitos || []), parcial = s.parcial || {};
  // partes já feitas de um item dividido (minutos, por data): o que foi feito antes de hoje não conta no dia de hoje
  const parteFeita = (id) => Object.values(parcial[id] || {}).reduce((a, m) => a + (Number(m) || 0), 0);
  const feitoHoje = tempoFeito(s, cfg, hoje).hojeMin;
  const dias = [];
  for (let d = hoje < sem.seg ? sem.seg : hoje; d <= fim; d = addDays(d, 1)) {
    // cap: minutos do dia para os itens do plano (já sem os flashcards, nos dias do internato); total: o tempo do dia
    const i = diffDays(sem.seg, d), cap = c.plano[i];
    dias.push({ ...c.dias[i], cap, total: c.total[i], flash: c.flashDia[i], livre: d === hoje ? cap - feitoHoje : cap,
      feitoHoje: d === hoje ? feitoHoje : 0, itens: [] });
  }
  if (!dias.length) return dias;
  // PARTE_MIN: menor parte que vale dividir; abaixo disso, o resto vai junto da última parte (o dia passa no máximo
  // 9 min do tempo dele, sem marcar excedente), em vez de virar uma "parte" de 3 min
  const PARTE_MIN = 10;
  const pend = sem.itens.filter((it) => !feitos.has(it.id)).map((it0) => {
    const feito = parteFeita(it0.id), it = feito > 0 ? { ...it0, feitoParcial: feito } : it0;
    return [it, Math.max(0, minutosItem(it, cfg) - feito)];
  });
  // seq = false: cada item vai inteiro no primeiro dia em que cabe e só é dividido se não couber inteiro em nenhum.
  // seq = true: os itens enchem os dias em ordem, divididos na virada do dia (sobras < 10 min só se forem precisas).
  // A segunda forma é usada quando a primeira deixa excedente mesmo cabendo tudo na soma dos dias (as questões só
  // podem vir depois da aula, e a primeira pode ter posto a aula num dia adiante, deixando tempo antes sem uso).
  const alocar = (seq) => {
    const ds = dias.map((d) => ({ ...d, itens: [], extra: 0 })), diaDoItem = new Map();
    let folga = ds.reduce((s, d) => s + Math.max(0, d.livre), 0) - pend.reduce((s, [, m]) => s + m, 0), ptr = 0;
    pend.forEach(([it, m]) => {
      // questões da aula desta semana: no mesmo dia da aula (ou da última parte dela) ou depois
      const aula = it.tipo === "questoes" && it.etapaItem === 1 ? diaDoItem.get(it.blocoId + ":0") : undefined;
      const de = Math.max(aula === undefined ? 0 : aula, seq ? ptr : 0);
      const partes = []; let resta = m, excedeEm = -1;
      const parteEm = (i) => partes.find(([q]) => q === i);
      const livreEm = (i) => ds[i].livre - (parteEm(i) || [0, 0])[1];          // o que o dia ainda tem, fora este item
      const toleranciaEm = (i) => Math.max(0, PARTE_MIN - 1 - ds[i].extra);    // quanto o dia ainda pode passar
      const por = (i, usa) => { const p = parteEm(i); if (p) p[1] += usa; else partes.push([i, usa]); resta -= usa; };
      const k = m === 0 ? de : seq ? -1 : ds.findIndex((x, i) => i >= de && x.livre >= m);
      if (k >= 0) por(k, m);
      else if (seq) {
        // em ordem, na virada do dia; sobra < 10 min no fim de um dia só é usada se não houver folga para pulá-la
        for (let i = de; i < ds.length && resta > 0; i++) {
          const L = Math.max(0, livreEm(i)), usa = Math.min(resta, L);
          if (usa <= 0) continue;
          if (usa < PARTE_MIN && usa < resta && folga >= L) { folga -= L; ds[i].livre -= L; continue; }
          por(i, usa);
        }
      } else {
        // não cabe inteiro em dia nenhum: em partes de pelo menos 10 min (ou o que falta), pelos dias com tempo
        for (let i = de; i < ds.length && resta > 0; i++) {
          const usa = Math.min(resta, Math.max(0, livreEm(i)));
          if (usa >= PARTE_MIN || (usa > 0 && usa === resta)) por(i, usa);
        }
      }
      // ainda falta: os dias podem passar até 9 min do tempo deles (cada um, uma vez), em vez de picar o item em
      // partes de poucos minutos; o resto pequeno vai junto da última parte
      if (resta > 0 && resta < PARTE_MIN && partes.length) {
        const j = Math.max(...partes.map(([q]) => q));
        if (toleranciaEm(j) >= resta) { ds[j].extra += resta; por(j, resta); }
      }
      for (let i = de; i < ds.length && resta > 0; i++) {
        const L = Math.max(0, livreEm(i)), usa = Math.min(resta, L + toleranciaEm(i));
        if (usa >= PARTE_MIN || (usa > 0 && (parteEm(i) || usa === resta))) { ds[i].extra += Math.max(0, usa - L); por(i, usa); }
      }
      // e só então as sobras pequenas, antes de marcar excedente
      for (let i = de; i < ds.length && resta > 0; i++) { const usa = Math.min(resta, Math.max(0, livreEm(i))); if (usa > 0) por(i, usa); }
      if (resta > 0) {
        // nem somando os dias cabe: o resto fica como excedente na última parte (ou, sem parte, no último dia), para o
        // dia de hoje mostrar só o que cabe nele
        const j = partes.length ? Math.max(...partes.map(([q]) => q)) : ds.length - 1;
        por(j, resta);
        excedeEm = j;
      }
      partes.sort((x, y) => x[0] - y[0]);
      partes.forEach(([i, usa], n) => {
        ds[i].itens.push({ ...it, minutos: usa, excede: excedeEm === i, ...(partes.length > 1 ? { parte: n + 1, partes: partes.length, total: m } : {}) });
        ds[i].livre -= usa;
      });
      const ult = partes[partes.length - 1][0];
      diaDoItem.set(it.id, ult);
      if (seq) ptr = ds[ult].livre > 0 ? ult : ult + 1;
    });
    return ds;
  };
  const excesso = (ds) => ds.reduce((s, d) => s + d.itens.reduce((a, i) => a + (i.excede ? i.minutos : 0), 0), 0);
  let res = alocar(false);
  if (excesso(res) > 0) { const alt = alocar(true); if (excesso(alt) < excesso(res)) res = alt; }
  return res;
}
