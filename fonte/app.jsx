const { useState, useEffect, useMemo, useCallback, useRef } = React;
const APP_VERSION = "2.9.3";

/* ============================================================
   PLANEJAMENTO DE ESTUDOS — provas de residência (Unifesp e USP-SP)
   Cronograma padrão: MEDPlanner | MEDCURSO 2026 (Notion); outro curso entra pelo importador
   Bônus: Estatísticas de Aula Bônus USP-SP e Unifesp (2021-2025)
   Meta semanal em PONTOS: aula 5 · bônus 3 · questões 2 · revisão (flashcards) 1
   Capacidade: minutos por dia, a partir dos blocos do internato e da escala de cada mês
   (cada ponto vale "minPorPonto" minutos); sem internato configurado, pontos fixos por semana
   ============================================================ */

/* ---------- botão voltar do celular ---------- */
// O voltar nunca fecha o app: fecha o que estiver aberto por cima (imagem ampliada, avaliação, editor, sessão de
// estudo) e, sem nada aberto, leva para a aba Semana, a tela inicial; na Semana, só sobe para o topo. Cada tela por
// cima registra o que o voltar faz nela (useVoltar); vale a última aberta. Para o navegador não sair do app, o
// histórico ganha entradas "de guarda". O Chrome pula entradas criadas sem um toque do usuário, então elas são
// repostas a cada toque, até GUARDAS_VOLTAR: cada voltar seguido, sem tocar na tela, gasta uma.
const GUARDAS_VOLTAR = 20;
const Voltar = {
  pilha: [],
  registrar(fn) { const e = { fn }; this.pilha.push(e); return () => { const i = this.pilha.indexOf(e); if (i >= 0) this.pilha.splice(i, 1); }; },
  topo() { return this.pilha[this.pilha.length - 1]; },
};
function useVoltar(ativo, fn) {
  const ref = useRef(fn); ref.current = fn;
  useEffect(() => (ativo ? Voltar.registrar(() => ref.current()) : undefined), [ativo]);
}

// Tema no estilo do Claude em modo noturno, em tons suaves: cinzas quentes, texto marfim e acento terracota
// (todas as cores de texto passam no contraste mínimo WCAG AA de 4,5:1 sobre os fundos usados)
const C = {
  base: "#2A2826", noite: "#232120", surface: "#33302D", line: "#423F3A",
  ink: "#ECE7DE", ink2: "#B5AFA5", ink3: "#A39D93",
  acento: "#D99079", acentoSuave: "#3C2E28", acentoBorda: "#8A6152",   // borda dos botões secundários: acento a meia força
  ok: "#A6C29A", rev: "#9BC3B9", card: "#A3B9D6", star: "#DABA78",
  amber: "#D4AA68", amberSoft: "#3B3328", red: "#E8A097",
  cumprido: "#93C18C", falta: "#B3665D", contorno: "#8C867C",   // gráfico de barras: cumprido, não cumprido, contorno
  veu: "rgba(18,17,16,0.72)",
};
// fontes: serifa para títulos e conteúdo (como a do Claude; Georgia é a alternativa livre), sans para a interface
const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const SERIF = "Georgia, 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', serif";
// cor do anel conforme a porcentagem cumprida: vermelho → laranja → amarelo → verde
const ESCALA_PROGRESSO = [[0, "#D9776F"], [1 / 3, "#DD9B6E"], [2 / 3, "#D9BF7A"], [1, "#8FC08A"]];
function corDoProgresso(pct) {
  const p = Math.min(1, Math.max(0, Number(pct) || 0));
  let i = 0; while (i < ESCALA_PROGRESSO.length - 2 && p > ESCALA_PROGRESSO[i + 1][0]) i++;
  const [p0, c0] = ESCALA_PROGRESSO[i], [p1, c1] = ESCALA_PROGRESSO[i + 1], t = (p - p0) / (p1 - p0);
  const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
  const a = rgb(c0), b = rgb(c1);
  return "#" + a.map((v, k) => Math.round(v + (b[k] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}
const AREAS = { "CLÍNICA": "#CDBFA8", "CIRURGIA": "#94AFCF", "PEDIATRIA": "#CF9DB3", "GO": "#AE9CCF", "PREVENTIVA": "#9DBD8E" };
const areaColor = (a) => AREAS[a] || C.ink2;
const NOME_AREA = { "CLÍNICA": "Clínica", "CIRURGIA": "Cirurgia", "PEDIATRIA": "Pediatria", "GO": "Ginecologia e Obstetrícia", "PREVENTIVA": "Preventiva" };

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const diffDays = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
// "hoje" sempre no horário de São Paulo, qualquer que seja o fuso do aparelho
const FUSO = "America/Sao_Paulo";
const hojeISO = () => dataISO(Date.now());
let FMT_ISO = null;   // criar o formatador custa caro: um só para o app inteiro
function dataISO(ms) {
  try {
    if (!FMT_ISO) FMT_ISO = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
    return FMT_ISO.format(new Date(ms));
  } catch { return iso(new Date(ms)); }
}
// datas formatadas uma vez por dia e guardadas (toLocaleDateString monta um formatador a cada chamada, e o plano e o
// gráfico chamam centenas de vezes)
const memoData = (f) => { const m = new Map(); return (s) => { let v = m.get(s); if (v === undefined) { v = f(s); if (m.size > 4000) m.clear(); m.set(s, v); } return v; }; };
const fmt = memoData((s) => parse(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }));
const fmtCurto = memoData((s) => parse(s).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }));
// a semana de estudo começa no sábado, acompanhando a liberação das aulas do Medcurso
const sabado = (s) => { const d = parse(s); return addDays(s, -((d.getDay() + 1) % 7)); };
const rotuloSemana = (s) => `${fmt(s)} a ${fmt(addDays(s, 6))}`;

/* ---------- pesos ---------- */
const PESO = { aula: 5, bonus: 3, questoes: 2, revisao: 1 };

/* ---------- escada nativa do Medcurso ---------- */
const ESCADA = [
  { nome: "Aula", dias: 0, tipo: "aula" },
  { nome: "Questões pós-aula", dias: 2, tipo: "questoes" },
  { nome: "Revisão 1 semana", dias: 7, tipo: "revisao" },
  { nome: "Revisão 1 mês", dias: 30, tipo: "revisao" },
  { nome: "Revisão 2 meses", dias: 60, tipo: "revisao" },
  { nome: "Revisão 4 meses", dias: 120, tipo: "revisao" },
  { nome: "Revisão 6 meses", dias: 180, tipo: "revisao" },
];
const CONCLUIDO = 7;
const TRILHAS = { A: [25, 20, 15, 10, 5], B: [15, 10, 10, 5, 5], C: [10, 10, 5, 5, 5], ND: [10, 10, 5, 5, 5] };
const qEtapa = (t, e) => (e < 1 ? 0 : (TRILHAS[t] || TRILHAS.ND)[Math.min(e - 1, 4)]);

/* ---------- cronograma padrão (MEDCURSO 2026) ---------- */
const CRONO_PADRAO = [
  ["01","GO","Ciclo menstrual e anticoncepção","A"],["01","CLÍNICA","Glomerulopatias I (nefrítica, GNRP)","C"],
  ["02","GO","Amenorreia e ovário policístico","A"],["02","CLÍNICA","Glomerulopatias II (síndrome nefrótica)","C"],
  ["03","CIRURGIA","Trauma I: avaliação inicial e trauma de tórax","C"],["03","CIRURGIA","Trauma II: abdome, pelve e TCE","A"],
  ["04","CLÍNICA","Distúrbio hidroeletrolítico","C"],["04","GO","Diagnóstico de gravidez e pré-natal","A"],
  ["05","CLÍNICA","Insuficiência renal","C"],["05","CLÍNICA","Distúrbio ácido-básico","C"],
  ["06","PREVENTIVA","Medidas de saúde coletiva","A"],["06","PEDIATRIA","Neonatologia I","A"],
  ["08","PREVENTIVA","Estudos epidemiológicos","A"],["08","CIRURGIA","Urologia","B"],
  ["09","PEDIATRIA","Neonatologia II","A"],["09","CLÍNICA","Introdução à reumatologia e artrites","C"],
  ["10","CLÍNICA","Gota; febre reumática","C"],["10","PREVENTIVA","Epidemiologia clínica","A"],
  ["11","CIRURGIA","Queimadura e cirurgia plástica","B"],["11","GO","Assistência ao parto e parto prematuro","A"],
  ["12","CLÍNICA","Colagenoses","C"],["12","PREVENTIVA","Vigilância da saúde","A"],
  ["13","PREVENTIVA","Saúde do trabalhador + ética médica","ND"],["13","CIRURGIA","Cirurgia pediátrica","A"],
  ["14","PEDIATRIA","Aleitamento materno","A"],["14","CLÍNICA","Vasculites","C"],
  ["15","CLÍNICA","Anemias I (ferropriva, megaloblástica)","C"],["15","PEDIATRIA","Crescimento, desenvolvimento e puberdade","A"],
  ["16","CLÍNICA","Leucemias agudas e crônicas","C"],["16","CLÍNICA","Anemias II (hemolíticas, falciforme)","C"],
  ["17","CIRURGIA","Pré-operatório, risco cirúrgico e complicações","A"],["17","CLÍNICA","Linfomas e mieloma múltiplo","C"],
  ["18","CLÍNICA","Distúrbios da hemostasia","C"],["18","CIRURGIA","Hérnias da parede abdominal","ND"],
  ["19","CLÍNICA","Doenças do esôfago","B"],["19","GO","Sangramento uterino anormal, endometriose e infertilidade","A"],
  ["20","CLÍNICA","Doenças clínicas do intestino","B"],["20","CLÍNICA","Doenças do estômago","B"],
  ["21","CLÍNICA","Doenças cirúrgicas do intestino I","A"],["21","GO","Sangramentos na gravidez I","B"],
  ["22","GO","Sangramentos na gravidez II e DHP","B"],["22","CLÍNICA","Doenças cirúrgicas do intestino II","A"],
  ["23","CLÍNICA","Doença das vias biliares","A"],["23","CLÍNICA","Pancreatite e câncer de pâncreas","A"],
  ["24","CLÍNICA","Hepatologia; hepatites virais","C"],["24","CLÍNICA","Cirrose e suas causas","C"],
  ["25","CLÍNICA","Cirrose: complicações e hipertensão porta","C"],["25","GO","Climatério, distopia e incontinência","A"],
  ["26","CLÍNICA","Arritmias I (taquiarritmias)","B"],["26","PEDIATRIA","Desnutrição e baixa estatura","A"],
  ["27","CLÍNICA","Arritmias II (bradiarritmias) + PCR","B"],["27","PEDIATRIA","Imunização","A"],
  ["28","GO","Doença das mamas e ovários","A"],["28","CLÍNICA","Insuficiência cardíaca","B"],
  ["29","CLÍNICA","Valvopatias","B"],["29","CLÍNICA","HAS e crise hipertensiva","B"],
  ["30","PEDIATRIA","Diarreia aguda e desidratação","B"],["30","CLÍNICA","Doença arterial coronariana: IAM e angina","B"],
  ["31","PREVENTIVA","SUS I: histórico e legislação","A"],["31","GO","Lesões precursoras, câncer de colo e endométrio","A"],
  ["32","CLÍNICA","Tireoide","C"],["32","PREVENTIVA","SUS II: atenção básica e financiamento","A"],
  ["33","PEDIATRIA","Infecções respiratórias agudas I","B"],["33","CLÍNICA","Doenças da suprarrenal","B"],
  ["34","CLÍNICA","Diabetes mellitus","A"],["34","PEDIATRIA","Infecções respiratórias agudas II","B"],
  ["35","GO","Distúrbios hipertensivos da gestação, DM e gemelaridade","A"],["35","CLÍNICA","Asma e DPOC","A"],
  ["36","CLÍNICA","Câncer de pulmão, TEP","B"],["36","PEDIATRIA","Nefrologia pediátrica","A"],
  ["37","CLÍNICA","Pneumonia e complicações","B"],["37","CLÍNICA","Tuberculose","B"],
  ["38","CLÍNICA","AIDS","B"],["38","CLÍNICA","Parasitoses intestinais","C"],
  ["39","CLÍNICA","Endocardite infecciosa / meningite","B"],["39","GO","Sofrimento fetal, fórcipe e puerpério","A"],
  ["40","GO","Infecções sexualmente transmissíveis","A"],["40","CLÍNICA","Síndromes febris","B"],
  ["41","CLÍNICA","Neurologia I (cefaleias, epilepsias)","A"],["41","CLÍNICA","Neurologia II (AVE)","B"],
  ["42","PEDIATRIA","Doenças exantemáticas","A"],["42","CLÍNICA","Neurologia III (demência, Parkinson)","B"],
  ["43","CIRURGIA","Oftalmologia","C"],["43","CLÍNICA","Psiquiatria I","B"],["43","CLÍNICA","Psiquiatria II","B"],
  ["44","CIRURGIA","Especialidade cirúrgica I","A"],["44","CIRURGIA","Especialidade cirúrgica II","A"],
  ["45","CLÍNICA","Dermatologia I","B"],["45","CLÍNICA","Dermatologia II","B"],
  ["46","CIRURGIA","Ortopedia I","C"],["46","CIRURGIA","Ortopedia II","C"],
];

