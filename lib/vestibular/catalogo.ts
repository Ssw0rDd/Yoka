export type IdMateria =
  | "portugues" | "literatura" | "redacao" | "ingles" | "espanhol" | "artes"
  | "historia" | "geografia" | "filosofia" | "sociologia"
  | "matematica" | "fisica" | "quimica" | "biologia";

export type Area = "linguagens" | "humanas" | "natureza" | "matematica";
export type Incidencia = "alta" | "media";
export type Tema = { nome: string; incidencia: Incidencia };
export type Materia = { id: IdMateria; nome: string; area: Area; cor: string; temas: Tema[] };

const alta = (...nomes: string[]): Tema[] => nomes.map((nome) => ({ nome, incidencia: "alta" }));
const media = (...nomes: string[]): Tema[] => nomes.map((nome) => ({ nome, incidencia: "media" }));

export const MATERIAS: Record<IdMateria, Materia> = {
  portugues: {
    id: "portugues", nome: "Português", area: "linguagens", cor: "var(--rosa)",
    temas: [
      ...alta("Interpretação de texto", "Gêneros textuais", "Variação linguística", "Funções da linguagem", "Figuras de linguagem", "Coesão e coerência"),
      ...media("Gramática no texto (concordância, regência, crase)", "Semântica e sentido das palavras", "Pontuação e efeitos de sentido"),
    ],
  },
  literatura: {
    id: "literatura", nome: "Literatura", area: "linguagens", cor: "var(--rosa)",
    temas: [
      ...alta("Modernismo brasileiro", "Romantismo", "Realismo e Naturalismo", "Leitura das obras obrigatórias"),
      ...media("Literatura contemporânea", "Barroco e Arcadismo", "Simbolismo e Parnasianismo", "Literatura e outras artes"),
    ],
  },
  redacao: {
    id: "redacao", nome: "Redação", area: "linguagens", cor: "var(--vermelho)",
    temas: [
      ...alta("Texto dissertativo-argumentativo", "Tese e argumentos", "Repertório sociocultural", "Proposta de intervenção completa"),
      ...media("Coesão entre parágrafos", "Introdução e conclusão", "Norma culta na redação"),
    ],
  },
  ingles: {
    id: "ingles", nome: "Inglês", area: "linguagens", cor: "var(--azul)",
    temas: [
      ...alta("Interpretação de texto em inglês", "Vocabulário em contexto", "Gêneros (notícia, tirinha, anúncio)"),
      ...media("Tempos verbais", "Conectivos e pronomes", "Falsos cognatos"),
    ],
  },
  espanhol: {
    id: "espanhol", nome: "Espanhol", area: "linguagens", cor: "var(--laranja)",
    temas: [...alta("Interpretação de texto em espanhol", "Falsos cognatos (heterosemánticos)"), ...media("Gêneros e intenção do texto", "Vocabulário em contexto")],
  },
  artes: {
    id: "artes", nome: "Artes", area: "linguagens", cor: "var(--laranja)",
    temas: [...alta("Vanguardas europeias", "Arte brasileira e Semana de 22"), ...media("Patrimônio cultural", "Arte contemporânea e performance", "Música e dança no Brasil")],
  },
  historia: {
    id: "historia", nome: "História", area: "humanas", cor: "var(--amarelo)",
    temas: [
      ...alta("Brasil Colônia", "Escravidão e resistência", "Brasil Império", "Primeira República", "Era Vargas", "Ditadura militar", "Revolução Industrial", "Guerras mundiais e Guerra Fria"),
      ...media("Antiguidade clássica (Grécia e Roma)", "Idade Média", "Revolução Francesa e Iluminismo", "Redemocratização e Constituição de 1988", "Independências da América"),
    ],
  },
  geografia: {
    id: "geografia", nome: "Geografia", area: "humanas", cor: "var(--verde)",
    temas: [
      ...alta("Questões ambientais", "Urbanização", "Globalização e geopolítica", "Climatologia", "Cartografia e escalas", "Agropecuária e espaço rural", "Fontes de energia"),
      ...media("Relevo e geologia", "População e migrações", "Hidrografia", "Indústria no Brasil"),
    ],
  },
  filosofia: {
    id: "filosofia", nome: "Filosofia", area: "humanas", cor: "var(--roxo)",
    temas: [
      ...alta("Ética e política na Grécia (Platão, Aristóteles)", "Contratualistas (Hobbes, Locke, Rousseau)", "Iluminismo e Kant", "Filosofia contemporânea (Nietzsche, Arendt, Foucault)"),
      ...media("Teoria do conhecimento (Descartes, Hume)", "Filosofia medieval", "Existencialismo"),
    ],
  },
  sociologia: {
    id: "sociologia", nome: "Sociologia", area: "humanas", cor: "var(--roxo)",
    temas: [
      ...alta("Clássicos (Durkheim, Weber, Marx)", "Cidadania e movimentos sociais", "Trabalho e desigualdade", "Cultura e indústria cultural"),
      ...media("Violência e direitos humanos", "Raça, gênero e identidade", "Estado e democracia"),
    ],
  },
  matematica: {
    id: "matematica", nome: "Matemática", area: "matematica", cor: "var(--azul)",
    temas: [
      ...alta("Estatística (média, mediana, moda)", "Porcentagem e juros", "Razão, proporção e escalas", "Geometria plana (áreas)", "Geometria espacial (volumes)", "Funções do 1º e 2º grau", "Probabilidade", "Análise combinatória", "Leitura de gráficos e tabelas"),
      ...media("Trigonometria", "Progressões (PA e PG)", "Exponencial e logaritmo", "Geometria analítica", "Matrizes e sistemas lineares"),
    ],
  },
  fisica: {
    id: "fisica", nome: "Física", area: "natureza", cor: "var(--roxo)",
    temas: [
      ...alta("Cinemática", "Leis de Newton", "Energia e trabalho", "Eletricidade (circuitos e potência)", "Ondulatória", "Óptica", "Termologia (calor e temperatura)"),
      ...media("Hidrostática", "Gravitação", "Eletromagnetismo", "Impulso e quantidade de movimento"),
    ],
  },
  quimica: {
    id: "quimica", nome: "Química", area: "natureza", cor: "var(--laranja)",
    temas: [
      ...alta("Estequiometria", "Química orgânica (funções e reações)", "Soluções e concentração", "Termoquímica", "Eletroquímica", "Equilíbrio químico e pH", "Química ambiental"),
      ...media("Ligações e geometria molecular", "Cinética química", "Radioatividade", "Isomeria", "Tabela periódica"),
    ],
  },
  biologia: {
    id: "biologia", nome: "Biologia", area: "natureza", cor: "var(--verde)",
    temas: [
      ...alta("Ecologia (cadeias, ciclos e impactos)", "Genética (Mendel e heredogramas)", "Fisiologia humana", "Citologia", "Evolução", "Biotecnologia"),
      ...media("Botânica", "Microbiologia e doenças", "Bioquímica", "Zoologia", "Embriologia"),
    ],
  },
};

