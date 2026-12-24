const { useState, useEffect, useMemo, useCallback, useRef } = React;
const APP_VERSION = "3.0.1";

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