/* ---------- aulas bônus: [nome, ★USP-SP, ★Unifesp, semanaEstimada] ---------- */
const BONUS_PADRAO = {
  "01": [["Incongruência de gênero",0,0],["Síndrome pré-menstrual e SDPM",0,0],["Alport",0,0]],
  "03": [["Trauma cervical",0,0],["Trauma abdominal: lesões específicas",1,1],["Lesões de extremidades",0,0],
         ["Trauma diafragmático",1,2,1],["Lesão renal",1,1,1],["Trauma da coluna vertebral e raquimedular",0,2,1]],
  "04": [["Hipernatremia",0,0],["Aconselhamento genético pré-natal",0,0]],
  "05": [["Terapia de substituição renal: HD e DP",0,3],["Terapia de substituição renal: transplante",0,0],["Relação delta-delta",0,0]],
  "06": [["Outros indicadores e Censo 2022",0,0],["Triagem neonatal",3,2],["Exame físico neonatal",0,0]],
  "08": [["Testes estatísticos",0,3],["Estudos descritivos e metanálise",0,0],["Fases do ensaio clínico",1,0],
         ["Medidas de tendência central e dispersão",0,0],["Verossimilhança e testes múltiplos",0,0],["Curva ROC e ponto de corte",0,0],
         ["Câncer de rim",0,0],["Câncer de bexiga",0,1],["Câncer de testículo",0,0],["Hipogonadismo masculino e testosterona",0,2],["Disfunção erétil",0,0]],
  "09": [["Enterocolite necrosante",0,0],["Neonatologia: miscelânea",1,0],["Doenças do trato gastrointestinal (PED)",0,1,1],["AINEs e glicocorticoides",0,0]],
  "10": [["Fibromialgia",0,0],["Artrite séptica",2,1],["Anatomia da hipófise e hipotálamo",0,2,1]],
  "11": [["REMIT",0,0],["Suporte nutricional",1,0],["Cirurgia plástica",1,2],["Estudo do motor",2,0],["Mecanismo de parto",0,0],["Cesariana",0,0]],
  "12": [["Amiloidoses",0,0],["Síndrome de Sjögren",0,0],["Doença mista do tecido conjuntivo",0,0],
         ["Glossário de doenças infecciosas",1,0],["Processo epidêmico",3,0]],
  "13": [["Saúde do trabalhador: saturnismo, hidrargirismo, benzenismo",0,0],
         ["Cirurgia pediátrica: gastrointestinal",3,3],["Cirurgia pediátrica: geniturinário",0,1],["Miopatias inflamatórias idiopáticas",1,0,1]],
  "14": [["Alimentação complementar",0,0]],
  "15": [["Mielodisplasia",0,0],["Anemia sideroblástica",0,0],["Distúrbios puberais",0,0]],
  "16": [["Porfiria",0,0],["Hemoglobinúria paroxística noturna",0,0],["Talassemias",0,1]],
  "17": [["Anestesiologia",3,3],["Fios de sutura",0,1],["Profilaxia de TEP e TVP",0,0],["Fístulas digestivas e deiscência",3,0,1]],
  "18": [["Hemotransfusão",1,0],["Hemofilias",0,0],["Trombofilias",0,0],
         ["Hérnias: abordagem laparoscópica",3,0],["Outras hérnias",0,0],["Hérnias na infância",0,0]],
  "19": [["Perfuração esofágica (Boerhaave)",0,0],["Esofagites",0,0],["Infertilidade",1,2],["Dismenorreia e pólipos endometriais",1,0]],
  "20": [["Colite pseudomembranosa",0,0],["Síndrome do intestino irritável",0,0],["Hemorragia digestiva alta",1,0],
         ["GIST",0,0],["Linfoma gástrico",0,0],["Síndrome de Zollinger-Ellison",1,0]],
  "21": [["Ingestão de corpo estranho",1,0]],
  "22": [["Hemorragia digestiva baixa",0,0],["Tumores carcinoides",0,0],["Tumores do apêndice",0,0],["Câncer de canal anal",0,0]],
  "23": [["Neoplasias das vias biliares",0,0],["Lesão iatrogênica da via biliar",0,0],["Cistos de via biliar",0,0],
         ["Colangite esclerosante primária",0,0],["Tumores neuroendócrinos do pâncreas",0,0],["Neoplasias císticas do pâncreas",0,0]],
  "24": [["Insuficiência hepática aguda",0,0],["Hepatite medicamentosa",0,0]],
  "25": [["Abscesso hepático bacteriano",0,0],["Tumores hepáticos benignos",0,0],["Tumores hepáticos malignos",1,0],
         ["Osteoporose",1,0],["Fístulas genitais e bexiga dolorosa",0,0],["Anatomia em GO: pelve e assoalho",0,0]],
  "26": [["Bloqueios de ramo",0,0],["Carência de micronutrientes",0,0],["Síndromes genéticas",0,0]],
  "27": [["Marca-passo: conceitos básicos",1,0],["Marca-passo: funcionamento do definitivo",1,0],["Síncope",0,0],
         ["Profilaxia para raiva",0,0],["Profilaxia para tétano acidental",0,0]],
  "28": [["Choque: monitorização hemodinâmica e perfusional",1,1],["Choque: tratamento",1,1],["Choque em pediatria",2,0],
         ["Insuficiência cardíaca aguda",0,0],["Hipertensão pulmonar",0,0],["Cardiomiopatia dilatada",0,0],
         ["Cardiomiopatia hipertrófica",0,0],["Cardiomiopatia restritiva",0,0],["Takotsubo",0,0]],
  "30": [["Constipação na infância",0,1],["Diarreia crônica",0,1],["Complicações pós-IAM",0,1],["Pericardiopatias",1,0]],
  "31": [["Receitas médicas",0,1],["Decreto 7.508",0,1],["Câncer de vulva",0,0],["Síndrome do eutireoideo doente",0,1,1]],
  "32": [["Método clínico centrado na pessoa",2,0],["Método SOAP",2,0],["Saúde suplementar",2,0,1],
         ["Instrumentos de AB: tipos de família",0,0],["Instrumentos de AB: ciclo de vida familiar",0,0],
         ["Instrumentos de AB: Apgar familiar, Practice e Firo",0,0],["Escala de Coelho-Savassi",0,0],["Genograma e ecomapa",0,0],
         ["Hipotireoidismo congênito",0,0]],
  "33": [["Rinite alérgica",0,0],["Estridor crônico e corpo estranho",0,0],["Epistaxe",0,0],
         ["Hipófise e hipotálamo",0,2],["Síndromes endócrinas: coma mixedematoso",0,1,1],["Hiperparatireoidismo primário",1,0,1]],
  "34": [["Hipoglicemia",0,0],["Doença renal do diabetes",0,0],["Retinopatia diabética",0,0],
         ["Neuropatia diabética e pé diabético",0,0],["Dislipidemia",0,0],["Fibrose cística",0,0]],
  "35": [["Ventilação mecânica",3,0],["Capnografia",3,0],["Síndrome do desconforto respiratório agudo",3,0],
         ["Insuficiência respiratória",0,1],["USG de tórax",0,0],["Provas de função pulmonar",0,0],
         ["Doenças intercorrentes na gestação",3,3]],
  "36": [["Nódulo pulmonar solitário",0,3],["PALS / PCR na infância",3,0],["Anafilaxia",0,2],
         ["Embolia gordurosa",0,0],["Tumores do mediastino",0,0],["Pneumopatias intersticiais difusas",0,0],
         ["Sarcoidose",0,0],["Hemoptise",0,0],["Cardiopatias congênitas",0,0],["Hipertensão arterial na infância",0,0]],
  "37": [["Derrame pleural",1,1],["Influenza",0,0],["Aspergilose",0,0],["Histoplasmose",0,0],["Paracoccidioidomicose",0,0]],
  "38": [["HIV na infância",0,0],["HTLV",0,0],["Citomegalovírus",0,0],["Esquistossomose",0,0],
         ["Toxoplasmose",0,0],["Acidente por animais peçonhentos",0,0]],
  "39": [["Sepse e choque séptico",1,1],["Meningoencefalite herpética",1,0],["Abscesso cerebral",1,0],
         ["Infecção relacionada a cateter",0,0],["ITU",0,0],["Distúrbios do humor e tromboembolismo",3,3]],
  "40": [["Febre tifoide",0,0],["Malária",0,0],["Febre maculosa brasileira",0,0],["Covid-19",0,0],
         ["Febre do Oropouche",0,0],["Doença de Chagas",0,0],["Leishmaniose visceral",0,0]],
  "41": [["Cuidados paliativos",3,1],["Coma",2,0],["Hipertensão intracraniana",2,0],
         ["Hipertermia maligna",0,1],["Doenças da placa motora",0,1],["Distrofias musculares",0,0],
         ["Hérnia de disco",0,0],["Transtornos do neurodesenvolvimento",0,0]],
  "42": [["Prevenção de acidentes e maus-tratos na infância",0,3],["Erros inatos da imunidade",1,0],
         ["Febre sem sinais de localização",0,0],["Tumores abdominais na infância",0,0],
         ["Trombose venosa cerebral",0,0],["Ataque isquêmico transitório",0,0],["Tumores do SNC",0,0],["Vertigem",0,0]],
  "43": [["Intoxicações exógenas",0,1],["Crise aguda de glaucoma",0,1,1],["Suicídio",0,0]],
  "44": [["Cirurgia de cabeça e pescoço",1,0],["Cisto pilonidal",0,0]],
  "45": [["Herpes-zóster",1,0],["Piodermites",1,0],["Acne vulgar",0,0],["Mpox",0,0],["Angioedema hereditário",0,0]],
  "46": [["Doenças periarticulares",0,1,1]],
};

/* ---------- curso ativo ----------
   Sem curso importado, vale o MEDCURSO 2026 acima, com os ids de sempre ("b0", "x01_0"...).
   Um curso importado traz o próprio cronograma e ids com prefixo próprio, para não se confundir
   com o progresso do curso anterior (no histórico, nas metas adiadas e na associação do Anki).
   curso = { id, nome, inicio, crono: [[semana, área, tema, trilha]], bonus: { semana: [[nome, ★USP, ★Unifesp, extra]] } } */
let CRONO = CRONO_PADRAO, BONUS = BONUS_PADRAO, PREFIXO = "";
const ordemDe = (crono) => [...new Set(crono.map((c) => Number(c[0])))].sort((a, b) => a - b);
let ORDEM_SEMANAS = ordemDe(CRONO);
const cronoDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.crono : CRONO_PADRAO);
const bonusDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.bonus || {} : BONUS_PADRAO);
const prefixoDe = (curso) => (curso && Array.isArray(curso.crono) && curso.crono.length ? curso.id + "_" : "");
function ativarCurso(curso) {
  CRONO = cronoDe(curso); BONUS = bonusDe(curso); PREFIXO = prefixoDe(curso);
  ORDEM_SEMANAS = ordemDe(CRONO);
  return curso || null;
}
const nomeDoCurso = (curso) => (curso && curso.nome) || "MEDCURSO 2026";

const DEFAULT_CFG = {
  dataProva: "2027-11-28", nomeProva: "Unifesp (data provisória)",
  pontosSemana: 40, tetoAdiado: 0.30, janelaRedistribuicao: 3,
  maxRevisoes: 6, maxBonus: 3,
  fimCronograma: "2026-11-20",     // última aula do extensivo
  fimPrimario: "2026-12-06",       // fim do planejamento em carga cheia
  fimReduzido: "2027-01-10",       // até aqui, carga reduzida
  reducao: 0.33,
  semanaAtual: 38, semanaBaseSeg: "2026-09-19",   // semana do extensivo e o sábado em que ela começou
  pendentesForcados: [],                                   // nenhuma aula anterior em aberto
  // aula assistida, questões e revisões pendentes ("semana" ou "semana|área")
  somenteAulas: ["33|PEDIATRIA", "34|PEDIATRIA", "35", "36", "37"],
  bancaFoco: "ambas", incluirBaixaPrioridade: true, semanasAdiamentoBonus: 4,
  ankiMapa: {}, ankiAuto: true,
  provisorio: true,
  // capacidade por dia: minutos que cada ponto representa e os blocos do internato (null = pontos fixos por semana)
  minPorPonto: 18,
  internato: null,      // { inicio: "AAAA-MM-DD", blocos: [{ id, nome, perfil, semanas }], perfis: { id: {...} } }
};