export const IDS_MATERIA = Object.keys(MATERIAS) as IdMateria[];

export type TipoExame = "enem" | "vestibular" | "militar" | "outro";
export type SituacaoData = "confirmada" | "prevista";

export type Exame = {
  id: string;
  sigla: string;
  nome: string;
  tipo: TipoExame;
  banca: string;
  materias: IdMateria[];
  formato: { questoes: number; alternativas: 4 | 5; duracao: string };
  estilo: string;
  temasExtra?: Partial<Record<IdMateria, string[]>>;
  proxima: { data: string; situacao: SituacaoData; fase: string; fonte: string } | null;
};

const EXATAS_PESADAS = {
  matematica: ["Números complexos", "Polinômios e equações algébricas", "Geometria analítica (cônicas)", "Trigonometria avançada", "Combinatória e binômio de Newton", "Funções e inequações"],
  fisica: ["Dinâmica do movimento circular", "Estática e equilíbrio de corpos", "Eletrostática", "Circuitos com capacitores", "Termodinâmica (ciclos e gases)", "Óptica geométrica (lentes e espelhos)"],
  quimica: ["Físico-química (equilíbrio, cinética, eletroquímica)", "Termodinâmica química", "Química orgânica (mecanismos e isomeria)"],
};

export const EXAMES: readonly Exame[] = [
  {
    id: "enem", sigla: "ENEM", nome: "Exame Nacional do Ensino Médio", tipo: "enem", banca: "Inep",
    materias: ["portugues", "literatura", "redacao", "ingles", "espanhol", "artes", "historia", "geografia", "filosofia", "sociologia", "matematica", "fisica", "quimica", "biologia"],
    formato: { questoes: 180, alternativas: 5, duracao: "2 dias: 5h30 e 5h" },
    estilo: "Questões contextualizadas e interdisciplinares, com texto-base (notícia, gráfico, charge, trecho literário) e uma situação-problema do cotidiano. Cinco alternativas (A a E). Cobra competências e habilidades, raciocínio e leitura, mais que decoreba. A nota usa TRI, que premia acertar as fáceis com coerência. Redação dissertativo-argumentativa com proposta de intervenção.",
    proxima: { data: "2027-11-07", situacao: "prevista", fase: "1º dia (2º dia previsto em 14/11)", fonte: "https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem" },
  },
  {
    id: "fuvest", sigla: "FUVEST", nome: "Fuvest (USP)", tipo: "vestibular", banca: "Fuvest",
    materias: ["portugues", "literatura", "ingles", "matematica", "fisica", "quimica", "biologia", "historia", "geografia"],
    formato: { questoes: 80, alternativas: 5, duracao: "5h" },
    estilo: "Prova conteudista e exigente, com enunciados mais curtos que o ENEM e cálculo direto. Cinco alternativas. Cobra as obras literárias obrigatórias da lista da Fuvest e tem questões interdisciplinares. A 2ª fase é discursiva.",
    proxima: { data: "2027-10-31", situacao: "prevista", fase: "1ª fase da Fuvest 2028", fonte: "https://www.fuvest.br" },
  },
  {
    id: "unicamp", sigla: "UNICAMP", nome: "Vestibular Unicamp", tipo: "vestibular", banca: "Comvest",
    materias: ["portugues", "literatura", "ingles", "matematica", "fisica", "quimica", "biologia", "historia", "geografia", "filosofia", "sociologia"],
    formato: { questoes: 72, alternativas: 4, duracao: "5h" },
    estilo: "Quatro alternativas. Questões interdisciplinares que partem de textos, gráficos e imagens e pedem raciocínio, não memória. Cobra as obras literárias da lista da Unicamp. A 2ª fase é discursiva.",
    proxima: { data: "2027-10-17", situacao: "prevista", fase: "1ª fase do Vestibular Unicamp 2028", fonte: "https://www.comvest.unicamp.br" },
  },
  {
    id: "unesp", sigla: "UNESP", nome: "Vestibular Unesp", tipo: "vestibular", banca: "Vunesp",
    materias: ["portugues", "literatura", "ingles", "artes", "historia", "geografia", "filosofia", "sociologia", "biologia", "quimica", "fisica", "matematica"],
    formato: { questoes: 90, alternativas: 5, duracao: "5h" },
    estilo: "Cinco alternativas na 1ª fase, com o conteúdo clássico do ensino médio e boa dose de interpretação. A 2ª fase é discursiva (questões abertas e redação).",
    proxima: { data: "2026-12-13", situacao: "confirmada", fase: "2ª fase do Vestibular Unesp 2027 (13 e 14/12)", fonte: "https://www.vunesp.com.br" },
  },
  {
    id: "uerj", sigla: "UERJ", nome: "Vestibular Uerj", tipo: "vestibular", banca: "Uerj",
    materias: ["portugues", "literatura", "ingles", "matematica", "biologia", "fisica", "quimica", "historia", "geografia", "filosofia", "sociologia"],
    formato: { questoes: 60, alternativas: 4, duracao: "4h" },
    estilo: "Exame de Qualificação com quatro alternativas, textos-base contextualizados e cálculo direto. Duas qualificações por ano e um exame discursivo.",
    proxima: { data: "2027-06-06", situacao: "prevista", fase: "1º Exame de Qualificação do Vestibular Uerj 2028", fonte: "https://www.vestibular.uerj.br" },
  },
  {
    id: "unb", sigla: "UnB", nome: "Vestibular UnB", tipo: "vestibular", banca: "Cebraspe",
    materias: ["portugues", "literatura", "redacao", "ingles", "artes", "historia", "geografia", "filosofia", "sociologia", "matematica", "fisica", "quimica", "biologia"],
    formato: { questoes: 240, alternativas: 4, duracao: "2 dias de 5h" },
    estilo: "Prova do Cebraspe feita de itens: a maioria é certo ou errado (o erro desconta ponto), com textos longos e interdisciplinares. Aqui as questões vêm em múltipla escolha de quatro alternativas, no mesmo jeito de leitura.",
    proxima: { data: "2027-11-20", situacao: "prevista", fase: "Vestibular UnB 2028, 1º dia", fonte: "https://www.cebraspe.org.br" },
  },
  {
    id: "ita", sigla: "ITA", nome: "Instituto Tecnológico de Aeronáutica", tipo: "militar", banca: "ITA",
    materias: ["matematica", "fisica", "quimica", "ingles", "portugues", "redacao"],
    formato: { questoes: 48, alternativas: 5, duracao: "5h" },
    estilo: "Nível altíssimo. Cinco alternativas, 12 questões por matéria na 1ª fase (Matemática, Física, Química e Inglês). Cálculo pesado e conceito fundo, quase sem texto de apoio. Português, redação e dissertativas ficam na 2ª fase.",
    temasExtra: EXATAS_PESADAS,
    proxima: { data: "2027-09-26", situacao: "prevista", fase: "1ª fase do Vestibular ITA 2028", fonte: "https://www.vestibular.ita.br" },
  },
  {
    id: "ime", sigla: "IME", nome: "Instituto Militar de Engenharia", tipo: "militar", banca: "IME",
    materias: ["matematica", "fisica", "quimica", "portugues", "ingles", "redacao"],
    formato: { questoes: 40, alternativas: 5, duracao: "5h" },
    estilo: "Nível altíssimo. Prova objetiva com 15 questões de Matemática, 15 de Física e 10 de Química, cinco alternativas, cálculo longo. A 2ª fase é discursiva em exatas, com Português, Inglês e redação.",
    temasExtra: EXATAS_PESADAS,
    proxima: { data: "2027-09-19", situacao: "prevista", fase: "1ª fase (objetiva) do concurso IME", fonte: "https://www.ime.eb.mil.br" },
  },
  {
    id: "espcex", sigla: "EsPCEx", nome: "Escola Preparatória de Cadetes do Exército", tipo: "militar", banca: "Exército",
    materias: ["portugues", "redacao", "fisica", "quimica", "matematica", "geografia", "historia", "ingles"],
    formato: { questoes: 100, alternativas: 5, duracao: "2 dias de 4h30" },
    estilo: "Cinco alternativas, conteudista, nível médio-alto, cálculo direto. Dia 1: Português, Física, Química e redação. Dia 2: Matemática, Geografia, História e Inglês.",
    temasExtra: { matematica: ["Geometria analítica", "Trigonometria", "Polinômios", "Números complexos"], fisica: ["Dinâmica", "Eletrodinâmica", "Hidrostática"] },
    proxima: { data: "2027-09-11", situacao: "prevista", fase: "Exame Intelectual, 1º dia", fonte: "https://www.espcex.eb.mil.br" },
  },
  {
    id: "afa", sigla: "AFA", nome: "Academia da Força Aérea", tipo: "militar", banca: "FAB",
    materias: ["portugues", "ingles", "matematica", "fisica", "redacao"],
    formato: { questoes: 64, alternativas: 4, duracao: "5h20 com redação" },
    estilo: "Quatro alternativas, 16 questões por matéria. Matemática e Física exigentes, Português com muita interpretação e gramática.",
    temasExtra: { matematica: ["Funções e inequações", "Geometria analítica", "Números complexos", "Polinômios"] },
    proxima: { data: "2027-07-04", situacao: "prevista", fase: "Provas escritas do exame de admissão", fonte: "https://www.fab.mil.br" },
  },
  {
    id: "efomm", sigla: "EFOMM", nome: "Escola de Formação de Oficiais da Marinha Mercante", tipo: "militar", banca: "Marinha",
    materias: ["portugues", "ingles", "redacao", "matematica", "fisica"],
    formato: { questoes: 80, alternativas: 5, duracao: "2 dias de 4h" },
    estilo: "Cinco alternativas, 20 questões por matéria. Matemática e Física de nível médio-alto, Português e Inglês com interpretação e gramática.",
    temasExtra: { matematica: ["Números complexos", "Matrizes e determinantes", "Geometria analítica"], fisica: ["Dinâmica", "Termodinâmica", "Eletrodinâmica"] },
    proxima: { data: "2027-07-24", situacao: "prevista", fase: "Prova objetiva, 1º dia", fonte: "https://www.marinha.mil.br" },
  },
  {
    id: "escola_naval", sigla: "EN", nome: "Escola Naval", tipo: "militar", banca: "Marinha",
    materias: ["matematica", "fisica", "portugues", "ingles", "redacao"],
    formato: { questoes: 80, alternativas: 5, duracao: "2 dias de 5h" },
    estilo: "Cinco alternativas. Matemática e Física aprofundadas, perto de ITA e IME em parte das questões.",
    temasExtra: EXATAS_PESADAS,
    proxima: { data: "2027-08-28", situacao: "prevista", fase: "Provas objetivas do CPAEN, 1º dia", fonte: "https://www.marinha.mil.br" },
  },
  {
    id: "eear", sigla: "EEAR", nome: "Escola de Especialistas de Aeronáutica", tipo: "militar", banca: "FAB",
    materias: ["portugues", "ingles", "matematica", "fisica"],
    formato: { questoes: 96, alternativas: 4, duracao: "4h20" },
    estilo: "Quatro alternativas, 24 questões por matéria, nível médio e direto ao ponto. Dois exames por ano.",
    proxima: { data: "2027-05-30", situacao: "prevista", fase: "Prova escrita do CFS 1/2028", fonte: "https://www.fab.mil.br" },
  },
  {
    id: "esa", sigla: "ESA", nome: "Escola de Sargentos das Armas", tipo: "militar", banca: "Exército",
    materias: ["matematica", "portugues", "historia", "geografia", "ingles", "redacao"],
    formato: { questoes: 50, alternativas: 5, duracao: "4h" },
    estilo: "Cinco alternativas, nível médio. História e Geografia do Brasil, Matemática e Português com 14 questões cada, Inglês com 10.",
    proxima: { data: "2027-07-25", situacao: "prevista", fase: "Exame Intelectual", fonte: "https://www.esa.eb.mil.br" },
  },
  {
    id: "epcar", sigla: "EPCAR", nome: "Escola Preparatória de Cadetes do Ar", tipo: "militar", banca: "FAB",
    materias: ["portugues", "matematica", "ingles", "redacao"],
    formato: { questoes: 48, alternativas: 4, duracao: "5h20 com redação" },
    estilo: "Quatro alternativas, 16 questões por matéria. Conteúdo do ensino fundamental (até o 9º ano), com Matemática bem exigente.",
    proxima: { data: "2027-06-20", situacao: "prevista", fase: "Prova escrita do EA CPCAR", fonte: "https://www.fab.mil.br" },
  },
  {
    id: "colegio_naval", sigla: "CN", nome: "Colégio Naval", tipo: "militar", banca: "Marinha",
    materias: ["matematica", "ingles", "portugues", "historia", "geografia", "fisica", "quimica", "biologia", "redacao"],
    formato: { questoes: 90, alternativas: 5, duracao: "2 dias de 5h" },
    estilo: "Cinco alternativas. Conteúdo do ensino fundamental, com Matemática difícil. Ciências junta Física, Química e Biologia; Estudos Sociais junta História e Geografia.",
    proxima: { data: "2027-07-31", situacao: "prevista", fase: "Prova objetiva do CPACN, 1º dia", fonte: "https://www.marinha.mil.br" },
  },
  {
    id: "outro", sigla: "Outro", nome: "Outro concurso", tipo: "outro", banca: "",
    materias: IDS_MATERIA,
    formato: { questoes: 0, alternativas: 5, duracao: "" },
    estilo: "Concurso escolhido pela pessoa. Siga o estilo mais comum de prova objetiva: cinco alternativas, enunciado claro, conteúdo do ensino médio.",
    proxima: null,
  },
];

const POR_ID = new Map(EXAMES.map((exame) => [exame.id, exame]));

export function exameDe(id: string | null | undefined): Exame | null {
  return id ? POR_ID.get(id) ?? null : null;
}

export function ehMateria(valor: unknown): valor is IdMateria {
  return typeof valor === "string" && valor in MATERIAS;
}

export function temasDe(exame: Exame, materia: IdMateria): Tema[] {
  const extra = (exame.temasExtra?.[materia] ?? []).map((nome): Tema => ({ nome, incidencia: "alta" }));
  const vistos = new Set(extra.map((tema) => tema.nome));
  return [...extra, ...MATERIAS[materia].temas.filter((tema) => !vistos.has(tema.nome))];
}