const KEY = "estudos:v9";
const load = async (k, f) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : f; } catch { return f; } };
const save = async (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const inicioSemana = (n, cfg, hoje) => addDays(hoje, -7 * (cfg.semanaAtual - n));

function seed(cfg, hoje) {
  const soAula = cfg.somenteAulas || [];
  return CRONO.map(([semana, area, tema, tier], i) => {
    const n = Number(semana);
    const forcado = cfg.pendentesForcados.includes(semana + "|" + area);
    let etapa = 0, dataAula = null;
    if (forcado) {
      etapa = 0;                                   // nem a aula foi vista
    } else if (soAula.includes(semana) || soAula.includes(semana + "|" + area)) {
      dataAula = inicioSemana(n, cfg, hoje);
      etapa = 1;                                   // aula vista, questões pendentes
    } else if (n < cfg.semanaAtual) {
      dataAula = inicioSemana(n, cfg, hoje);
      let ult = 0;
      for (let k = 1; k <= 6; k++) if (diffDays(dataAula, hoje) >= ESCADA[k].dias) ult = k;
      etapa = Math.min(ult + 1, CONCLUIDO);
    }
    return { id: PREFIXO + "b" + i, semana, area, tema, tier, etapa, dataAula };
  });
}
// semanas do curso, em ordem (ORDEM_SEMANAS, junto do curso ativo; a base do MEDCURSO 2026 não tem a 07)
// posição na lista; uma semana ausente (a 07) conta como a próxima que existe
const indiceSemana = (n) => { const i = ORDEM_SEMANAS.findIndex((x) => x >= Number(n)); return i < 0 ? ORDEM_SEMANAS.length - 1 : i; };
const semanaDepoisDe = (n, passos) => {
  const i = indiceSemana(n), j = i + passos - (ORDEM_SEMANAS[i] === Number(n) || passos <= 0 ? 0 : 1);
  return ORDEM_SEMANAS[Math.min(ORDEM_SEMANAS.length - 1, Math.max(0, j))];
};

const seedBonus = (tabela = BONUS, prefixo = PREFIXO) => {
  const out = [];
  Object.entries(tabela).forEach(([semana, l]) => l.forEach(([nome, usp, uni, est], j) =>
    out.push({ id: prefixo + "x" + semana + "_" + j, semana, nome, usp, uni, extra: !!est, feito: false })));
  return out;
};
// avança um tema até depois da etapa "ate", guardando o estado anterior de cada etapa pulada
function avancarBloco(b, ate, hoje) {
  if (b.etapa > ate) return b;
  const hist = { ...(b.hist || {}) };
  for (let e = b.etapa; e <= ate; e++) hist[e] = { u: b.dataUltima || null, a: b.dataAula || null };
  return { ...b, etapa: Math.min(ate + 1, CONCLUIDO), dataAula: b.dataAula || hoje, dataUltima: hoje, hist };
}
// volta um tema para a etapa "et", restaurando as datas que ele tinha antes de concluí-la
function voltarBloco(b, et) {
  if (b.etapa <= et) return b;
  const hist = { ...(b.hist || {}) }, h = hist[et];
  Object.keys(hist).forEach((k) => { if (Number(k) >= et) delete hist[k]; });
  return h ? { ...b, etapa: et, dataUltima: h.u, dataAula: h.a, hist } : { ...b, etapa: et, hist };
}
const pesoBonus = (b, cfg) => cfg.bancaFoco === "usp" ? b.usp : cfg.bancaFoco === "unifesp" ? b.uni : Math.max(b.usp, b.uni);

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

/* ============================================================
   MOTOR — capacidade em pontos, alocação semanal
   ============================================================ */
function fatorCarga(seg, cfg) {
  if (seg < cfg.fimPrimario) return 1;
  if (seg < cfg.fimReduzido) return 1 - cfg.reducao;
  return 1;
}

// vencimento de uma etapa: os marcos da escada contam a partir da aula ("Revisão 4 meses" = 4 meses depois da
// aula); se a etapa anterior foi feita com atraso, a seguinte espera um intervalo mínimo depois dela
function vencimento(b, e, hoje) {
  const aula = b.dataAula || b.dataUltima || hoje, ult = b.dataUltima || aula;
  const marco = addDays(aula, ESCADA[e].dias), minimo = addDays(ult, e >= 3 ? 7 : 1);
  return e <= 1 ? marco : (marco > minimo ? marco : minimo);
}

// jaFeito: pontos e quantidades já cumpridos na semana atual, que continuam ocupando a capacidade dela
// manter: assuntos que você escolheu manter na semana atual (entram nela logo depois das aulas da semana)
function construir(blocos, bonus, cfg, hoje, adiados, fora = new Set(), bonusAdiado = {}, jaFeito = null, manter = null, escala = {}) {
  const seg0 = sabado(hoje);
  const nAdi = (id) => adiados[id] || 0;
  const blocosInt = blocosInternato(cfg);
  // curso que ainda não começou: a semana 1 cai na semana do início, não na atual
  const espera = cfg.semanaBaseSeg && cfg.semanaBaseSeg > seg0 ? Math.round(diffDays(seg0, cfg.semanaBaseSeg) / 7) : 0;

  const aulas = [], questoes = [], revisoes = [];
  const mk = (b, e, extra) => ({ ...b, id: b.id + ":" + e, blocoId: b.id, etapaItem: e,
    rotulo: ESCADA[e].nome, questoes: qEtapa(b.tier, e), ...extra });
  blocos.forEach((b) => {
    if (b.etapa >= CONCLUIDO) return;
    if (b.etapa === 0) {
      // a aula e as suas questões entram juntas na mesma semana
      aulas.push(mk(b, 0, { tipo: "aula", peso: PESO.aula, ordem: Number(b.semana), questoes: 0,
        atrasada: Number(b.semana) < cfg.semanaAtual,
        par: mk(b, 1, { tipo: "questoes", peso: PESO.questoes, adiado: nAdi(b.id + ":1"), comAula: true }) }));
    } else {
      const p = ESCADA[b.etapa];
      const venc = vencimento(b, b.etapa, hoje);
      const it = mk(b, b.etapa, { venc, atraso: Math.max(0, diffDays(venc, hoje)) });
      if (p.tipo === "questoes") questoes.push({ ...it, tipo: "questoes", peso: PESO.questoes });
      else revisoes.push({ ...it, tipo: "revisao", peso: PESO.revisao });
    }
  });

  const bns = bonus.filter((x) => !x.feito && (cfg.incluirBaixaPrioridade || pesoBonus(x, cfg) >= 2))
    .map((x) => { const e = pesoBonus(x, cfg);
      return { ...x, tipo: "bonus", peso: PESO.bonus, tema: x.nome, area: "CLÍNICA", estrelas: e, baixa: e <= 1,
        rotulo: e >= 2 ? "Aula bônus " + "★".repeat(e) : "Aula bônus · baixa prioridade" }; })
    .sort((a, b) => b.estrelas - a.estrelas || Number(a.semana) - Number(b.semana));

  const marcar = (l) => l.map((i) => ({ ...i, adiado: nAdi(i.id) }));
  const todos = [...marcar(aulas), ...marcar(questoes), ...marcar(revisoes), ...marcar(bns)];
  const adiada = todos.filter((i) => i.adiado > 0).sort((a, b) => b.adiado - a.adiado || b.peso - a.peso);
  const rest = todos.filter((i) => i.adiado === 0);
  const fAulas = rest.filter((i) => i.tipo === "aula").sort((a, b) => (b.atrasada - a.atrasada) || a.ordem - b.ordem);
  const fQuest = rest.filter((i) => i.tipo === "questoes").sort((a, b) => a.venc.localeCompare(b.venc));
  const fRev = rest.filter((i) => i.tipo === "revisao").sort((a, b) => a.venc.localeCompare(b.venc));
  const fBonus = rest.filter((i) => i.tipo === "bonus");

  // cada aula pertence à sua semana do extensivo; as pendentes de semanas anteriores caem na semana 0
  const idxSemana = indiceSemana;
  const baseIdx = idxSemana(cfg.semanaAtual);
  const alvoDaAula = (b) => Math.max(0, idxSemana(b.semana) - baseIdx) + espera;

  const semanas = [];
  const bucket = (i) => {
    while (semanas.length <= i) {
      const seg = addDays(seg0, 7 * semanas.length);
      const c = capacidadeSemana(seg, cfg, escala, blocosInt), f = c.f;
      semanas.push({ seg, cap: c.cap, fator: f, minutos: c.minutos, plano: c.plano, provisoria: c.provisoria, fixa: c.fixa, flash: c.flash, flashDesc: c.flashDesc,
        maxRev: Math.max(1, Math.round(cfg.maxRevisoes * f)), maxBns: Math.max(1, Math.round(cfg.maxBonus * f)),
        itens: [], pontos: 0, pAdi: 0, nRev: 0, nBns: 0 });
    }
    return semanas[i];
  };
  const s0 = bucket(0);
  if (jaFeito) {
    s0.pontos = jaFeito.pontos; s0.nRev = jaFeito.nRev; s0.nBns = jaFeito.nBns; s0.feito = jaFeito.pontos;
    // 2.9.2: a semana em andamento conta só o tempo dos dias que restam (de hoje em diante, menos o já feito hoje), mais
    // o já feito: dias que passaram sem estudo não seguram na meta o que já não cabe nos dias seguintes. Nunca acima da
    // capacidade da semana. As partes já feitas dos itens começados contam a favor deles (ver 1º-c).
    if (jaFeito.hojeMin !== undefined) {
      const k = Math.max(0, Math.min(7, diffDays(seg0, hoje)));
      s0.capCheia = s0.cap;
      s0.restaMin = Math.max(0, s0.plano.slice(k).reduce((a, x) => a + x, 0) - jaFeito.hojeMin);
      s0.cap = Math.min(s0.capCheia, jaFeito.pontos + Math.floor(s0.restaMin / Math.max(1, cfg.minPorPonto) + 1e-9));
    }
  }
  const semanaDe = (data) => Math.max(0, Math.floor(diffDays(seg0, sabado(data)) / 7));

  const colocar = (it, i, adi, fixavel = podeFixar(it)) => {
    const b = bucket(i);
    const { par, ...limpo } = it;
    b.itens.push({ ...limpo, seg: b.seg, fixavel, fixado: fixados.has(it.id) });
    b.pontos += it.peso; if (adi) b.pAdi += it.peso;
    if (it.tipo === "revisao") b.nRev++; if (it.tipo === "bonus") b.nBns++;
    return i;
  };
  // semana sem nenhum minuto (só dias sem estudo) não recebe nada; as aulas da própria semana entram mesmo assim.
  // O item só entra se couber inteiro na capacidade (2.9.2: antes, o primeiro item de uma semana vazia entrava mesmo
  // maior que ela, e a meta passava do tempo dos dias)
  const cabe = (b, it, adi) => b.cap > 0 && b.pontos + it.peso <= b.cap + 0.01
    // metas adiadas: até o teto da semana, mas sempre ao menos uma (uma aula de 5 pts nunca fica sem lugar)
    && (!adi || b.pAdi === 0 || b.pAdi + it.peso <= b.cap * cfg.tetoAdiado + 0.01)
    && (it.tipo !== "revisao" || b.nRev < b.maxRev) && (it.tipo !== "bonus" || b.nBns < b.maxBns);
  const LIMITE = 400;
  const por = (it, iMin, adi, fixavel) => {
    for (let i = iMin; i < iMin + LIMITE; i++) if (cabe(bucket(i), it, adi)) return colocar(it, i, adi, fixavel);
    // nenhuma semana tem capacidade para o item inteiro (todas menores que ele): a primeira semana vazia com tempo
    for (let i = iMin; i < semanas.length; i++) { const b = semanas[i]; if (b.cap > 0 && !b.itens.length && b.pontos === 0) return colocar(it, i, adi, fixavel); }
    return colocar(it, iMin, adi, fixavel);
  };

  const janela = Math.max(1, cfg.janelaRedistribuicao);
  // questões pós-aula nunca aparecem antes da semana da própria aula, mesmo que ela tenha sido vista antes
  // bônus trocada só volta a partir da data escolhida, inclusive quando também estava entre as adiadas
  const voltaBonus = (it) => { const ate = it.tipo === "bonus" && bonusAdiado[it.id];
    return ate ? Math.max(0, Math.ceil(diffDays(seg0, ate) / 7)) : 0; };
  // num curso importado, a bônus só entra a partir da semana em que é liberada (no MEDCURSO 2026, já todas liberadas)
  const liberacao = (it) => (PREFIXO && it.tipo === "bonus" ? alvoDaAula(it) : 0);
  const min0 = (it) => Math.max(fora.has(it.id) ? 1 : 0, voltaBonus(it), liberacao(it),
    it.tipo === "questoes" && it.etapaItem === 1 ? alvoDaAula(it) : 0);
  // pode ser mantido na semana atual: não é aula de semana futura (essas já têm semana), nem questões
  // antes da aula, nem bônus que você trocou. Questões de uma aula ainda não vista dependem dela (ver pares).
  const aulaDoPar = new Map(aulas.map((a) => [a.par.id, a]));
  const podeFixar = (it) => !fora.has(it.id) && !(it.tipo === "aula" && alvoDaAula(it) > 0) && liberacao(it) === 0
    && voltaBonus(it) === 0 && !(it.tipo === "questoes" && it.etapaItem === 1 && alvoDaAula(it) > 0)
    && (!aulaDoPar.has(it.id) || podeFixar(aulaDoPar.get(it.id)));
  const fixados = new Set();

  // A aula de uma semana do extensivo nunca sai da sua semana: entra primeiro e reserva os pontos dela.
  // Pendências e revisões é que escorrem para as semanas seguintes.
  const fixar = (it, i) => colocar(it, i, false);
  const naPropriaSemana = (a) => idxSemana(a.semana) - baseIdx >= 0;
  const pares = [];   // [questões, semana mínima] — nunca antes da semana da própria aula

  // 1º) as aulas de cada semana ocupam o seu lugar e reservam os pontos delas
  [...fAulas, ...adiada.filter((it) => it.tipo === "aula")].filter(naPropriaSemana)
    .forEach((a) => { const i = fixar(a, Math.max(min0(a), alvoDaAula(a))); if (a.par) pares.push([a.par, i]); });

  // 1º-b) o que você escolheu manter nesta semana entra já, antes das demais pendências (mesmo acima dos limites)
  // mantidos não entram na cota de metas adiadas: a sua escolha não tira da semana outras pendências da semana
  // passada que já estavam nela; quem cede espaço é o que tem menos prioridade (bônus, questões ainda no prazo)
  const fixaAgora = (it) => { fixados.add(it.id); return colocar(it, 0, false, true); };
  if (manter && manter.size) {
    // manter as questões de uma aula atrasada ainda não vista leva a aula junto (questões nunca vêm antes dela)
    todos.filter((it) => (manter.has(it.id) || (it.par && manter.has(it.par.id))) && podeFixar(it)
      && !(it.tipo === "aula" && naPropriaSemana(it)))
      .forEach((it) => { fixaAgora(it); if (it.par) pares.push([it.par, 0]); });
    pares.forEach(([q, iAula]) => { if (iAula === 0 && manter.has(q.id) && podeFixar(q)) fixaAgora(q); });
  }
  const postos = new Set();   // já colocados antes da hora (itens começados, 1º-c)
  const livre = (it) => !fixados.has(it.id) && !postos.has(it.id);

  // 1º-c) semana em andamento: um item começado (partes já feitas) só precisa do que falta dele. As partes contam a favor
  // do tempo que resta, e os começados entram antes das demais pendências, se couberem (senão, sem crédito)
  if (s0.restaMin !== undefined) {
    const partes = (jaFeito && jaFeito.partes) || {}, mpp = Math.max(1, cfg.minPorPonto);
    const capCom = (c) => Math.min(s0.capCheia, s0.feito + Math.floor((s0.restaMin + c) / mpp + 1e-9));
    let credito = s0.itens.reduce((a, i) => a + (partes[i.id] || 0), 0);   // aulas da semana e mantidos já começados
    s0.cap = capCom(credito);
    const jaPostos = new Set(semanas.flatMap((s) => s.itens.map((x) => x.id)));   // aulas da semana já têm lugar
    todos.filter((i) => partes[i.id] && livre(i) && min0(i) === 0 && !jaPostos.has(i.id))
      .sort((x, y) => partes[y.id] - partes[x.id]).forEach((i) => {
        const cap = capCom(credito + partes[i.id]);
        if (s0.pontos + i.peso > cap + 0.01 || (i.tipo === "revisao" && s0.nRev >= s0.maxRev) || (i.tipo === "bonus" && s0.nBns >= s0.maxBns)) return;
        credito += partes[i.id]; s0.cap = cap; postos.add(i.id);
        colocar(i, 0, i.adiado > 0);
        if (i.par) pares.push([i.par, 0]);
      });
  }

  // 2º) aulas atrasadas de semanas anteriores, que disputam espaço como as demais pendências
  [...adiada.filter((it) => it.tipo === "aula" && !naPropriaSemana(it)), ...fAulas.filter((a) => !naPropriaSemana(a))]
    .filter(livre).forEach((a) => { const i = por(a, min0(a), !!a.adiado); if (a.par) pares.push([a.par, i]); });

  // 3º) revisões e questões já vencidas vêm antes do que ainda nem foi visto
  fRev.filter(livre).forEach((r) => por(r, Math.max(min0(r), r.venc <= hoje ? 0 : semanaDe(r.venc)), false));
  fQuest.filter(livre).forEach((q) => por(q, Math.max(min0(q), q.venc <= hoje ? 0 : semanaDe(q.venc)), false));
  adiada.filter((it) => it.tipo !== "aula")
    .forEach((it, k) => { if (livre(it)) por(it, Math.max(min0(it), k % janela), true); });

  // 4º) as questões das aulas novas, a partir da semana em que a aula acontece
  pares.filter(([q]) => livre(q)).forEach(([q, iAula]) => por(q, Math.max(min0(q), iAula), q.adiado > 0));
  fBonus.filter(livre).forEach((b) => por(b, min0(b), false));

  if (s0.capCheia !== undefined && s0.cap < s0.capCheia) s0.capSemana = s0.capCheia;
  const ordem = { aula: 0, questoes: 1, revisao: 2, bonus: 3 };
  semanas.forEach((s) => s.itens.sort((a, b) => b.adiado - a.adiado || ordem[a.tipo] - ordem[b.tipo]
    || Number(a.semana) - Number(b.semana)));

  let terminoAulas = seg0;
  semanas.forEach((s) => { if (s.itens.some((x) => x.tipo === "aula")) terminoAulas = addDays(s.seg, 6); });

  return { semanas, aulas: fAulas.concat(adiada.filter((a) => a.tipo === "aula")), terminoAulas,
    atrasadas: todos.filter((r) => (r.tipo === "questoes" || r.tipo === "revisao") && (r.atraso > 0 || r.adiado > 0)).length,
    totalAdiadas: adiada.length };
}

/* ============================================================
   SINCRONIZAÇÃO — Firebase (Firestore)
   O app funciona sempre no aparelho. Com o Firebase configurado e
   login feito, cada alteração vira eventos (ver Sync, abaixo).
   ============================================================ */
const FB_VER = "10.14.1";
const FB_URL = (m) => `https://www.gstatic.com/firebasejs/${FB_VER}/firebase-${m}.js`;

// estado persistido -> formato da nuvem
function paraNuvem(st) {
  const blocos = {};
  st.blocos.forEach((b) => { blocos[b.id] = { etapa: b.etapa, dataAula: b.dataAula || null, dataUltima: b.dataUltima || null, hist: b.hist || {} }; });
  const bonus = {};
  st.bonus.forEach((x) => { bonus[x.id] = !!x.feito; });
  // o curso importado vai como texto: o Firestore não aceita listas dentro de listas, e assim ele é sempre
  // substituído inteiro (mesclar dois cronogramas não faz sentido)
  return { cfg: st.cfg, blocos, bonus, registro: st.registro, adiados: st.adiados, excluidos: st.excluidos,
    anki: st.anki || {}, bonusAdiado: st.bonusAdiado || {}, escala: st.escala || {}, questoes: st.questoes || {},
    curso: st.curso ? JSON.stringify(st.curso) : null };
}
const lerCurso = (v) => { if (!v) return null; if (typeof v === "object") return v;
  try { const c = JSON.parse(v); return c && Array.isArray(c.crono) && c.crono.length ? c : null; } catch { return null; } };
// formato da nuvem -> estado do app (o cronograma vem do curso gravado ou, sem ele, do código)
function daNuvem(d) {
  const cfg = { ...DEFAULT_CFG, ...(d.cfg || {}) };
  const curso = lerCurso(d.curso), px = prefixoDe(curso);
  const rb = d.blocos || {};
  const blocos = cronoDe(curso).map(([semana, area, tema, tier], i) => {
    const id = px + "b" + i, r = rb[id] || {};
    return { id, semana, area, tema, tier, etapa: r.etapa ?? 0, dataAula: r.dataAula ?? null, dataUltima: r.dataUltima ?? null, hist: r.hist || {} };
  });
  const rx = d.bonus || {};
  const bonus = seedBonus(bonusDe(curso), px).map((x) => ({ ...x, feito: !!rx[x.id] }));
  const registro = {};
  Object.entries(d.registro || {}).forEach(([k, r]) => {
    registro[k] = { planejados: r.planejados || [], feitos: r.feitos || [], fechada: !!r.fechada, auto: r.auto || {}, manual: r.manual || {},
      dia: r.dia || {} };
    if (r.parcial && Object.keys(r.parcial).length) registro[k].parcial = r.parcial;
    BANDEIRAS.forEach((f) => { if (r[f] !== undefined) registro[k][f] = r[f]; });
    if (Array.isArray(r.manter)) registro[k].manter = r.manter;
  });
  return { cfg, blocos, bonus, registro, adiados: d.adiados || {}, excluidos: d.excluidos || {},
    anki: d.anki || {}, bonusAdiado: d.bonusAdiado || {}, escala: d.escala || {}, questoes: d.questoes || {}, curso };
}
// comparação independente da ordem das chaves (a nuvem devolve os campos em outra ordem)
const estavel = (v) => v && typeof v === "object"
  ? (Array.isArray(v) ? "[" + v.map(estavel).join(",") + "]"
    : "{" + Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => JSON.stringify(k) + ":" + estavel(v[k])).join(",") + "}")
  : JSON.stringify(v === undefined ? null : v);
const igual = (a, b) => estavel(a) === estavel(b);
// marcas simples de cada semana do registro (meta0: pontos da meta quando a semana começou)
const BANDEIRAS = ["bonusPerguntado", "revisar", "manterPerguntado", "meta0"];
// mapas id → valor dentro de cada semana (dia: data em que foi feito; parcial: { data: minutos } de partes já feitas)
const MAPAS_REGISTRO = ["auto", "manual", "dia", "parcial"];

const VAZIO_NUVEM = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {},
  escala: {}, questoes: {}, curso: null };

/* ============================================================
   SINCRONIZAÇÃO POR EVENTOS (2.2)
   Cada alteração do plano vira eventos imutáveis, um por campo ("caminho"), com o horário de um relógio
   híbrido: milissegundos que nunca andam para trás e acompanham o maior horário já visto em outro aparelho.
   Cada aparelho grava só os próprios documentos (plano_eventos/aparelho_AAAA-MM-DD), então nenhum
   sobrescreve o outro. O plano é, em cada caminho, o valor do evento mais recente (horário; empate pelo
   aparelho): a ordem de chegada não importa e reaplicar não muda nada, então todos os aparelhos chegam ao
   mesmo resultado, com ou sem internet no meio. Desfazer é só mais um evento.
   O documento único das versões anteriores (estado/app) entra como eventos com o horário da última gravação
   dele, uma vez, e o que uma versão antiga ainda gravar lá entra do mesmo jeito (_processarLegado).
   ============================================================ */
const chaveDe = (p) => JSON.stringify(p);
// eventos [caminho, valor] entre dois estados no formato da nuvem; valor undefined = apagar
// Mesmas regras de antes: semanas do registro, blocos, bônus e contagens do Anki não somem por ausência (ids de
// outro curso continuam guardados); os conjuntos (feitos, excluídos) vão elemento a elemento.
function eventosDe(ant, nov) {
  const A = ant || VAZIO_NUVEM, N = nov || VAZIO_NUVEM, out = [];
  // o que não mudou costuma ser o mesmo objeto (o estado do app é imutável): comparação por referência primeiro
  const mudou = (p, va, vb) => { if (va !== vb && !igual(va, vb)) out.push([p, vb]); };
  const mapa = (p, va = {}, vb = {}, apaga = true) => { if (va !== vb) Object.keys(apaga ? { ...va, ...vb } : vb).forEach((k) => mudou([...p, k], va[k], vb[k])); };
  ["cfg", "adiados", "bonusAdiado", "escala", "questoes"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}));
  ["bonus", "anki"].forEach((m) => mapa([m], A[m] || {}, N[m] || {}, false));
  Object.keys(N.blocos || {}).forEach((id) => {
    const a = (A.blocos || {})[id] || {}, b = N.blocos[id] || {};
    ["etapa", "dataAula", "dataUltima"].forEach((f) => mudou(["blocos", id, f], a[f], b[f]));
    mapa(["blocos", id, "hist"], a.hist || {}, b.hist || {});
  });
  mudou(["curso"], A.curso ?? null, N.curso ?? null);
  Object.keys(N.excluidos || {}).forEach((k) => {
    const a = new Set((A.excluidos || {})[k] || []);
    (N.excluidos[k] || []).forEach((x) => { if (!a.has(x)) out.push([["excluidos", k, x], true]); });
  });
  Object.keys(N.registro || {}).forEach((k) => {
    if ((A.registro || {})[k] === N.registro[k]) return;
    const a = (A.registro || {})[k] || {}, b = N.registro[k] || {};
    mudou(["registro", k, "planejados"], a.planejados, b.planejados || []);
    mudou(["registro", k, "fechada"], a.fechada, !!b.fechada);
    mudou(["registro", k, "manter"], a.manter || [], b.manter || []);
    BANDEIRAS.forEach((f) => { if (b[f] !== undefined) mudou(["registro", k, f], a[f], b[f]); });
    MAPAS_REGISTRO.forEach((m) => mapa(["registro", k, m], a[m] || {}, b[m] || {}));
    const fa = new Set(a.feitos || []), fb = new Set(b.feitos || []);
    fb.forEach((id) => { if (!fa.has(id)) out.push([["registro", k, "feitos", id], true]); });
    fa.forEach((id) => { if (!fb.has(id)) out.push([["registro", k, "feitos", id], undefined]); });
  });
  return out;
}
// registros (caminho → { v: valor em JSON, ou ausente se apagado; t: horário; a: aparelho }) → formato da nuvem
// Os conjuntos viram listas na ordem dos eventos, para que todos os aparelhos montem a mesma lista.
function materializar(registros) {
  const d = { cfg: {}, blocos: {}, bonus: {}, registro: {}, adiados: {}, excluidos: {}, anki: {}, bonusAdiado: {}, escala: {}, questoes: {}, curso: null };
  const vivos = [];
  registros.forEach((r, k) => { if (r.v !== undefined) vivos.push([k, r]); });
  vivos.sort((x, y) => x[1].t - y[1].t || (x[1].a < y[1].a ? -1 : x[1].a > y[1].a ? 1 : x[0] < y[0] ? -1 : 1));
  for (const [k, r] of vivos) {
    let p, v;
    try { p = JSON.parse(k); v = JSON.parse(r.v); } catch { continue; }
    const raiz = p[0];
    if (raiz === "curso") { d.curso = v; continue; }
    if (!(raiz in d) || p.length < 2) continue;          // caminho de uma versão mais nova: fica guardado, sem uso aqui
    if (raiz === "excluidos") { if (p.length === 3) (d.excluidos[p[1]] ||= []).push(p[2]); continue; }
    if (raiz === "registro") {
      const w = (d.registro[p[1]] ||= { planejados: [], feitos: [], fechada: false, auto: {}, manual: {}, dia: {} });
      if (p[2] === "feitos") { if (p.length === 4) w.feitos.push(p[3]); }
      else if (p.length === 4) (w[p[2]] && typeof w[p[2]] === "object" ? w[p[2]] : (w[p[2]] = {}))[p[3]] = v;
      else if (p.length === 3) w[p[2]] = v;
      continue;
    }
    if (raiz === "blocos") {
      const b = (d.blocos[p[1]] ||= { hist: {} });
      if (p[2] === "hist") { if (p.length === 4) b.hist[p[3]] = v; } else if (p.length === 3) b[p[2]] = v;
      continue;
    }
    if (p.length === 2) d[raiz][p[1]] = v;
  }
  return d;
}
// o evento vale se for mais novo que o registro (horário; empate pelo aparelho)
const vence = (e, r) => !r || e.t > r.t || (e.t === r.t && e.a > r.a);
// relógio híbrido: nunca repete nem volta, e acompanha o maior horário visto (com teto de 7 dias à frente,
// para um relógio muito adiantado em outro aparelho não arrastar todos)
const Relogio = {
  _k: "estudos:plano-relogio", _u: null,
  get ultimo() { if (this._u === null) this._u = Number(lsGet(this._k) || 0); return this._u; },
  agora() { const t = Math.max(Date.now(), this.ultimo + 1); this._u = t; lsSet(this._k, String(t)); return t; },
  ver(t) { if (t > this.ultimo && t < Date.now() + 7 * 864e5) { this._u = t; lsSet(this._k, String(t)); } },
};
// registros e eventos ainda não enviados, no aparelho (IndexedDB), por conta
const BancoPlano = {
  _db: null,
  abrir() {
    if (!this._db) this._db = new Promise((ok, erro) => {
      const r = indexedDB.open("estudos-plano", 1);
      r.onupgradeneeded = () => ["registros", "fila"].forEach((s) => { if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); });
      r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error);
    }).catch((e) => { this._db = null; throw e; });
    return this._db;
  },
  async todos(loja) {
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const st = db.transaction(loja).objectStore(loja), ks = st.getAllKeys(), vs = st.getAll();
      vs.onsuccess = () => ok(ks.result.map((k, i) => [k, vs.result[i]]));
      vs.onerror = () => erro(vs.error);
    });
  },
  // pares [[chave, valor]]; valor undefined apaga; limpar: esvazia a loja antes
  async gravar(loja, pares, limpar = false) {
    if (!pares.length && !limpar) return;
    const db = await this.abrir();
    return new Promise((ok, erro) => {
      const t = db.transaction(loja, "readwrite"), st = t.objectStore(loja);
      if (limpar) st.clear();
      pares.forEach(([k, v]) => (v === undefined ? st.delete(k) : st.put(v, k)));
      t.oncomplete = () => ok(); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error);
    });
  },
};
const LEGADO = "0legado";            // "aparelho" dos eventos vindos do documento das versões anteriores
const TAM_DOC = 700 * 1024;          // documento de eventos cheio: o próximo do dia ganha sufixo (_2, _3…)

const Sync = {
  status: "local", user: null, erro: "", pendente: false,
  _ouvintes: new Set(), _fb: null, _db: null, _auth: null, _unsubs: [],
  _aoReceber: null, _obterLocal: null,
  _uid: null, _conta: false, _mapa: new Map(), _fila: new Map(), _voando: new Set(),
  _pronto: false, _eventosOk: false, _legadoOk: false, _semBase: false,
  _ger: 0, _ultimo: null, _anterior: null, _falha: "", _tEnvio: null, _tEntrega: null, _tBase: null,
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _emit() { const s = { status: this.status, user: this.user, erro: this.erro, pendente: this.pendente };
    this._ouvintes.forEach((f) => f(s)); },
  _set(o) { Object.assign(this, o); this._emit(); },
  // a nuvem já foi lida nesta sessão (antes disso, decisões automáticas que dependem dela esperam)
  emDia() { return this.user ? this._pronto : this.status === "local" || this.status === "deslogado"; },
  _atualizarStatus() {
    if (!this.user) return;
    const pend = this._fila.size > 0;
    this._set({ pendente: pend, status: this._falha ? "erro" : !navigator.onLine ? "offline" : pend ? "enviando" : this._pronto ? "sincronizado" : "sincronizando",
      erro: this._falha || this.erro });
  },
  _ref(...p) { return this._fb.doc(this._db, "usuarios", this._uid, ...p); },
  _chaveBase() { return "estudos:base:" + (this._uid || ""); },

  async iniciar({ aoReceber, obterLocal }) {
    this._aoReceber = aoReceber; this._obterLocal = obterLocal;
    const conf = window.FIREBASE_CONFIG;
    if (!conf || !conf.apiKey) { this._set({ status: "local" }); return; }
    this._set({ status: "conectando" });
    try {
      const [app, auth, fs] = await Promise.all([import(FB_URL("app")), import(FB_URL("auth")), import(FB_URL("firestore"))]);
      this._fb = { ...app, ...auth, ...fs };
      const fbApp = app.initializeApp(conf);
      this._db = fs.initializeFirestore(fbApp, {
        localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
      this._auth = auth.getAuth(fbApp);
      auth.onAuthStateChanged(this._auth, (u) => this._aoLogar(u));
      window.addEventListener("online", () => { this._falha = ""; this._agendarEnvio(0); this._atualizarStatus(); });
      window.addEventListener("pagehide", () => this._salvarBase(true));
    } catch (e) {
      this._set({ status: "indisponivel", erro: "Não foi possível carregar o Firebase. Abra o app uma vez com internet." });
    }
  },

  async _aoLogar(u) {
    this._unsubs.forEach((f) => { try { f(); } catch {} }); this._unsubs = [];
    this._salvarBase(true);
    Object.assign(this, { _conta: false, _pronto: false, _eventosOk: false, _legadoOk: false, _falha: "", _ultimo: null, _anterior: null });
    if (!u) { this._uid = null; this._set({ user: null, status: "deslogado", pendente: false }); return; }
    const uid = u.uid;
    this._uid = uid;
    this._set({ user: { uid, email: u.email || "", nome: u.displayName || "" }, status: "sincronizando", erro: "" });
    try { await this._abrirConta(uid); }
    catch { this._mapa = new Map(); this._fila = new Map(); this._voando = new Set(); lsSet("estudos:plano-cursor:" + uid, "0"); }   // sem IndexedDB: só na memória (lê tudo a cada abertura)
    if (this._uid !== uid) return;                       // saiu da conta enquanto lia o aparelho
    // o que mudou aqui sem sincronizar (sem login, ou numa versão anterior) vira evento agora
    const local = paraNuvem(this._obterLocal());
    let base = null; try { base = JSON.parse(lsGet(this._chaveBase()) || "null"); } catch {}
    this._semBase = !base;
    this._ultimo = local; this._anterior = local; this._conta = true;
    if (base) this._registrar(eventosDe(base, local));
    this._salvarBase(true);
    this._ouvirEventos(uid); this._ouvirLegado(uid);
    this._agendarEnvio(0);
    this._atualizarStatus();
  },
  // registros e fila desta conta (outra conta no mesmo aparelho começa do zero)
  async _abrirConta(uid) {
    const kConta = "estudos:plano-conta";
    if (lsGet(kConta) !== uid) {
      await Promise.all([BancoPlano.gravar("registros", [], true), BancoPlano.gravar("fila", [], true)]);
      lsSet("estudos:plano-cursor:" + uid, "0"); lsSet("estudos:plano-tam", "{}"); lsSet(kConta, uid);
    }
    const [regs, fila] = await Promise.all([BancoPlano.todos("registros"), BancoPlano.todos("fila")]);
    this._mapa = new Map(regs); this._fila = new Map(fila); this._voando = new Set();
    let maior = 0; this._mapa.forEach((r) => { if (r.t > maior) maior = r.t; }); Relogio.ver(maior);
    if (!this._mapa.size) lsSet("estudos:plano-cursor:" + uid, "0");   // aparelho sem os dados: lê tudo
  },

  // aplica eventos novos daqui; t e a fixos só para os eventos do documento antigo
  _registrar(ops, t, a) {
    if (!ops.length || !this._conta) return 0;
    const legado = a === LEGADO;
    t = t ?? Relogio.agora(); a = a ?? idAparelho();
    const regs = [], fila = [];
    let n = 0;
    const docs = this._docs();
    ops.forEach(([p, v]) => {
      const k = chaveDe(p), vj = v === undefined ? undefined : JSON.stringify(v), r = this._mapa.get(k);
      if (r ? r.v === vj : vj === undefined) return;          // nada muda (ou apagar o que nunca existiu)
      if (!vence({ t, a }, r)) return;                         // já há valor mais novo (só no documento antigo)
      const reg = { t, a, ...(vj !== undefined ? { v: vj } : {}) };
      const ev = { p: k, t, ...(vj !== undefined ? { v: vj } : {}), ...(legado ? { a } : {}) };
      this._mapa.set(k, reg); regs.push([k, reg]);
      const eid = t.toString(36) + "_" + (n++).toString(36) + (legado ? "l" : "");
      const item = { doc: docs.para(ev), ev };
      this._fila.set(eid, item); fila.push([eid, item]);
    });
    docs.salvar();
    if (regs.length) {
      BancoPlano.gravar("registros", regs).catch(() => {});
      BancoPlano.gravar("fila", fila).catch(() => {});
      this._agendarEnvio();
      this._atualizarStatus();
    }
    return regs.length;
  },
  // documento do dia deste aparelho; quando passa do tamanho seguro, o próximo do dia (_2, _3…)
  _docs() {
    const hoje = idAparelho() + "_" + diaDeEstudo(Date.now());
    let tam = {}; try { tam = JSON.parse(lsGet("estudos:plano-tam") || "{}"); } catch {}
    Object.keys(tam).forEach((k) => { if (k !== hoje && !k.startsWith(hoje + "_")) delete tam[k]; });
    return {
      para(ev) {
        const b = JSON.stringify(ev).length + 40;
        let id = hoje, i = 1;
        while ((tam[id] || 0) > 0 && (tam[id] || 0) + b > TAM_DOC) id = hoje + "_" + (++i);
        tam[id] = (tam[id] || 0) + b;
        return id;
      },
      salvar() { lsSet("estudos:plano-tam", JSON.stringify(tam)); },
    };
  },
  _agendarEnvio(ms = 600) { clearTimeout(this._tEnvio); this._tEnvio = setTimeout(() => this._despachar(), ms); },
  // manda a fila (um documento por gravação); cada evento sai da fila quando o servidor confirma
  _despachar() {
    if (!this._fb || !this.user || !this._conta) return;
    const uid = this._uid, porDoc = new Map();
    this._fila.forEach((it, eid) => { if (!this._voando.has(eid)) (porDoc.get(it.doc) || porDoc.set(it.doc, []).get(it.doc)).push([eid, it.ev]); });
    const F = this._fb;
    porDoc.forEach((lista, docId) => {
      for (let i = 0; i < lista.length; i += 2000) {
        const parte = lista.slice(i, i + 2000), ev = {};
        parte.forEach(([eid, e]) => { ev[eid] = e; this._voando.add(eid); });
        F.setDoc(this._ref("plano_eventos", docId), { a: idAparelho(), ev, atualizadoEm: F.serverTimestamp() }, { merge: true })
          .then(() => {
            if (this._uid !== uid) return;
            parte.forEach(([eid]) => { this._fila.delete(eid); this._voando.delete(eid); });
            BancoPlano.gravar("fila", parte.map(([eid]) => [eid, undefined])).catch(() => {});
            if (this._falha && !this._voando.size) this._falha = "";
            this._atualizarStatus();
          })
          .catch((e) => {
            parte.forEach(([eid]) => this._voando.delete(eid));
            this._falha = e.code || e.message || String(e); this._atualizarStatus();
            this._agendarEnvio(30e3);                     // tenta de novo (cota do dia, rede instável)
          });
      }
    });
  },

  // eventos de todos os aparelhos: só os documentos atualizados depois do último visto (o plano gratuito conta
  // leituras por documento); o cursor avança só depois que o recebido está gravado no aparelho
  _ouvirEventos(uid) {
    const F = this._fb, k = "estudos:plano-cursor:" + uid;
    const q = F.query(F.collection(this._db, "usuarios", uid, "plano_eventos"),
      F.where("atualizadoEm", ">", F.Timestamp.fromMillis(Number(lsGet(k) || 0))));
    this._unsubs.push(F.onSnapshot(q, { includeMetadataChanges: true }, (snap) => {
      if (this._uid !== uid) return;
      let max = 0; const regs = [];
      snap.docChanges().forEach((ch) => {
        if (ch.type === "removed") return;
        const d = ch.doc.data({ serverTimestamps: "estimate" }) || {};
        Object.values(d.ev || {}).forEach((e) => {
          if (!e || typeof e.p !== "string" || typeof e.t !== "number") return;
          const reg = { t: e.t, a: e.a || d.a || "", ...(typeof e.v === "string" ? { v: e.v } : {}) };
          Relogio.ver(e.t);
          const r = this._mapa.get(e.p);
          if (r && r.t === reg.t && r.a === reg.a) return;
          if (vence(reg, r)) { this._mapa.set(e.p, reg); regs.push([e.p, reg]); }
        });
        if (!ch.doc.metadata.hasPendingWrites && d.atualizadoEm && d.atualizadoEm.toMillis) max = Math.max(max, d.atualizadoEm.toMillis());
      });
      const servidor = !snap.metadata || !snap.metadata.fromCache;
      BancoPlano.gravar("registros", regs).then(() => {
        if (max) lsSet(k, String(Math.max(Number(lsGet(k) || 0), max - 60e3)));
      }).catch(() => {});
      if (regs.length && this._pronto) this._agendarEntrega();
      if (servidor && !this._eventosOk) { this._eventosOk = true; this._talvezPronto(); }
    }, (e) => { this._falha = e.code || String(e); this._atualizarStatus(); }));
  },
  // documento das versões anteriores: o que mudou nele desde a última cópia incorporada vira eventos com o
  // horário da gravação dele (a cópia fica na nuvem, então só o primeiro aparelho a ver cada mudança a incorpora)
  _ouvirLegado(uid) {
    const F = this._fb;
    this._unsubs.push(F.onSnapshot(this._ref("estado", "app"), { includeMetadataChanges: true }, (snap) => {
      if (this._uid !== uid || (snap.metadata && snap.metadata.fromCache)) return;
      this._processarLegado(snap.exists() ? snap.data() : null, uid)
        .catch(() => {})
        .then(() => { if (this._uid === uid && !this._legadoOk) { this._legadoOk = true; this._talvezPronto(); } });
    }, () => { if (!this._legadoOk) { this._legadoOk = true; this._talvezPronto(); } }));
  },
  async _processarLegado(L, uid) {
    if (!L) return;
    const F = this._fb, tL = Number(L.atualizadoEm) || 1, mref = this._ref("plano_meta", "legado");
    const s = await F.getDoc(mref), m = s.exists() ? s.data() : null;
    if (this._uid !== uid || (m && m.t >= tL)) return;
    let M = VAZIO_NUVEM;
    if (m && m.copia) try { M = { ...VAZIO_NUVEM, ...JSON.parse(m.copia) }; } catch {}
    const Lc = { ...VAZIO_NUVEM, ...L }; delete Lc.atualizadoEm;
    Relogio.ver(tL);
    if (this._registrar(eventosDe(M, Lc), tL, LEGADO) && this._pronto) this._agendarEntrega();
    this._despachar();                                   // os eventos saem antes da cópia (o Firestore mantém a ordem)
    await F.setDoc(mref, { copia: JSON.stringify(Lc), t: tL });
  },
  // primeira leitura completa da nuvem nesta sessão
  _talvezPronto() {
    if (this._pronto || !this._eventosOk || !this._legadoOk || !this._conta) return;
    this._pronto = true;
    const local = paraNuvem(this._obterLocal());
    const vivos = [...this._mapa.values()].some((r) => r.v !== undefined);
    if (!vivos) this._registrar(eventosDe(VAZIO_NUVEM, local));          // conta nova: este aparelho é o ponto de partida
    else if (this._semBase) {
      // aparelho entrando numa conta que já tem progresso
      const nuvem = paraNuvem(daNuvem(materializar(this._mapa)));
      if (!igual(paraNuvem(daNuvem(local)), nuvem) && !window.confirm(
        "Esta conta já tem progresso salvo na nuvem.\n\nOK: usar o progresso da nuvem neste aparelho.\n" +
        "Cancelar: substituir a nuvem pelo progresso deste aparelho.")) this._registrar(eventosDe(nuvem, local));
    }
    this._semBase = false;
    this._entregar();
  },
  _agendarEntrega(ms = 250) { clearTimeout(this._tEntrega); this._tEntrega = setTimeout(() => this._entregar(), ms); },
  // estado montado dos eventos → app (a geração marca o que o app recebeu daqui; ver enviar)
  _entregar() {
    clearTimeout(this._tEntrega);
    if (!this._pronto || !this._conta) return;
    const est = daNuvem(materializar(this._mapa)), n = paraNuvem(est);
    if (igual(n, paraNuvem(this._obterLocal()))) { this._ultimo = n; this._anterior = n; }
    else { this._ger++; this._ultimo = n; this._aoReceber(est, this._ger); }
    this._salvarBase();
    this._atualizarStatus();
  },
  // alteração feita no app → eventos. ger: geração do último estado entregue que o app já tinha ao mudar. Um
  // estado de antes da última entrega (efeito atrasado) leva só o que mudou nele, e o app recebe tudo de novo.
  enviar(estado, ger = this._ger) {
    if (!this._conta) return;          // sem conta ainda: a diferença vai pela base no próximo login
    const n = paraNuvem(estado);
    let ops;
    if (ger === this._ger) { ops = eventosDe(this._ultimo, n); this._ultimo = n; }
    else { ops = eventosDe(this._anterior, n); this._agendarEntrega(0); }
    this._anterior = n;
    this._registrar(ops);
    this._salvarBase();
  },
  // último estado cujas mudanças já viraram eventos: base para o que mudar sem sincronização
  _salvarBase(agora = false) {
    clearTimeout(this._tBase);
    const f = () => { if (this._uid && this._conta && this._anterior) lsSet(this._chaveBase(), JSON.stringify(this._anterior)); };
    if (agora) f(); else this._tBase = setTimeout(f, 1000);
  },

  async entrarGoogle() {
    const F = this._fb; if (!F) return;
    try { await F.signInWithPopup(this._auth, new F.GoogleAuthProvider()); }
    catch (e) { this._set({ erro: traduzErro(e) }); }
  },
  async entrarEmail(email, senha, criar) {
    const F = this._fb; if (!F) return;
    try {
      if (criar) await F.createUserWithEmailAndPassword(this._auth, email, senha);
      else await F.signInWithEmailAndPassword(this._auth, email, senha);
    } catch (e) { this._set({ erro: traduzErro(e) }); }
  },
  async sair() { if (this._auth) await this._fb.signOut(this._auth); },
};
function traduzErro(e) {
  const c = e && e.code || "";
  const m = {
    "auth/popup-blocked": "O navegador bloqueou a janela de login. Permita pop-ups ou use e-mail e senha.",
    "auth/popup-closed-by-user": "Janela de login fechada antes de concluir.",
    "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).",
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Conta não encontrada. Use \"Criar conta\".",
    "auth/email-already-in-use": "Já existe conta com este e-mail. Use \"Entrar\".",
    "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
    "auth/network-request-failed": "Sem conexão. O login precisa de internet uma única vez.",
    "auth/operation-not-allowed": "Este método de login não está ativado no Firebase.",
  };
  return m[c] || (c ? `Erro: ${c}` : "Erro desconhecido.");
}
function useSync() {
  const [s, setS] = useState({ status: Sync.status, user: Sync.user, erro: Sync.erro, pendente: Sync.pendente });
  useEffect(() => Sync.on(setS), []);
  useEffect(() => {
    const f = () => Sync._atualizarStatus();
    window.addEventListener("online", f); window.addEventListener("offline", f);
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); };
  }, []);
  return s;
}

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

/* ============================================================
   ATUALIZAÇÃO — service worker + version.json
   ============================================================ */
const Atualizador = {
  reg: null, esperando: null, _ouvintes: new Set(),
  on(fn) { this._ouvintes.add(fn); return () => this._ouvintes.delete(fn); },
  _emit() { this._ouvintes.forEach((f) => f(!!this.esperando)); },
  async registrar() {
    if (!("serviceWorker" in navigator)) return;
    try {
      this.reg = await navigator.serviceWorker.register("./sw.js");
      const vigiar = (w) => w && w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) { this.esperando = w; this._emit(); }
      });
      if (this.reg.waiting && navigator.serviceWorker.controller) { this.esperando = this.reg.waiting; this._emit(); }
      this.reg.addEventListener("updatefound", () => vigiar(this.reg.installing));
      let recarregou = false;
      const tinhaVersao = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if ((tinhaVersao || this.pediu) && !recarregou) { recarregou = true; location.reload(); } });
      setInterval(() => this.reg && this.reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch {}
  },
  aplicar() { if (this.esperando) { this.pediu = true; this.esperando.postMessage("PULAR_ESPERA"); } },
  async verificar() {
    let remota = null;
    try { remota = await (await fetch("./version.json?t=" + Date.now(), { cache: "no-store" })).json(); } catch {}
    try { if (this.reg) await this.reg.update(); } catch {}
    return remota;
  },
};
function useAtualizacao() {
  const [tem, setTem] = useState(!!Atualizador.esperando);
  useEffect(() => Atualizador.on(setTem), []);
  return tem;
}

// data de hoje (São Paulo) que se atualiza sozinha: ao voltar para o app e a cada minuto
function useHoje() {
  const [h, setH] = useState(hojeISO);
  useEffect(() => {
    const f = () => setH(hojeISO());
    const t = setInterval(f, 60 * 1000);
    document.addEventListener("visibilitychange", f);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", f); };
  }, []);
  return h;
}
const paraRegistro = (i) => ({ id: i.id, tipo: i.tipo, tema: i.tema, rotulo: i.rotulo, peso: i.peso, semana: i.semana });
// baixa um arquivo de texto (backup, CSV); em navegador que não permite, não faz nada
function baixar(nome, texto) {
  try { const b = new Blob([texto], { type: "text/plain;charset=utf-8" }); const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = nome; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000); } catch {}
}

/* ============================================================ */
function App() {
  const [pronto, setPronto] = useState(false);
  const [blocos, setBlocos] = useState([]);
  const [bonus, setBonus] = useState([]);
  const [cfg, setCfg] = useState(DEFAULT_CFG);
  const [registro, setRegistro] = useState({});
  const [adiados, setAdiados] = useState({});
  const [excluidos, setExcluidos] = useState({});
  const [anki, setAnki] = useState({});
  const [bonusAdiado, setBonusAdiado] = useState({});
  const [escala, setEscala] = useState({});        // marcas da escala por dia e meses com escala lançada
  const [questoes, setQuestoes] = useState({});    // registro de questões: id → { em, blocoId, tema, area, banca, feitas, acertos }
  const [curso, setCurso] = useState(null);        // curso importado (null = MEDCURSO 2026, do código)
  const [ger, setGer] = useState(0);               // geração do estado recebido da sincronização (ver Sync.enviar)
  const [aba, setAba] = useState("semana");
  // botão + some ao rolar para baixo e volta ao rolar para cima (2.9.3): não fica por cima do texto que se está lendo
  const [fabOculto, setFabOculto] = useState(false);
  useEffect(() => {
    let y0 = window.scrollY;
    const f = () => { const y = window.scrollY; if (y < 80 || y < y0 - 6) setFabOculto(false); else if (y > y0 + 6) setFabOculto(true); y0 = y; };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);
  const hoje = useHoje();
  const segAtual = sabado(hoje);

  const sync = useSync();
  const temAtualizacao = useAtualizacao();
  const atual = useRef(null);
  const ankiRef = useRef({});   // contagens por aula em uso (Anki ou flashcards do app), para os callbacks
  atual.current = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };

  const aplicarEstado = useCallback((d, g) => {
    if (g !== undefined) setGer(g);
    ativarCurso(d.curso || null);
    setCurso(d.curso || null);
    setCfg(d.cfg); setBlocos(d.blocos); setBonus(d.bonus);
    setRegistro(d.registro); setAdiados(d.adiados); setExcluidos(d.excluidos); setAnki(d.anki || {});
    setBonusAdiado(d.bonusAdiado || {}); setEscala(d.escala || {}); setQuestoes(d.questoes || {});
  }, []);

  useEffect(() => {
    (async () => {
      const d = await load(KEY, null);
      const c = { ...DEFAULT_CFG, ...(d?.cfg || {}) };
      // data de prova nunca editada (ainda a provisória antiga): passa para a provisória da Unifesp
      if (c.provisorio && c.dataProva === "2027-10-24") { c.dataProva = DEFAULT_CFG.dataProva; c.nomeProva = DEFAULT_CFG.nomeProva; }
      const cur = lerCurso(d?.curso); ativarCurso(cur);
      setCurso(cur); setCfg(c);
      setBlocos(d?.blocos?.length ? d.blocos : seed(c, hoje));
      setBonus(d?.bonus?.length ? d.bonus : seedBonus());
      setRegistro(d?.registro || {}); setAdiados(d?.adiados || {}); setExcluidos(d?.excluidos || {}); setAnki(d?.anki || {}); setBonusAdiado(d?.bonusAdiado || {});
      setEscala(d?.escala || {}); setQuestoes(d?.questoes || {});
      setPronto(true);
    })();
    Atualizador.registrar();
  }, []);
  useEffect(() => {
    if (!pronto) return;
    Sync.iniciar({ aoReceber: aplicarEstado, obterLocal: () => atual.current });
  }, [pronto]);
  useEffect(() => {
    if (!pronto) return;
    const est = { blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso };
    save(KEY, est);
    Sync.enviar(est, ger);
  }, [blocos, bonus, cfg, registro, adiados, excluidos, anki, bonusAdiado, escala, questoes, curso, ger, pronto]);
  // o cronograma ativo (variáveis do módulo) acompanha o curso do estado antes de qualquer cálculo do plano
  const cursoAtivo = useMemo(() => ativarCurso(curso), [curso]);

  // Fechar a semana e montar a nova são decisões automáticas: com login, esperam a primeira leitura da nuvem
  // (senão um aparelho que ficou dias fechado fecharia a semana com marcações que outro já sincronizou).
  // Sem internet, ou se a nuvem demorar mais de 15 s, seguem com o que há no aparelho.
  const [esperaVencida, setEsperaVencida] = useState(false);
  useEffect(() => { const id = setTimeout(() => setEsperaVencida(true), 15000); return () => clearTimeout(id); }, []);
  const nuvemPronta = !sync.user || sync.status === "offline" || esperaVencida || Sync.emDia();
  useEffect(() => {
    if (!pronto || !nuvemPronta) return;
    const abertas = Object.keys(registro).filter((k) => k < segAtual && !registro[k].fechada);
    if (!abertas.length) return;
    const nAd = { ...adiados }, nReg = { ...registro };
    abertas.forEach((k) => {
      const faltam = registro[k].planejados.filter((p) => !registro[k].feitos.includes(p.id));
      faltam.forEach((p) => { nAd[p.id] = (nAd[p.id] || 0) + 1; });
      nReg[k] = { ...registro[k], fechada: true, revisar: faltam.length > 0 };
    });
    setAdiados(nAd); setRegistro(nReg);
  }, [pronto, nuvemPronta, segAtual, registro, adiados]);

  const fora = useMemo(() => new Set(excluidos[segAtual] || []), [excluidos, segAtual]);
  const regAtual = registro[segAtual];
  const jaFeito = useMemo(() => {
    const f = new Set(regAtual ? regAtual.feitos : []), l = regAtual ? regAtual.planejados.filter((p) => f.has(p.id)) : [];
    return { pontos: l.reduce((a, p) => a + (p.peso || 0), 0), nRev: l.filter((p) => p.tipo === "revisao").length,
      nBns: l.filter((p) => p.tipo === "bonus").length, ...tempoFeito(regAtual, cfg, hoje) };
  }, [regAtual, cfg.minPorPonto, hoje]);
  const manterSet = useMemo(() => new Set((regAtual && regAtual.manter) || []), [regAtual]);
  // roteiros dos rodízios: a cópia guardada (ou a reserva embutida) já na abertura; o arquivo do repositório é buscado ao
  // abrir, ao voltar ao app (no máximo a cada 10 min) e quando a rede volta
  const [roteiros, setRoteiros] = useState(roteirosGuardados);
  // os cálculos de minutos passam a usar estes roteiros (o tempo livre do campo estudo); a assinatura entra nas
  // dependências do plano, do plano do dia e do motor de cartões, que se refazem quando chega um roteiro com tempo novo
  const assinRoteiros = useMemo(() => definirRoteirosVigentes(roteiros.lista), [roteiros]);
  useEffect(() => {
    let vivo = true, ultima = 0;
    const buscar = async () => {
      if (Date.now() - ultima < 10 * 60e3) return; ultima = Date.now();
      const r = await buscarRoteiros();
      if (!vivo || !r) return;
      setRoteiros((atual) => (r.erro ? { ...atual, erro: r.erro } : r));
    };
    buscar();
    const aoVoltar = () => { if (document.visibilityState === "visible") buscar(); };
    const aoReconectar = () => { ultima = 0; buscar(); };
    document.addEventListener("visibilitychange", aoVoltar); window.addEventListener("online", aoReconectar);
    return () => { vivo = false; document.removeEventListener("visibilitychange", aoVoltar); window.removeEventListener("online", aoReconectar); };
  }, []);

  const plano = useMemo(() => construir(blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala),
    [blocos, bonus, cfg, hoje, adiados, fora, bonusAdiado, jaFeito, manterSet, escala, cursoAtivo, assinRoteiros]);
  const sem0 = plano.semanas[0];
  // Flashcards no app: abrem do armazenamento do aparelho; o agendamento acompanha retenção, prova, internato e escala
  const vCartoes = useCartoes();
  useEffect(() => { Cartoes.iniciar(); }, []);
  useEffect(() => { Cartoes.definirContexto(cfg, escala); }, [cfg, escala, assinRoteiros]);
  const cartoesAtivos = cfgCartoes(cfg).ativo && Cartoes.pronto;
  // baralhos do app (para a associação aula → baralho); só muda quando a lista de baralhos muda
  const assinaturaBaralhos = useMemo(() => (cartoesAtivos
    ? [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada).map((n) => n.baralho))].sort().join("\n") : ""), [cartoesAtivos, vCartoes]);
  const baralhosApp = useMemo(() => (assinaturaBaralhos ? assinaturaBaralhos.split("\n") : []), [assinaturaBaralhos]);
  // baralhos novos dos lotes do Claude: associação automática às aulas, uma vez para cada conjunto de baralhos (vale também
  // para lotes importados antes da 2.6 e para quem não tinha cards antigos no app); só acrescenta, nunca tira
  useEffect(() => {
    if (!pronto || !nuvemPronta || !cartoesAtivos) return;
    const decks = [...new Set([...Cartoes.notas.values()].filter((n) => !n.apagada && String(n.origem || "").startsWith("lote:")).map((n) => n.baralho))].sort();
    if (!decks.length) return;
    // (a assinatura inclui o mapa: um slug novo no mapa refaz a associação uma vez, mesmo com os baralhos já importados)
    const assin = "v3:" + fnv(decks.join("\n") + "\n" + JSON.stringify(AULAS_DOS_LOTES)).toString(36);
    if (cfgCartoes(cfg).lotesAssociados === assin) return;
    setCfg((c) => ({ ...c, ankiMapa: remapearBaralhos(c.ankiMapa || {}, blocos, baralhosDoApp(), slugsDosBaralhos()), cartoes: { ...cfgCartoes(c), lotesAssociados: assin } }));
  }, [pronto, nuvemPronta, cartoesAtivos, assinaturaBaralhos]);
  const mapaEfetivo = useMemo(() => {
    const m = cfg.ankiMapa || {};
    if (!cartoesAtivos || Object.values(m).some((l) => (l || []).length)) return m;
    return associarBaralhos(blocos, baralhosApp, slugsDosBaralhos());
  }, [cfg.ankiMapa, cartoesAtivos, blocos, baralhosApp]);
  // ordem dos cartões novos: aulas assistidas há pouco primeiro (datas das aulas + associação aula → baralhos)
  useEffect(() => { Cartoes.definirAulas(blocos, mapaEfetivo); }, [blocos, mapaEfetivo]);
  // contagens por aula no mesmo formato da leitura do Anki (marcação automática das revisões do plano)
  const ankiEfetivo = useMemo(() => (cartoesAtivos ? Cartoes.porAula(mapaEfetivo, segAtual) : anki),
    [cartoesAtivos, vCartoes, mapaEfetivo, segAtual, anki, hoje]);
  ankiRef.current = ankiEfetivo;
  // reserva do dia: cartões que não pertencem às revisões planejadas nesta semana (essas já contam como itens)
  const reservaCartoes = useMemo(() => {
    if (!cartoesAtivos) return null;
    const cobertos = new Set();
    (regAtual ? regAtual.planejados : (sem0 ? sem0.itens : [])).forEach((p) => {
      if (p.tipo === "revisao") (mapaEfetivo[p.blocoId || String(p.id).split(":")[0]] || []).forEach((d) => cobertos.add(d)); });
    return Cartoes.previsaoMinutos(hoje, 7, (c) => !cobertos.has(c.nota.baralho));
  }, [cartoesAtivos, vCartoes, regAtual, sem0, mapaEfetivo, hoje]);
  const dias = useMemo(() => planoDosDias(sem0, cfg, escala, hoje, regAtual), [sem0, cfg, escala, hoje, regAtual, assinRoteiros]);
  // tempo diário de flashcards fora das revisões do plano, descontado da meta da semana: a média prevista para os
  // próximos 7 dias (múltiplo de 5 min), revista uma vez por semana, para a meta não mudar a cada resposta
  useEffect(() => {
    if (!pronto || !nuvemPronta || !cartoesAtivos || !reservaCartoes) return;
    const cc = cfgCartoes(cfg);
    if (cc.flashSemana === segAtual && cc.minutosForaDoPlano !== undefined) return;
    const media = Object.values(reservaCartoes).reduce((s, x) => s + x, 0) / 7, v = Math.round(media / 5) * 5;
    setCfg((c) => ({ ...c, cartoes: { ...cfgCartoes(c), minutosForaDoPlano: v, flashSemana: segAtual } }));
  }, [pronto, nuvemPronta, cartoesAtivos, reservaCartoes, segAtual]);
  const [estudo, setEstudo] = useState(null), [editando, setEditando] = useState(undefined);
  // baralhos sugeridos no editor de cartões: as aulas de hoje e da semana (baralho associado à aula ou área::tema)
  const sugestoesCartao = useMemo(() => {
    const vistos = new Set(), out = [];
    const add = (it) => {
      if (!it || !it.blocoId || it.tipo === "bonus" || vistos.has(it.blocoId)) return;
      vistos.add(it.blocoId);
      const deck = (mapaEfetivo[it.blocoId] || [])[0] || `${NOME_AREA[it.area] || "Geral"}::${it.tema}`;
      if (!out.some((x) => x.baralho === deck)) out.push({ rotulo: it.tema, baralho: deck });
    };
    const deHoje = (dias.find((d) => d.data === hoje) || {}).itens || [];
    const itensSem = sem0 ? sem0.itens : [];
    deHoje.forEach(add); itensSem.filter((i) => i.tipo === "aula").forEach(add); itensSem.forEach(add);
    return out.slice(0, 6);
  }, [dias, sem0, mapaEfetivo, hoje]);
  const estudar = useCallback((filtro, titulo) => setEstudo({ filtro, titulo }), []);

  // O registro da semana acompanha o plano: entra o que passou a caber, sai o que não está mais na semana
  // (o que já foi feito fica). Só depois que a virada terminou de fechar semanas e avançar o extensivo.
  const disputa = useRef({ ids: "", em: 0, ate: 0, n: 0 });
  const viradaPronta = !Object.keys(registro).some((k) => k < segAtual && !registro[k].fechada)
    && (!cfg.semanaBaseSeg || cfg.semanaBaseSeg >= segAtual);
  // com os flashcards do app, a semana nova só abre depois de revisto o tempo deles (senão a meta inicial mudaria logo)
  // (o motor de cartões sempre fica pronto, mesmo sem armazenamento; aí a previsão é zero e a semana abre do mesmo jeito)
  const flashEmDia = !cfgCartoes(cfg).ativo || cfgCartoes(cfg).flashSemana === segAtual;
  useEffect(() => {
    if (!pronto || !sem0 || !viradaPronta || !nuvemPronta) return;
    const s = registro[segAtual];
    if (!s) {
      if (!flashEmDia) return;
      // meta0: a meta como estava no começo da semana, para comparar com a final se ela mudar (escala, manter...)
      const planejados = sem0.itens.map(paraRegistro);
      setRegistro((r) => ({ ...r, [segAtual]: { planejados, feitos: [], fechada: false, auto: {}, manual: {}, dia: {},
        meta0: planejados.reduce((a, p) => a + (p.peso || 0), 0) } }));
      return;
    }
    const feitos = new Set(s.feitos), noPlano = new Set(sem0.itens.map((i) => i.id));
    let manter = s.planejados.filter((p) => feitos.has(p.id) || noPlano.has(p.id));
    // Um aparelho ainda na versão anterior devolve o que esta tira, sem parar. Só quando as mesmas remoções
    // voltam 3 vezes em 2 minutos (uma volta isolada é só a nuvem chegando atrasada) o app para de disputar
    // por 10 minutos, até o outro aparelho atualizar.
    const tirar = s.planejados.filter((p) => !manter.includes(p)).map((p) => p.id).sort().join();
    if (tirar) {
      const g = disputa.current, agora = Date.now();
      if (agora < g.ate) manter = s.planejados;
      else {
        if (tirar === g.ids && agora - g.em < 120000) g.n++; else { g.ids = tirar; g.em = agora; g.n = 1; }
        if (g.n > 3) { g.ate = agora + 10 * 60000; manter = s.planejados; }
      }
    }
    const tem = new Set(manter.map((p) => p.id));
    const novas = sem0.itens.filter((i) => !tem.has(i.id)).map(paraRegistro);
    if (!novas.length && manter.length === s.planejados.length) return;
    setRegistro((r) => ({ ...r, [segAtual]: { ...r[segAtual], planejados: [...manter, ...novas] } }));
  }, [pronto, sem0, registro, segAtual, viradaPronta, nuvemPronta, flashEmDia]);

  // origem: "manual" (toque do usuário) ou "auto" (leitura do Anki)
  const concluir = useCallback((item, origem = "manual") => {
    setRegistro((r) => {
      const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
      const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) };
      if (item.tipo === "revisao") {
        if (origem === "auto") { auto[item.id] = Date.now(); delete manual[item.id]; }
        else { manual[item.id] = { v: true }; delete auto[item.id]; }
      }
      if (s.feitos.includes(item.id)) return { ...r, [segAtual]: { ...s, auto, manual } };
      // marcar também degraus anteriores da mesma aula que estejam no checklist
      const antes = item.blocoId ? s.planejados
        .filter((p) => String(p.id).startsWith(item.blocoId + ":")
          && Number(String(p.id).split(":")[1]) < item.etapaItem && !s.feitos.includes(p.id))
        .map((p) => p.id) : [];
      // dia em que cada item foi feito: o plano de hoje desconta o que você já fez hoje
      const dia = { ...(s.dia || {}) }; [...antes, item.id].forEach((id) => { dia[id] = hoje; });
      return { ...r, [segAtual]: { ...s, auto, manual, dia, feitos: [...s.feitos, ...antes, item.id] } };
    });
    setAdiados((a) => { if (!a[item.id]) return a; const n = { ...a }; delete n[item.id]; return n; });
    if (item.tipo === "bonus") setBonus((bs) => bs.map((x) => x.id === item.id ? { ...x, feito: true } : x));
    else setBlocos((bs) => bs.map((b) => (b.id === item.blocoId ? avancarBloco(b, item.etapaItem, hoje) : b)));
  }, [segAtual, hoje]);

  // parte de um item dividido entre dias (aula maior que o tempo do dia): guarda os minutos feitos hoje; o item só
  // conta como feito (e dá os pontos) quando a última parte é concluída
  const concluirParte = useCallback((item) => {
    setRegistro((r) => {
      const s = r[segAtual] || { planejados: [], feitos: [], fechada: false };
      if (s.feitos.includes(item.id)) return r;
      const parcial = { ...(s.parcial || {}) }, p = { ...(parcial[item.id] || {}) };
      p[hoje] = (Number(p[hoje]) || 0) + Math.max(0, Math.round(item.minutos || 0));
      parcial[item.id] = p;
      return { ...r, [segAtual]: { ...s, parcial } };
    });
  }, [segAtual, hoje]);
  const desfazerPartes = useCallback((item) => {
    setRegistro((r) => {
      const s = r[segAtual]; if (!s || !s.parcial || !s.parcial[item.id]) return r;
      const parcial = { ...s.parcial }; delete parcial[item.id];
      return { ...r, [segAtual]: { ...s, parcial } };
    });
  }, [segAtual]);

  // modo: "pendencia" devolve ao checklist da semana; "remover" tira a meta desta semana
  const desfazer = useCallback((entrada, modo, origem = "manual") => {
    setRegistro((r) => {
      const s = r[segAtual]; if (!s) return r;
      const [bid, et] = String(entrada.id).split(":");
      const feitos = s.feitos.filter((x) => x !== entrada.id
        && !(et !== undefined && String(x).split(":")[0] === bid && Number(String(x).split(":")[1]) > Number(et)));
      const planejados = modo === "remover" ? s.planejados.filter((p) => p.id !== entrada.id) : s.planejados;
      const manter = modo === "remover" && s.manter ? s.manter.filter((x) => x !== entrada.id) : s.manter;
      const auto = { ...(s.auto || {}) }, manual = { ...(s.manual || {}) }, dia = { ...(s.dia || {}) };
      delete auto[entrada.id];
      Object.keys(dia).forEach((x) => { if (!feitos.includes(x)) delete dia[x]; });
      if (entrada.tipo === "revisao") {
        // desmarcação manual vale até haver revisão nova no Anki daquele baralho
        const st = (ankiRef.current || {})[String(entrada.id).split(":")[0]];
        if (origem === "manual") manual[entrada.id] = { v: false, rev: st ? st.rev : 0 }; else delete manual[entrada.id];
      }
      return { ...r, [segAtual]: { ...s, feitos, planejados, auto, manual, dia, ...(manter ? { manter } : {}) } };
    });
    if (modo === "remover") setExcluidos((e) => ({ ...e, [segAtual]: [...(e[segAtual] || []), entrada.id] }));
    if (entrada.tipo === "bonus") setBonus((bs) => bs.map((x) => x.id === entrada.id ? { ...x, feito: false } : x));
    else {
      const [blocoId, e] = String(entrada.id).split(":");
      const et = Number(e);
      setBlocos((bs) => bs.map((b) => (b.id === blocoId ? voltarBloco(b, et) : b)));
    }
  }, [segAtual]);

  // Painel da virada: registra na semana que fechou o que foi feito e ficou sem marcar.
  // Desfaz o adiamento que o fechamento aplicou e avança o tema com a data do último dia daquela semana.
  const pendentesDaVirada = useMemo(() => {
    const anterior = addDays(segAtual, -7);
    const k = Object.keys(registro).sort().find((x) => {
      const r = registro[x];
      // semanas fechadas antes desta versão (sem a marca) só entram se forem a imediatamente anterior
      return x < segAtual && r.fechada && (r.revisar === true || (r.revisar === undefined && x === anterior));
    });
    if (!k) return null;
    const r = registro[k], bl = Object.fromEntries(blocos.map((b) => [b.id, b])), bx = Object.fromEntries(bonus.map((b) => [b.id, b]));
    const aberto = (p) => {
      if (r.feitos.includes(p.id)) return false;
      if (p.tipo === "bonus") return !!bx[p.id] && !bx[p.id].feito;
      const [bid, e] = String(p.id).split(":");
      return !!bl[bid] && bl[bid].etapa <= Number(e);
    };
    return { k, itens: r.planejados.filter(aberto) };
  }, [registro, blocos, bonus, segAtual]);

  const fecharVirada = useCallback((k, ids) => {
    const r0 = atual.current.registro[k]; if (!r0) return;
    // marcar um degrau inclui os anteriores do mesmo tema que estavam na semana
    const todos = new Set(ids);
    ids.forEach((id) => { const [bid, e] = String(id).split(":");
      r0.planejados.forEach((p) => { const [pb, pe] = String(p.id).split(":");
        if (e !== undefined && pb === bid && Number(pe) < Number(e) && !r0.feitos.includes(p.id)) todos.add(p.id); }); });
    const lista = [...todos], quando = addDays(k, 6) < hoje ? addDays(k, 6) : hoje;
    setRegistro((r) => { const dia = { ...(r[k].dia || {}) }; lista.forEach((id) => { if (!dia[id]) dia[id] = quando; });
      return { ...r, [k]: { ...r[k], revisar: false, dia, feitos: [...new Set([...r[k].feitos, ...lista])] } }; });
    if (!lista.length) return;
    setAdiados((a) => { const n = { ...a };
      lista.forEach((id) => { if (n[id] > 1) n[id]--; else delete n[id]; }); return n; });
    setBonus((bs) => bs.map((x) => (todos.has(x.id) ? { ...x, feito: true } : x)));
    setBlocos((bs) => bs.map((b) => {
      const es = lista.filter((id) => String(id).split(":")[0] === b.id).map((id) => Number(String(id).split(":")[1]));
      return es.length ? avancarBloco(b, Math.max(...es), quando) : b;
    }));
  }, [hoje]);

  // se tudo da semana que fechou já foi resolvido (p. ex. em outro aparelho), o painel nem aparece
  useEffect(() => {
    if (pronto && pendentesDaVirada && !pendentesDaVirada.itens.length) fecharVirada(pendentesDaVirada.k, []);
  }, [pronto, pendentesDaVirada, fecharVirada]);
  const [viradaDepois, setViradaDepois] = useState(false);
  useEffect(() => { setViradaDepois(false); }, [segAtual]);

  // Escolha dos assuntos que ficam nesta semana (2ª etapa do painel da virada, ou aberta pelo checklist):
  // o que sobrou da semana passada e foi para depois, e o que dá para adiantar das duas semanas seguintes.
  const [manterAberto, setManterAberto] = useState(false);
  const candidatosManter = useMemo(() => {
    if (!regAtual) return { sobras: [], proximas: [], mantidos: [] };
    const ant = Object.keys(registro).filter((k) => k < segAtual).sort().pop(), ra = ant && registro[ant];
    const sobra = new Set(ra ? ra.planejados.filter((p) => !ra.feitos.includes(p.id)).map((p) => p.id) : []);
    const sobras = [], proximas = [], mantidos = [];
    plano.semanas.forEach((sm, i) => sm.itens.forEach((it) => {
      if (it.fixado) { mantidos.push(it); return; }
      if (i === 0 || !it.fixavel) return;
      if (sobra.has(it.id)) sobras.push(it); else if (i <= 2) proximas.push(it);
    }));
    return { sobras, proximas, mantidos };
  }, [plano, registro, segAtual, regAtual]);
  const salvarManter = useCallback((ids) => {
    setRegistro((r) => r[segAtual] ? { ...r, [segAtual]: { ...r[segAtual], manter: ids, manterPerguntado: true } } : r);
    setManterAberto(false);
  }, [segAtual]);
  const passoVirada = !!(pendentesDaVirada && pendentesDaVirada.itens.length);
  const perguntarManter = viradaPronta && !!regAtual && !regAtual.manterPerguntado
    && candidatosManter.sobras.length + candidatosManter.proximas.length > 0;

  // Mapa: correção do estado de um tema. Não conta pontos na semana, mas mantém checklist e adiadas coerentes.
  const recuar = useCallback((id) => {
    const b = atual.current.blocos.find((x) => x.id === id); if (!b || b.etapa === 0) return;
    const et = b.etapa - 1;
    const novos = atual.current.blocos.map((x) => (x.id === id ? voltarBloco(x, et) : x));
    atual.current.blocos = novos; setBlocos(novos);
    setRegistro((r) => { const s = r[segAtual]; if (!s) return r;
      const feitos = s.feitos.filter((x) => !(String(x).split(":")[0] === id && Number(String(x).split(":")[1]) >= et));
      return feitos.length === s.feitos.length ? r : { ...r, [segAtual]: { ...s, feitos } }; });
  }, [segAtual]);
  const avancar = useCallback((id) => {
    const b = atual.current.blocos.find((x) => x.id === id); if (!b || b.etapa >= CONCLUIDO) return;
    const novos = atual.current.blocos.map((x) => (x.id === id ? avancarBloco(x, x.etapa, hoje) : x));
    atual.current.blocos = novos; setBlocos(novos);
    setAdiados((a) => { const k = id + ":" + b.etapa; if (!a[k]) return a; const n = { ...a }; delete n[k]; return n; });
  }, [hoje]);

  // Escala do mês: marca um dia (pd, pn, fo, se ou "" para limpar). Marcar qualquer dia dá a escala daquele mês
  // como lançada: a partir daí os dias sem marca valem como dias comuns, sem o desconto de plantões esperados.
  const marcarDia = useCallback((data, marca) => setEscala((e) => {
    const n = { ...e };
    if (marca) n[data] = marca; else delete n[data];
    n[data.slice(0, 7)] = 1;
    return n;
  }), []);
  const confirmarMes = useCallback((mes, v) => setEscala((e) => { const n = { ...e }; if (v) n[mes] = 1; else delete n[mes]; return n; }), []);

  // registro de questões (id por semana e item, para que registrar de novo corrija em vez de duplicar)
  const registrarQuestoes = useCallback((id, rec) => setQuestoes((q) => {
    const n = { ...q };
    if (rec) n[id] = { ...rec, em: rec.em || hojeISO() }; else delete n[id];
    return n;
  }), []);

  // Troca de curso: o progresso do cronograma anterior vai para um backup (baixado na hora) e o novo começa do
  // zero na semana do início. Histórico semanal, escala, questões e ajustes continuam.
  const trocarCurso = useCallback((novo) => {
    const est = atual.current;
    baixar("estudos-backup-antes-da-troca.json", JSON.stringify({ versao: 9, exportadoEm: hojeISO(), ...est }, null, 2));
    ativarCurso(novo);
    // curso já começado: a semana atual é a que corresponde a hoje (as anteriores entram como vistas, como no
    // "Recalcular estado das semanas"; o Mapa corrige o que não foi visto)
    const base = sabado(novo.inicio), seg = sabado(hojeISO()), passos = Math.max(0, Math.floor(diffDays(base, seg) / 7));
    const c = { ...est.cfg, semanaAtual: semanaDepoisDe(ORDEM_SEMANAS[0] || 1, passos), semanaBaseSeg: passos ? seg : base,
      ankiMapa: {}, ankiLeitor: null, somenteAulas: [], pendentesForcados: [] };
    setCurso(novo); setCfg(c);
    setBlocos(seed(c, hojeISO())); setBonus(seedBonus());
    setAdiados({}); setBonusAdiado({}); setAnki({});
  }, []);

  // A semana do extensivo avança junto com o calendário, sem precisar editar nada.
  useEffect(() => {
    if (!pronto || !cfg.semanaBaseSeg) return;
    const passos = Math.floor(diffDays(cfg.semanaBaseSeg, segAtual) / 7);
    if (passos <= 0) return;
    const nova = semanaDepoisDe(cfg.semanaAtual, passos);
    setCfg((c) => ({ ...c, semanaAtual: nova, semanaBaseSeg: segAtual }));
  }, [pronto, segAtual, cfg.semanaAtual, cfg.semanaBaseSeg]);

  // Troca das aulas bônus da semana: as escolhidas saem para o fim da fila e entram
  // outras, do mesmo nível de estrelas enquanto houver.
  const marcarPerguntado = useCallback(() => setRegistro((r) => {
    const s = r[segAtual]; if (!s || s.bonusPerguntado) return r;
    return { ...r, [segAtual]: { ...s, bonusPerguntado: true } };
  }), [segAtual]);
  const trocarBonus = useCallback((ids) => {
    if (!ids.length) { marcarPerguntado(); return; }
    const volta = addDays(segAtual, 7 * Math.max(1, cfg.semanasAdiamentoBonus));
    setBonusAdiado((b) => { const n = { ...b }; ids.forEach((id) => { n[id] = volta; }); return n; });
    setRegistro((r) => {
      const s = r[segAtual]; if (!s) return r;
      return { ...r, [segAtual]: { ...s, bonusPerguntado: true,
        planejados: s.planejados.filter((p) => !ids.includes(p.id)),
        feitos: s.feitos.filter((x) => !ids.includes(x)) } };
    });
  }, [segAtual, cfg.semanasAdiamentoBonus, marcarPerguntado]);

  // leitura do Anki (só no aparelho em que ela foi ativada; as contagens chegam aos outros pela sincronização)
  const [ankiMsg, setAnkiMsg] = useState("");
  const [locAnki, setLocAnkiEstado] = useState(ankiLocal);
  const setLocAnki = useCallback((o) => { const n = { ...ankiLocal(), ...o }; salvarAnkiLocal(n); setLocAnkiEstado(n); }, []);
  const ankiEmCurso = useRef(null), ankiUltima = useRef({ fim: 0, assinatura: null, em: 0 });
  // opc.manual: tocou no botão (pode pedir permissão; passa a vez de leitura para este aparelho)
  // opc.arquivo: arquivo escolhido ou compartilhado
  const lerAnki = useCallback(async (opc = {}) => {
    const explicito = !!(opc.manual || opc.arquivo);
    // uma leitura por vez: a automática desiste; a pedida espera a que está em andamento
    while (ankiEmCurso.current) { if (!explicito) return false; await ankiEmCurso.current.catch(() => {}); }
    const tarefa = (async () => {
      const loc = ankiLocal(), fonte = opc.arquivo ? "arquivo" : fonteAnki(loc), cfg0 = atual.current.cfg;
      if (cfgCartoes(cfg0).ativo) {
        if (explicito) setAnkiMsg("Os flashcards do app estão ativos: a leitura do Anki está desligada. Para trazer cartões do Anki, use Cartões › Importar do Anki.");
        return false;
      }
      if (!loc.ativo && !opc.arquivo) return false;
      if (fonte === "arquivo" && !opc.arquivo) return false;   // arquivo: só quando você escolhe um
      if (!explicito && outroLeitor(cfg0)) return false;        // outro aparelho está lendo o Anki
      const u = ankiUltima.current;
      if (!explicito && Date.now() - u.fim < (fonte === "conectar" ? 60e3 : 5e3)) return false;
      try {
        let r, quando = Date.now(), origem = "AnkiConnect", parcial = false;
        if (fonte === "conectar") {
          const mapa = cfg0.ankiMapa || {};
          if (!Object.keys(mapa).some((k) => (mapa[k] || []).length)) { setAnkiMsg("Nenhum baralho associado ainda."); return false; }
          r = await Anki.ler(loc.url, mapa, Math.min(365, diffDays(sabado(hojeISO()), hojeISO()) + 1));
        } else {
          if (explicito) setAnkiMsg("Lendo a coleção do Anki…");
          // pasta sem mudança desde a última leitura (há menos de 10 min): nada a fazer
          const anterior = !explicito && Date.now() - u.em < 10 * 60e3 ? u.assinatura : null;
          const leitura = opc.arquivo ? await AnkiLocal.lerArquivo(opc.arquivo) : await AnkiLocal.lerPasta(!!opc.manual, anterior);
          if (leitura.inalterado) return false;
          const atualMapa = atual.current.cfg.ankiMapa || {};
          const tinhaMapa = Object.values(atualMapa).some((l) => (l || []).length);
          const res = await AnkiLocal.processar(leitura, (nomes) => (tinhaMapa ? atualMapa : associarAutomatico(atual.current.blocos, nomes)));
          parcial = !!leitura.parcial;
          // associação automática: só é gravada com a coleção inteira e com a nuvem já recebida (senão poderia
          // substituir, na sincronização, a associação ajustada em outro aparelho)
          const nuvemEmDia = Sync.emDia();
          if (!tinhaMapa && !parcial && nuvemEmDia) setCfg((c) => ({ ...c, ankiMapa: res.mapa }));
          setLocAnki({ ...(parcial ? {} : { baralhos: res.baralhos }), ...(opc.arquivo && !loc.ativo ? { ativo: true, fonte: "arquivo" } : {}) });
          if (leitura.assinatura) ankiUltima.current = { ...ankiUltima.current, assinatura: leitura.assinatura, em: Date.now() };
          r = res.contagens; quando = leitura.quando; origem = leitura.origem;
        }
        // leitura mais antiga (arquivo velho) não sobrescreve uma mais nova; data no futuro já gravada não vale
        const limite = Date.now() + 5 * 60e3, ant = atual.current.anki || {};
        const vale = (a, k) => !a[k] || !(a[k].em <= limite) || !(a[k].em > r[k].em);
        const chaves = Object.keys(r), novas = chaves.filter((k) => vale(ant, k));
        if (chaves.length && !novas.length) {
          const recente = Math.max(...chaves.map((k) => ant[k].em));
          setAnkiMsg(`Este arquivo é de ${horaCurta(quando)}, anterior à última leitura (${horaCurta(recente)}): nada mudou.`);
          return false;
        }
        setAnki((a) => { const n = { ...a }; Object.keys(r).forEach((k) => { if (vale(a, k)) n[k] = r[k]; }); return n; });
        // este aparelho passa a ser o da vez (automática: só se ninguém estava; pedida: sempre)
        const dono = atual.current.cfg.ankiLeitor;
        if (!dono || (explicito && dono.id !== idAparelho())) setCfg((c) => ({ ...c, ankiLeitor: { id: idAparelho(), nome: nomeAparelho() } }));
        setAnkiMsg(parcial
          ? `Pacote de baralho (.apkg): atualizadas só as ${novas.length} aulas dos baralhos dele. Para todas, exporte a coleção (.colpkg).`
          : `Última leitura (${origem}): ${horaCurta(quando)}.`);
        return true;
      } catch (e) {
        if (e.semPermissao && !opc.manual) setAnkiMsg(/Reconecte/.test(e.message) ? e.message : "Toque em “Ler do Anki” para atualizar as contagens.");
        else setAnkiMsg(e.name === "AbortError" ? "Leitura cancelada." : e.message);
        return false;
      } finally { ankiUltima.current = { ...ankiUltima.current, fim: Date.now() }; }
    })();
    ankiEmCurso.current = tarefa;
    try { return await tarefa; } finally { if (ankiEmCurso.current === tarefa) ankiEmCurso.current = null; }
  }, [setLocAnki]);
  useEffect(() => {
    if (!pronto) return;
    if (!/[?&]anki-compartilhado/.test(location.search)) lerAnki();   // aberto pelo compartilhamento: lê o arquivo recebido
    // AnkiConnect: a cada 5 min; pasta do AnkiDroid: ao abrir e ao voltar para o app (por exemplo, vindo do AnkiDroid)
    const t = setInterval(() => { if (document.visibilityState === "visible" && fonteAnki(ankiLocal()) === "conectar") lerAnki(); }, 5 * 60 * 1000);
    const v = () => { if (document.visibilityState === "visible") lerAnki(); };
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [pronto, lerAnki]);
  // botão voltar (ver Voltar): sem nada aberto por cima, volta para a Semana; nunca sai do app
  useEffect(() => {
    try { history.scrollRestoration = "manual"; } catch { /* navegador antigo */ }
    const nivel = () => (history.state && history.state.voltarGuarda) || 0;
    let atualN = nivel();
    const repor = () => {
      if (nivel() >= GUARDAS_VOLTAR) return;
      for (let g = nivel() + 1; g <= GUARDAS_VOLTAR; g++) history.pushState({ voltarGuarda: g }, "");
      atualN = GUARDAS_VOLTAR;
    };
    const aoVoltar = () => {
      const n = nivel(), avancou = n > atualN; atualN = n;
      if (avancou) return;   // "avançar" do navegador para uma guarda: nada a fazer
      const t = Voltar.topo();
      if (t) t.fn();
      else { setAba("semana"); window.scrollTo(0, 0); }
    };
    // uma guarda já na abertura: o Chrome pode pulá-la (ainda sem toque), mas não custa
    if (nivel() === 0) { history.pushState({ voltarGuarda: 1 }, ""); atualN = 1; }
    window.addEventListener("pointerdown", repor, true); window.addEventListener("keydown", repor, true);
    window.addEventListener("popstate", aoVoltar);
    return () => { window.removeEventListener("pointerdown", repor, true); window.removeEventListener("keydown", repor, true); window.removeEventListener("popstate", aoVoltar); };
  }, []);
  // link da chave dos lotes do Claude (#chave-lotes=…): a chave fica na configuração (vale para todos os aparelhos)
  // e sai do endereço; o trecho depois do # não vai para o servidor
  useEffect(() => {
    if (!pronto) return;
    const m = location.hash.match(/chave-lotes=([\w-]{16,})/);
    if (!m) return;
    history.replaceState(null, "", location.pathname + location.search);
    setCfg((c) => ({ ...c, cartoes: { ...((c && c.cartoes) || {}), chaveLotes: m[1] } }));
    setAba("cartoes");
  }, [pronto]);
  // arquivo compartilhado com o app (AnkiDroid › Exportar › compartilhar): o service worker o guarda e abre o app
  useEffect(() => {
    if (!pronto || !/[?&]anki-compartilhado/.test(location.search)) return;
    history.replaceState(null, "", location.pathname);
    (async () => {
      try {
        const c = await caches.open("anki-compartilhado"), r = await c.match("./arquivo");
        if (!r) return;
        const f = new File([await r.blob()], decodeURIComponent(r.headers.get("x-nome") || "anki"),
          { lastModified: Number(r.headers.get("x-data")) || Date.now() });
        await c.delete("./arquivo");
        setAba("semana"); lerAnki({ arquivo: f, manual: true });
      } catch (e) { setAnkiMsg(e.message); }
    })();
  }, [pronto, lerAnki]);

  // Mantém as revisões de flashcards de acordo com o Anki, nos dois sentidos:
  //  - marca quando o baralho zerou e houve revisão desde sábado;
  //  - desmarca (volta às pendências) se uma leitura posterior mostrar cartões vencidos de novo.
  // O que você marcou ou desmarcou à mão nesta semana prevalece sobre a leitura automática.
  const ankiVisto = useRef(new Set());
  useEffect(() => {
    if (!pronto || !cfg.ankiAuto || !sem0) return;
    const s = registro[segAtual]; if (!s) return;
    const inicio = parse(segAtual).getTime();
    const feitosSem = new Set(s.feitos || []), auto = s.auto || {}, manual = s.manual || {};
    sem0.itens.forEach((it) => {
      if (it.tipo !== "revisao" || feitosSem.has(it.id)) return;
      const st = ankiEfetivo[it.blocoId], chave = it.id + ":m:" + (st && st.em), m = manual[it.id];
      if (!st || ankiVisto.current.has(chave)) return;
      if (m && m.v === false && !(st.rev > (m.rev || 0))) return;   // desmarcado à mão e sem revisão nova
      if (st.em >= inicio && st.total > 0 && st.pend === 0 && st.rev > 0) { ankiVisto.current.add(chave); concluir(it, "auto"); }
    });
    s.planejados.forEach((p) => {
      if (p.tipo !== "revisao" || !feitosSem.has(p.id) || !auto[p.id] || (manual[p.id] && manual[p.id].v === true)) return;
      const st = ankiEfetivo[String(p.id).split(":")[0]], chave = p.id + ":d:" + (st && st.em);
      if (!st || ankiVisto.current.has(chave)) return;
      if (st.em > auto[p.id] && st.pend > 0) { ankiVisto.current.add(chave); desfazer(p, "pendencia", "auto"); }
    });
  }, [pronto, ankiEfetivo, sem0, registro, segAtual, cfg.ankiAuto, concluir, desfazer]);

  if (!pronto) return <div style={{ padding: 24, fontFamily: SANS, color: C.ink2 }}>Carregando…</div>;

  // ordem pelo uso: o dia a dia (Semana, Cartões), o planejamento (Plano), o acompanhamento (Mapa, Bônus) e os ajustes
  const abas = [["semana", "Semana"], ["cartoes", "Cartões"], ["plano", "Plano"], ["mapa", "Mapa"], ["bonus", "Bônus"], ["dados", "Dados"]];

  return (
    <div style={{ fontFamily: SANS, background: C.base, color: C.ink, minHeight: "100vh" }}>
      {temAtualizacao && (
        <div style={{ background: C.acentoSuave, borderBottom: `1px solid ${C.acento}`, padding: "10px 14px",
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <span style={{ fontSize: 13, color: C.ink }}>Nova versão disponível.</span>
          <button onClick={() => Atualizador.aplicar()} style={{ background: C.acento, color: C.base, border: "none",
            padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: SANS }}>Atualizar</button>
        </div>
      )}
      {manterAberto || (!viradaDepois && !passoVirada && perguntarManter)
        ? <PainelManter seg={segAtual} sem={sem0} candidatos={candidatosManter} salvar={salvarManter}
            depois={() => { if (manterAberto) setManterAberto(false); else setViradaDepois(true); }} />
        : !viradaDepois && passoVirada && (
          <PainelVirada k={pendentesDaVirada.k} itens={pendentesDaVirada.itens} fechar={fecharVirada}
            depois={() => setViradaDepois(true)} />)}
      {aba === "semana"
        ? <Cabecalho plano={plano} cfg={cfg} blocos={blocos} hoje={hoje} registro={registro} segAtual={segAtual} sync={sync} curso={curso} />
        : <CabecalhoCompacto titulo={(abas.find(([k]) => k === aba) || [])[1]} cfg={cfg} registro={registro} segAtual={segAtual} sync={sync} curso={curso} />}
      <div style={{ padding: "0 14px calc(150px + env(safe-area-inset-bottom))" }}>
        {aba === "semana" && <Semana plano={plano} cfg={cfg} registro={registro} segAtual={segAtual} concluir={concluir}
          desfazer={desfazer} partes={{ concluir: concluirParte, desfazer: desfazerPartes }} anki={ankiEfetivo} trocarBonus={trocarBonus} manterBonus={marcarPerguntado} bonusAdiado={bonusAdiado}
          abrirManter={regAtual ? () => setManterAberto(true) : null} dias={dias} hoje={hoje}
          questoes={questoes} registrarQuestoes={registrarQuestoes} irParaEscala={() => setAba("plano")} setCfg={setCfg} roteiros={roteiros.lista}
          flash={cartoesAtivos ? { estudar: () => estudar(null, "Todos os baralhos") } : null}
          leitorAnki={!cartoesAtivos && locAnki.ativo ? { fonte: fonteAnki(locAnki), msg: ankiMsg, ler: lerAnki, dono: (outroLeitor(cfg) || {}).nome } : null} />}
        {aba === "plano" && <PlanoSemanal plano={plano} segAtual={segAtual} cfg={cfg} escala={escala} hoje={hoje}
          marcarDia={marcarDia} confirmarMes={confirmarMes} irParaDados={() => setAba("dados")} />}
        {aba === "cartoes" && <PainelCartoes cfg={cfg} setCfg={setCfg} estudar={estudar} editar={(n) => setEditando(n)} blocos={blocos} />}
        <AvaliacoesAuto cfg={cfg} />
        {aba === "bonus" && <Bonus bonus={bonus} cfg={cfg} setCfg={setCfg}
          toggle={(id) => setBonus((bs) => bs.map((x) => x.id === id ? { ...x, feito: !x.feito } : x))} />}
        {aba === "mapa" && <Mapa blocos={blocos} recuar={recuar} avancar={avancar} cfg={cfg} adiados={adiados}
          questoes={questoes} registrarQuestoes={registrarQuestoes} />}
        {aba === "dados" && <Dados estado={atual.current} aplicarEstado={aplicarEstado} setCfg={setCfg} setBlocos={setBlocos}
          setAdiados={setAdiados} plano={plano} hoje={hoje} sync={sync} lerAnki={lerAnki} ankiMsg={ankiMsg}
          locAnki={cartoesAtivos ? { ...locAnki, baralhos: baralhosApp } : locAnki} setLocAnki={setLocAnki} trocarCurso={trocarCurso} roteiros={roteiros} />}
      </div>
      {estudo && <TelaEstudo filtro={estudo.filtro} titulo={estudo.titulo} fechar={() => setEstudo(null)} editar={(n) => setEditando(n)} />}
      {editando !== undefined && <EditorNota key={editando ? editando.id : "nova"} nota={editando} fechar={() => setEditando(undefined)}
        sugestoes={sugestoesCartao} />}
      {/* atalho para criar flashcards de qualquer aba */}
      {!estudo && editando === undefined && aba !== "dados" && aba !== "mapa" && <button aria-label="Novo flashcard" onClick={() => setEditando(null)}
        tabIndex={fabOculto ? -1 : 0} aria-hidden={fabOculto || undefined}
        style={{ position: "fixed", right: 16, bottom: "calc(76px + env(safe-area-inset-bottom))", zIndex: 25, width: 52, height: 52, borderRadius: 26, border: "none", cursor: "pointer",
          background: C.acento, color: C.noite, fontSize: 30, lineHeight: 1, fontFamily: SANS, boxShadow: "0 4px 14px rgba(0,0,0,0.32)",
          transition: "transform .2s, opacity .2s", transform: fabOculto ? "translateY(90px)" : "none", opacity: fabOculto ? 0 : 1,
          pointerEvents: fabOculto ? "none" : "auto" }}>+</button>}
      <nav style={{ position: "fixed", bottom: 0, left: 0, right: 0, display: "flex", background: C.surface, borderTop: `1px solid ${C.line}`, zIndex: 20,
        paddingBottom: "env(safe-area-inset-bottom)" }}>
        {abas.map(([k, l]) => (
          <button key={k} onClick={() => { setAba(k); window.scrollTo(0, 0); }} aria-current={aba === k ? "page" : undefined} style={{
            flex: 1, minHeight: 58, padding: "7px 2px 8px", border: "none", background: "none", fontFamily: SANS, fontSize: 12,
            cursor: "pointer", color: aba === k ? C.acento : C.ink2, fontWeight: aba === k ? 650 : 450, display: "flex", flexDirection: "column",
            alignItems: "center", justifyContent: "center", gap: 3,
            borderTop: aba === k ? `2px solid ${C.acento}` : "2px solid transparent", marginTop: -1 }}><IconeAba k={k} />{l}</button>
        ))}
      </nav>
    </div>
  );
}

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
        // a meta da semana em andamento acompanha o tempo dos dias que restam (2.9.2)
        const resto = sem && sem.capSemana !== undefined, mudou = s.meta0 !== undefined && s.meta0 !== metaPts;
        if (!mudou && !resto) return null;
        return <div style={{ ...nota(-4), marginBottom: 8 }}>
          {mudou ? `Meta no início da semana: ${s.meta0} pontos; ajustada para ${metaPts}` : `A semana inteira teria tempo para ${sem.capSemana} pontos`}
          {resto ? (mudou ? " pelo tempo dos dias que restam" : "; a meta usa só o tempo dos dias que restam") : ""}
          {sem && sem.provisoria ? " (escala do mês ainda estimada)" : ""}{resto ? ". O resto vai para as próximas semanas" : ""}.</div>;
      })()}
      {sem && sem.minutos > 0 && (!sem.fixa || sem.flashDesc || sem.capSemana !== undefined) && (
        <div style={{ ...nota(-4), marginBottom: 8 }}>{sem.capSemana !== undefined ? `${fmtMin(sem.restaMin)} para o plano nos dias que restam` : `${fmtMin(sem.minutos)} para o plano nesta semana`}
          {sem.flashDesc ? `, já descontados ~${fmtMin(sem.flash)} por dia de estudo para os flashcards fora das revisões (média prevista, revista a cada semana)` : ""}
          {sem.provisoria ? "; parte estimada até a escala do mês" : ""}.</div>)}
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

/* ---------- GRÁFICO ---------- */
function Grafico({ registro, segAtual, plano }) {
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
      <div style={{ display: "flex", gap: 14, marginTop: 9, fontSize: 12, color: C.ink2, flexWrap: "wrap" }}>
        <Leg cor={C.cumprido} t={`${totFeitos} cumpridos`} />
        <Leg cor={C.falta} t={`${totFalta} não cumpridos`} />
        <Leg contorno t={`${totPend} em aberto · ${totPrev} previstos`} />
      </div>
      <div style={{ fontSize: 12, color: C.ink2, marginTop: 7, lineHeight: 1.45 }}>
        Verde é o cumprido; vermelho, o que ficou por fazer em semanas já fechadas; a parte só com contorno ainda está por fazer.
        Contorno tracejado marca carga reduzida.
      </div>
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
function Bonus({ bonus, cfg, setCfg, toggle }) {
  const [verTudo, setVerTudo] = useState(false);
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
        <div style={nota(10)}>
          {pend.length} bônus prioritárias e {baixa.length} de baixa prioridade. Todas entram na agenda a 3 pontos cada;
          as de até uma estrela só depois que as demais couberem.
        </div>
      </div>
      <SecaoTitulo texto="Fila de aulas bônus" />
      {pend.map((x) => (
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
        <div style={nota(11)}>
          Uma estrela significa duas ou três questões entre 2021 e 2025; nenhuma estrela, menos de duas naquela banca.
          São o fim da fila, não conteúdo descartado.
        </div>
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
      {Object.keys(porSemana).sort().filter((s) => verConcluidas || !porSemana[s].every((b) => b.etapa >= CONCLUIDO)).map((s) => {
        const itens = porSemana[s];
        const media = itens.reduce((x, b) => x + Math.min(b.etapa, CONCLUIDO), 0) / (itens.length * CONCLUIDO);
        const atual = Number(s) === cfg.semanaAtual;
        return (
          <div key={s} style={{ background: C.surface, padding: "10px 12px", marginBottom: 8, borderRadius: 12, outline: atual ? `1.5px solid ${C.acento}` : "none" }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: atual ? C.acento : C.ink2, marginBottom: 5 }}>
              <span>Semana {s}{atual ? " · atual" : ""}</span><span>{Math.round(media * 100)}%</span>
            </div>
            <div style={{ height: 3, background: C.line, marginBottom: 7 }}>
              <div style={{ width: media * 100 + "%", height: "100%", background: C.acento }} />
            </div>
            {itens.map((b) => (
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
              </div>))}
          </div>);
      })}
    </div>
  );
}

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

/* ---------- peças de interface reaproveitadas ---------- */
const CARTAO = { background: C.surface, padding: 14, marginBottom: 12, borderRadius: 12 };
const CAMPO = { width: "100%", padding: "9px 11px", border: `1px solid ${C.line}`, fontSize: 15, fontFamily: SANS,
  background: C.noite, color: C.ink, colorScheme: "dark", boxSizing: "border-box", borderRadius: 8 };
const BOTAO = { background: C.acento, color: C.noite, border: "none", padding: "10px 14px", fontSize: 13.5, cursor: "pointer",
  fontFamily: SANS, fontWeight: 600, borderRadius: 8 };
const BOTAO2 = { ...BOTAO, background: "transparent", color: C.acento, border: `1px solid ${C.acentoBorda}` };
const nota = (mt = 7, cor = C.ink2) => ({ fontSize: 12, color: cor, marginTop: mt, lineHeight: 1.5 });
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

ReactDOM.createRoot(document.getElementById("raiz")).render(<Protecao><App /></Protecao>);
