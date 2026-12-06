// Um turno do tutor: escolhe o caminho pela entrada, chama as funções do modelo por portas.complete
// e devolve o Resultado que a rota grava.
import { z } from "zod";
import {
  CONSTITUICAO,
  PROMPT_CARTOES,
  PROMPT_CORRECAO,
  PROMPT_ESCRITA,
  PROMPT_ESCRITA_VOZ,
  PROMPT_MAPA,
  PROMPT_MEMORIA,
  PROMPT_PESQUISA,
  PROMPT_DESAFIO,
  PROMPT_PROVA,
  PROMPT_RESUMO,
  PROMPT_EXPLICAR_DE_VOLTA,
  PROMPT_TRIAGEM,
} from "./prompts";
import { trocarPraticas } from "@/lib/leitura/markdown";
import { resumoBrutoSchema, textoDoResumo } from "@/lib/resumo/parser";
import { textoDaVolta, voltaBrutoSchema } from "@/lib/volta/parser";
import { desafioBrutoSchema, desafioPronto, itensDoDesafio } from "@/lib/desafio/parser";
import { montarDesafioPublico } from "@/lib/desafio/jogar";
import { acaoDe, AVISO_FORA, julgarPedido } from "@/lib/jev/julgar";
import { lerJson, opcoesLimpas, paraFala } from "./texto";
import { Cancelado, ehCancelado } from "./cancelamento";
import { statusHttp } from "./gateway";
import { comFalaInterrompida, textoDeVoz } from "./presenca";
import { explicacaoParcial } from "./explicacao-parcial";
import { nomeDeChat, nomeProvisorio } from "./titulo";
import { pedeFonte } from "./fonte-na-voz";
import { semExpressoes } from "@/lib/voz/expressao";
import { semMarcasDeExpressao } from "@/lib/voz/fala";
import { limparFigura, limparPlayground, recusaDoPlayground } from "./artefato";
import { textoDoTom } from "./tom";
import { ataqueDoPedido, dadoNeutro, RECUSA, type Ataque } from "./guarda";
import { falaComImagem, lerImagemDoAluno } from "./visao";
import { recursosDoTurno, type Recursos } from "./recursos";
import { urlHttp } from "@/lib/rede/url";
import { consultaDaFala } from "@/lib/busca/consulta";
import { chave } from "@/lib/cartoes/revisao";
import { LIMITE_NOS } from "@/lib/mapa/nos";
import type {
  CodigoFalha,
  Entrada,
  Etapa,
  Fonte,
  Funcao,
  Gabarito,
  GabaritoItem,
  Imagem,
  ItemProva,
  Memoria,
  MensagemModelo,
  NoMapa,
  Portas,
  ProvaPublica,
  Resposta,
  Resultado,
  ResultadoQuestao,
  Sessao,
  StatusQuestao,
  TipoQuestao,
  TurnoPublico,
} from "./types";
import { etapaValida, turnoVazio } from "./types";

const LETRAS = ["A", "B", "C", "D"];

const LIMITE_RECENTES = 12;

const triagemSchema = z.object({
  mode: z.enum(["perguntar", "explicar"]),
  question: z.string().optional().default(""),
  options: z
    .array(z.object({ key: z.string(), label: z.string() }))
    .optional()
    .default([]),
  title: z.string().optional().default(""),
});

const pesquisaSchema = z.object({
  query: z.string().optional().default(""),
  needImages: z.boolean().optional().default(false),
});

const escritaSchema = z.object({
  explanation: z.string(),
  speechText: z.string().optional().default(""),
  sourceIds: z.array(z.string()).optional().default([]),
  playground: z
    .object({
      title: z.string().optional().default(""),
      html: z.string().optional().default(""),
    })
    .nullable()
    .optional()
    .catch(null),
  figura: z.string().nullable().optional().catch(null),
});

// Explicação vazia não é resposta: o próximo modelo tenta.
const escritaAceita = escritaSchema.refine((escrita) => escrita.explanation.trim().length > 0);

// Depois que a aula chegou, memória e mapa têm esta folga para terminar. Passou disso, o turno
// segue com a memória e o mapa de antes, e as duas chamadas são canceladas (não seguram a fila).
const FOLGA_BASTIDOR_MS = 8_000;

// Na voz a pessoa espera ouvindo: a memória ganha só esta folga depois da fala pronta. Passou
// disso, fica a memória de antes (a chamada é cancelada) e o chat novo ganha o nome provisório.
const FOLGA_MEMORIA_VOZ_MS = 1_000;

// Busca da voz: só quando a fala pede fonte (fonte-na-voz.ts) e com este prazo. Estourou, a
// resposta segue sem fonte externa.
const PRAZO_BUSCA_VOZ_MS = 2_500;

// Contexto da voz: menos linhas da conversa e cada uma mais curta. Pedido menor, primeira palavra mais cedo.
const RECENTES_VOZ = 8;
const TETO_LINHA_VOZ = 700;

// Corre a promessa contra o relógio. Estourou: aborta o controle e fica com a reserva.
async function comFolga<T>(promessa: Promise<T>, reserva: T, controle: AbortController, ms = FOLGA_BASTIDOR_MS): Promise<T> {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<T>((resolver) => {
    relogio = setTimeout(() => {
      controle.abort();
      resolver(reserva);
    }, ms);
  });
  try {
    return await Promise.race([promessa, prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

const itemSchema = z.object({
  id: z.string().optional().default(""),
  kind: z.string().optional().default("multipla"),
  stem: z.string(),
  choices: z
    .array(z.object({ key: z.string(), label: z.string() }))
    .optional()
    .default([]),
  answer: z.string(),
  why: z.string().optional().default(""),
});

const provaSchema = z.object({
  ready: z.boolean(),
  falta: z.string().optional().default(""),
  reason: z.string().optional().default(""),
  items: z.array(itemSchema).optional().default([]),
});

const correcaoSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        status: z.enum(["certa", "parcial", "errada", "branco"]).optional(),
        explanation: z.string().optional().default(""),
      }),
    )
    .optional()
    .default([]),
  praise: z.string().optional().default(""),
  critique: z.string().optional().default(""),
});

const cartoesSchema = z.object({
  cards: z
    .array(
      z.object({
        frente: z.string().optional().default(""),
        verso: z.string().optional().default(""),
      }),
    )
    .optional()
    .default([]),
});

const memoriaSchema = z.object({
  unchanged: z.boolean().optional().default(false),
  subject: z.string().optional(),
  level: z.string().optional(),
  goal: z.string().optional(),
  summary: z.string().optional(),
  strengths: z.array(z.string()).optional(),
  gaps: z.array(z.string()).optional(),
  title: z.string().optional().default(""),
});

const mapaSchema = z.object({
  nodes: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      parentId: z.string().nullable(),
      mastery: z.enum(["novo", "estudando", "firme"]),
    }),
  ),
});

// Resumo da falha para o log: issues do zod, mensagem do erro ou o próprio texto.
function textoDaFalha(falha: unknown): string {
  if (falha && typeof falha === "object" && "issues" in falha) {
    const issues = (falha as { issues?: { message?: string; code?: string; path?: unknown[] }[] }).issues;
    if (Array.isArray(issues) && issues.length) {
      const juntas = issues
        .map((item) => {
          const caminho = Array.isArray(item.path) ? item.path.join(".") : "";
          return [caminho, item.code, item.message].filter(Boolean).join(" ");
        })
        .filter(Boolean)
        .join("; ");
      if (juntas) return juntas;
    }
    return "resposta fora do formato";
  }
  if (falha instanceof Error) return falha.message.trim() || falha.name || "erro sem mensagem";
  const texto = String(falha).trim();
  return texto && texto !== "undefined" && texto !== "[object Object]" ? texto : "erro sem mensagem";
}

// O pedido como entra em <aluno>. Botão (prova, cartões, desafio, resumo) vira uma frase fixa.
function falaDoAluno(entrada: Entrada): string {
  // A fala com imagem traz o que a imagem diz depois do texto do aluno: o teto acomoda os dois.
  if (entrada.type === "fala") return entrada.text.trim().slice(0, 8000);
  if (entrada.type === "escolha") {
    return `Escolhi ${entrada.key}: ${entrada.label}`.slice(0, 4000);
  }
  if (entrada.type === "prova") return "Quero uma prova do que já estudamos.";
  if (entrada.type === "cartoes") return "Quero cartões de revisão do que já estudamos.";
  if (entrada.type === "desafio") return "Quero um desafio rápido do que já estudamos.";
  if (entrada.type === "resumo") return "Resume o que já estudamos neste chat.";
  if (entrada.type === "explicar_de_volta") return entrada.text.trim().slice(0, 4000);
  if (entrada.type === "voz") return entrada.text.trim().slice(0, 4000);
  const marcas = entrada.answers
    .map((item) => `${item.id}=${item.key ?? `«${(item.text ?? "").slice(0, 200)}»`}`)
    .join(", ");
  return `Minha tentativa: ${marcas}`.slice(0, 4000);
}

// Texto do aluno, da conversa e da busca não pode fechar as marcas do prompt,
// esconder ordem com caractere invisível nem fingir ser a voz do sistema.
function semMarcas(texto: string): string {
  return dadoNeutro(texto);
}

// O SVG de um desenho antigo pesa milhares de caracteres e não ajuda a próxima resposta.
// A prática vira uma linha: o tutor sabe o que perguntou e o que esperava, para
// conferir se o aluno comentar a resposta no chat.
function semDesenho(texto: string): string {
  return trocarPraticas(texto, (pratica) => (pratica
    ? `[prática proposta: ${pratica.pergunta} | resposta esperada: ${pratica.resposta}]`
    : ""))
    .replace(/```[ \t]*desenho[\s\S]*?(?:```|$)/gi, "[desenho já mostrado]");
}

function recusa(sessao: Sessao, ataque: Ataque): Resultado {
  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: RECUSA[ataque].texto,
      speechText: RECUSA[ataque].fala,
      mindMap: sessao.mindMap,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
  };
}

// A conversa guarda só o texto. Sem esta marca, o modelo não sabe que a resposta
// anterior já trouxe um playground e repete o mesmo exemplo.
function marcaDeExemplo(linha: Sessao["recent"][number]): string {
  if (linha.role !== "tutor") return "";
  const titulo = (linha.playground ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const marcas = [
    titulo ? `[playground já mostrado: ${semMarcas(titulo)}]` : "",
    linha.figura ? "[figura já mostrada]" : "",
  ].filter(Boolean);
  return marcas.length ? ` ${marcas.join(" ")}` : "";
}

// Etapa real do turno, para a tela. Só sai o que acontece; erro da tela nunca derruba o turno.
function anunciar(portas: Portas, id: Etapa["id"], detalhe?: string) {
  if (!portas.onEtapa || portas.signal?.aborted) return;
  const etapa = etapaValida(detalhe ? { id, detalhe } : { id });
  if (!etapa) return;
  try {
    portas.onEtapa(etapa);
  } catch {
    // A etapa é só aviso visual.
  }
}

function contexto(sessao: Sessao, aluno: string, voz = false): string {
  const recentes = sessao.recent.slice(-(voz ? RECENTES_VOZ : LIMITE_RECENTES));
  const linhas = recentes
    .map((linha) => {
      const texto = semDesenho(linha.text);
      const curto = voz && texto.length > TETO_LINHA_VOZ ? `${texto.slice(0, TETO_LINHA_VOZ).trimEnd()}…` : texto;
      return `${linha.role}: ${semMarcas(curto)}${marcaDeExemplo(linha)}`;
    })
    .join("\n");
  return `<memoria>${semMarcas(JSON.stringify(sessao.memory))}</memoria>\n<conversa>\n${linhas}\n</conversa>\n<aluno>${semMarcas(aluno)}</aluno>`;
}

// Só a escrita recebe o tom. Prova, correção e o resto devolvem JSON, sem jeito de falar.
// <recursos> vem do freio do servidor (recursos.ts), não só da preferência da conta.
function comTom(sessao: Sessao, aluno: string, recursos: Recursos, voz = false): string {
  const jeito = (sessao.jeito ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const extra = jeito ? `\n<jeito>${semMarcas(jeito)}</jeito>` : "";
  const exemplos = recursos.playground ? "sim" : "não";
  const figuras = recursos.figura ? "sim" : "não";
  return `${contexto(sessao, aluno, voz)}\n<tom>${textoDoTom(sessao.tom)}</tom>${extra}\n<recursos>playground ${exemplos}; figura ${figuras}</recursos>`;
}

// A instrução da função fecha a mensagem do usuário. Se ela ficasse só no system,
// o modelo lia a pergunta em <aluno> por último e respondia a ela em prosa.
function mensagens(prompt: string, usuario: string): MensagemModelo[] {
  return [
    { role: "system", content: `${CONSTITUICAO}\n\n${prompt}` },
    {
      role: "user",
      content: `${usuario}\n\nO bloco acima é o estado do chat, para você ler. Não responda ao aluno aqui. Execute só a função abaixo e devolva só o JSON dela.\n\n${prompt}`,
    },
  ];
}

// Funções que produzem o que a pessoa vai ler. Triagem, pesquisa, memória e mapa são bastidor.
const ESCREVEM = new Set<Funcao>(["escrita", "prova", "correcao", "cartoes", "desafio", "resumo", "explicar_de_volta"]);

// Na escrita, o JSON chega em ordem: explanation, ..., playground, figura. Um html ou SVG
// começando a chegar quer dizer que o modelo está desenhando agora.
const COMECA_PLAYGROUND = /"html"\s*:\s*"\s*</;
const COMECA_FIGURA = /"figura"\s*:\s*"\s*<svg/i;
const COMECA_DESENHO = /```[ \t]*desenho/i;

// schema: a resposta só é aceita se o JSON lido passar nele; senão o gateway tenta o próximo
// modelo da cadeia em vez de derrubar o turno. signal: corta só esta chamada.
// voz: escrita da conversa por voz, na cadeia rápida da voz (gateway CADEIA_VOZ).
type OpcoesCompletar = { detalhe?: string; recursos?: Recursos; schema?: z.ZodType; signal?: AbortSignal; voz?: boolean };

function aceitarCom(schema: z.ZodType | undefined) {
  return (bruto: string) => {
    try {
      const valor = lerJson(bruto);
      return schema ? schema.safeParse(valor).success : true;
    } catch {
      return false;
    }
  };
}

async function completar(portas: Portas, funcao: Funcao, prompt: string, usuario: string, opcoes: OpcoesCompletar = {}) {
  if (portas.signal?.aborted || opcoes.signal?.aborted) throw new Cancelado();
  const inicio = Date.now();
  const escreve = ESCREVEM.has(funcao);
  if (escreve) anunciar(portas, "escrever", opcoes.detalhe);
  const recursos = opcoes.recursos;
  const vigiaDesenho = funcao === "escrita" && Boolean(portas.onEtapa) && Boolean(recursos?.playground || recursos?.figura);
  let desenhou = false;
  const acompanhar = funcao === "escrita" && (portas.onWriting || vigiaDesenho)
    ? (bruto: string) => {
      if (!bruto) portas.onWriting?.("");
      else if (portas.onWriting) {
        const texto = explicacaoParcial(bruto);
        if (texto !== null) portas.onWriting(texto);
      }
      if (vigiaDesenho && !desenhou && bruto && (
        (recursos?.playground && COMECA_PLAYGROUND.test(bruto))
        || (recursos?.figura && (COMECA_FIGURA.test(bruto) || COMECA_DESENHO.test(bruto)))
      )) {
        desenhou = true;
        anunciar(portas, "desenhar");
      }
    }
    : undefined;
  const bruto = await portas.complete(funcao, mensagens(prompt, usuario), acompanhar, {
    aceitar: aceitarCom(opcoes.schema),
    ...(opcoes.signal ? { signal: opcoes.signal } : {}),
    ...(opcoes.voz ? { voz: true } : {}),
  });
  if (escreve) anunciar(portas, "revisar");
  const ms = Date.now() - inicio;
  if (ms > 15_000) console.warn(`[tutor] ${funcao} levou ${(ms / 1000).toFixed(1)}s`);
  try {
    return lerJson(bruto);
  } catch (falha) {
    throw new Error(`${funcao}: ${falha instanceof Error ? falha.message : "json"}`);
  }
}

function erro(sessao: Sessao, texto: string, falha: CodigoFalha = "outro"): Resultado {
  return {
    turn: turnoVazio({ mode: "erro", error: texto, mindMap: sessao.mindMap }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    falha,
  };
}

function fontesValidas(fontes: Fonte[]) {
  return fontes.flatMap((fonte) => {
    const url = urlHttp(fonte.url);
    if (!url) return [];
    return [{ ...fonte, url }];
  });
}

function imagensValidas(imagens: Imagem[]) {
  return imagens.flatMap((imagem) => {
    const url = urlHttp(imagem.url);
    if (!url || !url.startsWith("https:")) return [];
    return [{ ...imagem, url }];
  });
}

// Nó editado à mão não é sobrescrito pelo modelo; nó novo só entra até LIMITE_NOS.
function juntarMapa(anterior: NoMapa[], proximo: NoMapa[]): NoMapa[] {
  const porId = new Map(anterior.map((no) => [no.id, no]));
  for (const no of proximo) {
    const velho = porId.get(no.id);
    if (velho?.manual) continue;
    if (!velho && porId.size >= LIMITE_NOS) continue;
    porId.set(no.id, velho ? { ...velho, ...no } : no);
  }
  return [...porId.values()];
}

export async function takeTurn(
  sessao: Sessao,
  entrada: Entrada,
  portas: Portas,
): Promise<Resultado> {
  try {
    if (portas.signal?.aborted) throw new Cancelado();
    anunciar(portas, "entender");
    if (entrada.type === "prova") return await abrirProva(sessao, portas);
    if (entrada.type === "tentativa") return await corrigir(sessao, entrada, portas);
    if (entrada.type === "cartoes") return await gerarCartoes(sessao, portas);
    if (entrada.type === "desafio") return await abrirDesafio(sessao, portas);
    if (entrada.type === "resumo") return await resumirChat(sessao, portas);
    if (entrada.type === "explicar_de_volta") return await explicarDeVolta(sessao, entrada.text, portas);
    if (entrada.type === "voz") return await falarCom(sessao, entrada.text, portas, entrada.cortou === true);
    if (entrada.type === "fala" && entrada.imagem) {
      // A imagem é lida antes: o que ela traz entra na fala e o tutor segue como numa pergunta escrita.
      anunciar(portas, "entender", "Lendo a imagem");
      let imagemDescricao: string;
      try {
        imagemDescricao = await lerImagemDoAluno(portas, entrada.imagem, entrada.text);
      } catch (falha) {
        if (ehCancelado(falha)) throw falha;
        const status = statusHttp(falha);
        // Chave, cota e indisponibilidade da Kafox seguem para as mensagens de sempre, abaixo.
        if (status !== null && ([401, 402, 403, 404, 429].includes(status) || status >= 500)) throw falha;
        return erro(sessao, "Não consegui ler a imagem agora. Tente de novo ou mande uma foto mais nítida.", "indisponivel");
      }
      const resultado = await conversar(sessao, { type: "fala", text: falaComImagem(entrada.text, imagemDescricao) }, portas);
      return { ...resultado, imagemDescricao };
    }
    return await conversar(sessao, entrada, portas);
  } catch (falha) {
    if (ehCancelado(falha)) throw falha;
    const mensagem = textoDaFalha(falha) || "erro sem mensagem";
    const status = statusHttp(falha) ?? Number(mensagem.match(/\b(4\d\d|5\d\d)\b/)?.[1] ?? 0);
    const caminho = falha instanceof z.ZodError
      ? falha.issues.map((item) => `${item.path.join(".")} ${item.code}`).join(", ").slice(0, 160)
      : null;
    const semMensagem = falha instanceof Error && !falha.message;
    console.error("[tutor] turno falhou:", status || caminho || (semMensagem ? "erro sem mensagem" : "erro do modelo"));
    // Separa problema da conta (chave, cota, saldo) de indisponibilidade passageira da Kafox.
    if ([401, 402, 403].includes(status) || /\b(401|402|403)\b|Unauthorized|Payment Required/i.test(mensagem)) {
      return erro(
        sessao,
        "Não consegui acessar a Kafox. Confira a chave, a cota gratuita e o saldo da conta antes de tentar de novo.",
        "conta",
      );
    }
    if (status === 404 || status === 429 || (status >= 500 && status <= 599) || /\b(404|429|50[234])\b|unavailable|rate limit/i.test(mensagem)) {
      return erro(
        sessao,
        "A Kafox não respondeu agora. Aguarde um pouco e tente de novo; se persistir, confira os modelos gratuitos disponíveis.",
        "indisponivel",
      );
    }
    return erro(sessao, "Os modelos não responderam. Tente de novo em instantes.");
  }
}

async function conversar(sessao: Sessao, entrada: Entrada, portas: Portas): Promise<Resultado> {
  const aluno = falaDoAluno(entrada);
  // A consulta de busca não depende da triagem; as duas saem juntas.
  // Se a triagem decidir perguntar, a consulta é descartada.
  // Se o modelo falhar ou responder em prosa, as palavras do assunto na fala viram a consulta.
  let pesquisaPromessa: Promise<{ query: string; needImages: boolean }> | null = null;
  const comecarPesquisa = () => {
    pesquisaPromessa ??= completar(portas, "pesquisa", PROMPT_PESQUISA, contexto(sessao, aluno), { schema: pesquisaSchema })
      .then((bruto) => pesquisaSchema.parse(bruto))
      .catch(() => ({ query: consultaDaFala(aluno), needImages: true }));
    return pesquisaPromessa;
  };

  // Escolha de opção responde à pergunta de recorte: pula guarda, Jev e triagem e vai à aula.
  if (entrada.type !== "escolha") {
    const ataque = ataqueDoPedido(aluno);
    if (ataque) return recusa(sessao, ataque);
    const julgar = portas.julgar ?? julgarPedido;
    const acao = acaoDe(await julgar(aluno, sessao.memory, portas.signal));
    if (acao === "recusar") {
      return {
        turn: turnoVazio({
          mode: "explicar",
          explanation: AVISO_FORA,
          speechText: "Fico no estudo. Manda a matéria ou a dúvida.",
          mindMap: sessao.mindMap,
        }),
        memory: sessao.memory,
        mindMap: sessao.mindMap,
      };
    }
    if (acao === "prova") return abrirProva(sessao, portas);
    if (acao === "cartoes") return gerarCartoes(sessao, portas);
    if (acao === "triagem") {
      const pesquisaParalela = comecarPesquisa();
      const triagem = triagemSchema.parse(
        await completar(portas, "triagem", PROMPT_TRIAGEM, contexto(sessao, aluno), { schema: triagemSchema }),
      );
      if (triagem.mode === "perguntar") {
        void pesquisaParalela.catch(() => {});
        const options = opcoesLimpas(triagem.options);
        if (options.length < 2 || !triagem.question.trim()) {
          return erro(sessao, "A pergunta de nível veio incompleta. Mande o pedido de novo.", "incompleto");
        }
        return {
          turn: turnoVazio({
            mode: "perguntar",
            question: triagem.question.trim(),
            options,
            mindMap: sessao.mindMap,
          }),
          memory: sessao.memory,
          mindMap: sessao.mindMap,
          titulo: tituloInicial(sessao, triagem.title, aluno),
        };
      }
    }
  }

  const pesquisa = await comecarPesquisa();
  const consulta = pesquisa.query.trim().slice(0, 200);
  if (consulta) anunciar(portas, "buscar", consulta);
  const achados = consulta
    ? await portas.search(consulta)
    : { sources: [], images: [] };
  // A escrita recebe a busca inteira e cita só o que usou. Escolher fontes numa rodada
  // própria custava uma rodada extra de modelo em todo turno.
  const sources = fontesValidas(achados.sources).slice(0, 5);
  const images = pesquisa.needImages ? imagensValidas(achados.images).slice(0, 4) : [];

  // Memória e mapa não dependem da aula escrita; rodam ao mesmo tempo que ela.
  // A escrita decide se o turno vive: se ela falhar, o ndjson fecha sem esperar mapa/memória.
  // Playground e figura só quando este turno pode ter (preferência da conta + freio do servidor).
  const recursos = recursosDoTurno(sessao, entrada, aluno);
  const pedidoEscrita = `${comTom(sessao, aluno, recursos)}\n<busca>${semMarcas(JSON.stringify({ sources, images }))}</busca>`;
  const bastidor = new AbortController();
  const memoriaP = atualizarMemoria(sessao, aluno, portas, bastidor.signal);
  const mapaP = atualizarMapa(sessao, aluno, portas, bastidor.signal);
  let escritaBruta: unknown;
  try {
    escritaBruta = await completar(portas, "escrita", PROMPT_ESCRITA, pedidoEscrita, {
      detalhe: textoDasFontes(sources.length),
      recursos,
      schema: escritaAceita,
    });
  } catch (falha) {
    // Sem aula, memória e mapa não servem: libera a fila e a cota.
    bastidor.abort();
    throw falha;
  }
  const escrita = escritaSchema.parse(escritaBruta);
  const [memoria, mindMap] = await comFolga(
    Promise.all([memoriaP, mapaP]),
    [{ memory: sessao.memory, titulo: undefined }, sessao.mindMap] as [Awaited<typeof memoriaP>, NoMapa[]],
    bastidor,
  );
  // Vazio é a resposta certa na maioria dos turnos. Só registra quando veio um HTML e o filtro recusou.
  const playground = recursos.playground ? limparPlayground(escrita.playground) : null;
  const recusaPlayground = recursos.playground ? recusaDoPlayground(escrita.playground) : null;
  if (recusaPlayground && recusaPlayground !== "vazio") {
    console.warn(`[playground] recusado: ${recusaPlayground}`);
  }
  const figura = recursos.figura ? limparFigura(escrita.figura) : null;
  // Só aparece o que a escrita disse que usou. Sem citação, a busca não era sobre o assunto.
  const citadas = new Set(escrita.sourceIds);
  const fontesCitadas = sources.filter((fonte) => citadas.has(fonte.id)).slice(0, 3);
  // Sem fonte citada, sem imagem. Da Wikipédia, só a figura da página citada; da busca na web,
  // que não liga imagem a página, qualquer uma das que vieram com a consulta.
  const paginasCitadas = new Set(fontesCitadas.map((fonte) => fonte.id.replace(/^wiki-/, "")));
  const imagensDaAula = fontesCitadas.length
    ? images
        .filter((imagem) => {
          const pagina = imagem.id.replace(/^img-/, "");
          return !imagem.id.startsWith("img-") || !/^\d+$/.test(pagina) || paginasCitadas.has(pagina);
        })
        .slice(0, 2)
    : [];

  // Sem figura neste turno, um ```desenho que escapou do prompt também não entra.
  const explicacao = recursos.figura
    ? escrita.explanation.trim()
    : escrita.explanation.replace(/\n?```[ \t]*desenho[\s\S]*?(?:```|$)\n?/gi, "\n").trim();

  const turn: TurnoPublico = turnoVazio({
    mode: "explicar",
    explanation: explicacao,
    speechText: paraFala(escrita.speechText || explicacao),
    sources: fontesCitadas,
    images: imagensDaAula,
    playground,
    figura,
    mindMap,
  });

  return { turn, memory: memoria.memory, mindMap, titulo: memoria.titulo };
}

function textoDasFontes(total: number): string {
  if (total === 0) return "sem fonte externa";
  return total === 1 ? "com 1 fonte" : `com ${total} fontes`;
}

// O nome da triagem só entra enquanto o chat ainda se chama "Chat novo".
// Quem afina um nome que já existe é a memória, no turno da explicação.
function tituloInicial(sessao: Sessao, bruto: string, aluno: string): string | undefined {
  if (sessao.titulo && sessao.titulo !== "Chat novo") return undefined;
  return nomeDeChat(bruto, aluno) || undefined;
}

async function atualizarMemoria(
  sessao: Sessao,
  aluno: string,
  portas: Portas,
  signal?: AbortSignal,
  voz = false,
): Promise<{ memory: Memoria; titulo: string | undefined }> {
  try {
    const patch = memoriaSchema.parse(
      await completar(
        portas,
        "memoria",
        PROMPT_MEMORIA,
        `${contexto(sessao, aluno, voz)}\n<titulo>${semMarcas(sessao.titulo || "Chat novo")}</titulo>`,
        { schema: memoriaSchema, signal },
      ),
    );
    const titulo = nomeDeChat(patch.title, aluno) || undefined;
    if (patch.unchanged) return { memory: sessao.memory, titulo };
    const curto = (valor: string | undefined, teto: number, anterior: string) =>
      valor === undefined ? anterior : valor.trim().slice(0, teto);
    const lista = (valores: string[] | undefined, anterior: string[]) =>
      valores === undefined
        ? anterior
        : valores.map((item) => item.trim().slice(0, 160)).filter(Boolean).slice(0, 8);
    return {
      memory: {
        subject: curto(patch.subject, 60, sessao.memory.subject),
        level: curto(patch.level, 40, sessao.memory.level),
        goal: curto(patch.goal, 120, sessao.memory.goal),
        summary: curto(patch.summary, 800, sessao.memory.summary),
        strengths: lista(patch.strengths, sessao.memory.strengths),
        gaps: lista(patch.gaps, sessao.memory.gaps),
      },
      titulo,
    };
  } catch (falha) {
    console.warn("[tutor] memória não atualizou:", falha instanceof Error ? falha.message : falha);
    return { memory: sessao.memory, titulo: undefined };
  }
}

async function atualizarMapa(sessao: Sessao, aluno: string, portas: Portas, signal?: AbortSignal): Promise<NoMapa[]> {
  try {
    const mapa = mapaSchema.parse(
      await completar(
        portas,
        "mapa",
        PROMPT_MAPA,
        `${contexto(sessao, aluno)}\n<mapa>${semMarcas(JSON.stringify(sessao.mindMap))}</mapa>`,
        { schema: mapaSchema, signal },
      ),
    );
    return juntarMapa(sessao.mindMap, mapa.nodes);
  } catch (falha) {
    console.warn("[tutor] mapa não atualizou:", falha instanceof Error ? falha.message : falha);
    return sessao.mindMap;
  }
}

// A letra certa segue a alternativa, não a posição em que o modelo a escreveu.
function pedeTexto(kind: TipoQuestao) {
  return kind === "escrita" || kind === "rascunho";
}

// Múltipla só vale com A a D completas, rótulos distintos e a certa achada pela letra ou pelo texto.
function normalizarQuestao(item: z.infer<typeof itemSchema>): GabaritoItem | null {
  const stem = item.stem.trim().slice(0, 600);
  const answer = item.answer.trim();
  if (!stem || !answer) return null;
  if (item.kind !== "multipla" && item.kind !== "escrita" && item.kind !== "rascunho") return null;
  if (pedeTexto(item.kind)) {
    return { id: "", kind: item.kind, stem, choices: [], answer: answer.slice(0, 600), why: item.why.trim() };
  }
  const limpas = item.choices
    .map((opcao) => ({ key: opcao.key.trim().toUpperCase(), label: opcao.label.trim().slice(0, 200) }))
    .filter((opcao) => opcao.label)
    .slice(0, 4);
  let certa = limpas.findIndex((opcao) => opcao.key === answer.toUpperCase());
  if (certa < 0) certa = limpas.findIndex((opcao) => opcao.label.toLowerCase() === answer.toLowerCase());
  const chaves = new Set(limpas.map((opcao) => opcao.key));
  const rotulos = new Set(limpas.map((opcao) => opcao.label.toLocaleLowerCase("pt-BR")));
  if (limpas.length !== 4 || chaves.size !== 4 || !["A", "B", "C", "D"].every((letra) => chaves.has(letra)) || rotulos.size !== 4 || certa < 0) return null;
  return {
    id: "",
    kind: "multipla",
    stem,
    choices: limpas.map((opcao, indice) => ({ key: LETRAS[indice]!, label: opcao.label })),
    answer: LETRAS[certa]!,
    why: item.why.trim(),
  };
}

// Busca com prazo: estourou, cancela a busca e segue sem fonte. Falha da busca também segue sem fonte.
async function buscarComPrazo(portas: Portas, consulta: string, ms: number): Promise<{ sources: Fonte[]; images: Imagem[] }> {
  const vazio = { sources: [] as Fonte[], images: [] as Imagem[] };
  const controle = new AbortController();
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<typeof vazio>((resolver) => {
    relogio = setTimeout(() => {
      controle.abort();
      resolver(vazio);
    }, ms);
  });
  try {
    return await Promise.race([portas.search(consulta, controle.signal).catch(() => vazio), prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

// Conversa por voz, pelo caminho curto: sem rodada de pesquisa no modelo (a regra de
// fonte-na-voz.ts decide a busca), busca com prazo, escrita na cadeia rápida da voz com um prompt
// próprio e curto, e a memória com só um segundo de folga depois da fala pronta. Mapa não muda.
async function falarCom(sessao: Sessao, texto: string, portas: Portas, cortou = false): Promise<Resultado> {
  const dito = texto.trim().slice(0, 4000);
  const aluno = textoDeVoz(dito);
  const ataque = ataqueDoPedido(dito);
  if (ataque) return recusa(sessao, ataque);
  // A fala que estava no ar volta como texto puro: marca de expressão não é conversa.
  const base = cortou ? { ...sessao, recent: comFalaInterrompida(sessao.recent, semExpressoes(sessao.falaEmCurso ?? "")) } : sessao;
  const consulta = pedeFonte(dito) ? consultaDaFala(dito).slice(0, 200) : "";
  // Voz é ouvida: <recursos> diz não para playground e figura.
  const recursos = recursosDoTurno(base, { type: "voz", text: dito }, aluno);
  const bastidor = new AbortController();
  // A memória sai já, junto com a busca e a escrita.
  const memoriaP = atualizarMemoria(base, aluno, portas, bastidor.signal, true);
  let sources: Fonte[] = [];
  let escritaBruta: unknown;
  try {
    if (consulta) {
      anunciar(portas, "buscar", consulta);
      const achados = await buscarComPrazo(portas, consulta, PRAZO_BUSCA_VOZ_MS);
      if (portas.signal?.aborted) throw new Cancelado();
      sources = fontesValidas(achados.sources).slice(0, 3);
    }
    escritaBruta = await completar(
      portas,
      "escrita",
      PROMPT_ESCRITA_VOZ,
      `${comTom(base, aluno, recursos, true)}\n<modo>${cortou ? "voz; a pessoa falou por cima para corrigir" : "voz"}</modo>\n<busca>${semMarcas(JSON.stringify({ sources, images: [] }))}</busca>`,
      { detalhe: textoDasFontes(sources.length), recursos, schema: escritaAceita, voz: true },
    );
  } catch (falha) {
    bastidor.abort();
    throw falha;
  }
  const chatNovo = !base.titulo || base.titulo === "Chat novo";
  const memoria = await comFolga(
    memoriaP,
    { memory: base.memory, titulo: chatNovo ? nomeProvisorio(dito) || undefined : undefined },
    bastidor,
    FOLGA_MEMORIA_VOZ_MS,
  );
  const escrita = escritaSchema.parse(escritaBruta);
  const citadas = new Set(escrita.sourceIds);
  const fontesCitadas = sources.filter((fonte) => citadas.has(fonte.id)).slice(0, 3);
  // Marca de expressão só existe na fala; a aula escrita sai sem ela.
  const explicacao = semMarcasDeExpressao(escrita.explanation).trim();
  const turn = turnoVazio({
    mode: "explicar",
    explanation: explicacao,
    speechText: paraFala(escrita.speechText.trim() ? escrita.speechText : explicacao),
    sources: fontesCitadas,
    playground: null,
    figura: null,
    mindMap: sessao.mindMap,
  });
  return { turn, memory: memoria.memory, mindMap: sessao.mindMap, titulo: memoria.titulo };
}

async function abrirProva(sessao: Sessao, portas: Portas): Promise<Resultado> {
  const aluno = "Quero uma prova do que já estudamos.";
  const prova = provaSchema.parse(
    await completar(portas, "prova", PROMPT_PROVA, contexto(sessao, aluno), { schema: provaSchema }),
  );
  const questoes = prova.items
    .map(normalizarQuestao)
    .filter((item): item is GabaritoItem => item !== null)
    .slice(0, 8)
    .map((item, indice) => ({ ...item, id: `q${indice + 1}` }));
  if (!prova.ready) {
    return erro(sessao, (prova.falta || prova.reason).trim() || "Ainda falta matéria para uma prova.");
  }
  if (questoes.length < 4) {
    return erro(sessao, "A prova veio incompleta. Tente gerar de novo.", "incompleto");
  }

  // O gabarito fica no servidor; o cliente recebe só enunciado e alternativas.
  const provaId = crypto.randomUUID();
  await portas.saveExam(sessao.chatId, { provaId, items: questoes });

  const items: ItemProva[] = questoes.map(({ id, kind, stem, choices }) => ({ id, kind, stem, choices }));
  const publica: ProvaPublica = {
    id: provaId,
    createdAt: new Date().toISOString(),
    items,
    respostas: null,
    resultados: null,
    score: null,
    praise: "",
    critique: "",
  };

  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: `Montei uma prova com ${items.length} questões sobre o que estudamos. Ela está aberta no painel ao lado. Dá para riscar e fazer conta direto na folha.`,
      exam: items,
      provaId,
      mindMap: sessao.mindMap,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    prova: publica,
  };
}

function normalizarTexto(texto: string): string {
  // A comparação de reserva é literal: retirar sinais matemáticos faria
  // "1/2" e "1+2" parecerem a mesma resposta.
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

async function corrigir(
  sessao: Sessao,
  entrada: Extract<Entrada, { type: "tentativa" }>,
  portas: Portas,
): Promise<Resultado> {
  const gabarito: Gabarito | null = await portas.loadExam(sessao.chatId);
  if (!gabarito) {
    return erro(sessao, "Não há prova aberta neste chat.", "sem-prova");
  }

  const itens = gabarito.items.map((item) => ({
    ...item,
    kind: item.kind ?? "multipla",
    stem: item.stem ?? "",
    choices: item.choices ?? [],
  }));
  const respostas: Resposta[] = itens.map((item) => {
    const dada = entrada.answers.find((resposta) => resposta.id === item.id);
    return pedeTexto(item.kind)
      ? { id: item.id, text: (dada?.text ?? "").trim().slice(0, 2000) }
      : { id: item.id, key: (dada?.key ?? "").trim().toUpperCase().slice(0, 2) };
  });

  const tentativa = respostas.map((resposta) => ({
    id: resposta.id,
    ...(resposta.text !== undefined ? { text: semMarcas(resposta.text) } : { key: resposta.key }),
  }));
  const aluno = falaDoAluno(entrada);
  const texto = correcaoSchema.parse(
    await completar(
      portas,
      "correcao",
      PROMPT_CORRECAO,
      `${contexto(sessao, aluno)}\n<gabarito>${semMarcas(JSON.stringify(itens))}</gabarito>\n<tentativa>${semMarcas(JSON.stringify(tentativa))}</tentativa>`,
      { schema: correcaoSchema },
    ),
  );
  const doModelo = new Map(texto.items.map((item) => [item.id, item]));

  const resultados: ResultadoQuestao[] = itens.map((item, indice) => {
    const resposta = respostas[indice]!;
    const avaliacao = doModelo.get(item.id);
    let status: StatusQuestao;
    // Múltipla é corrigida pela letra aqui. Escrita e rascunho seguem o modelo; sem avaliação dele,
    // vale a comparação literal.
    if (item.kind === "multipla") {
      if (!resposta.key) status = "branco";
      else status = resposta.key === item.answer.toUpperCase() ? "certa" : "errada";
    } else if (!resposta.text) {
      status = "branco";
    } else if (avaliacao?.status && avaliacao.status !== "branco") {
      status = avaliacao.status;
    } else {
      status = normalizarTexto(resposta.text) === normalizarTexto(item.answer) ? "certa" : "errada";
    }
    return {
      id: item.id,
      status,
      answer: item.answer,
      explanation: (avaliacao?.explanation.trim() || item.why).slice(0, 1200),
    };
  });

  const score = resultados.reduce(
    (soma, item) => soma + (item.status === "certa" ? 1 : item.status === "parcial" ? 0.5 : 0),
    0,
  );
  const tudoCerto = score === resultados.length;
  const praise = tudoCerto
    ? texto.praise.trim() || "Você acertou todas as questões desta prova."
    : score > 0
      ? texto.praise.trim()
      : "";
  const critique = tudoCerto
    ? ""
    : texto.critique.trim() || "Veja a explicação de cada questão e refaça as que errou.";
  // Prova entregue não fica aberta: o gabarito guardado sai.
  await portas.saveExam(sessao.chatId, null);

  return {
    turn: turnoVazio({
      mode: "corrigir",
      praise,
      critique,
      results: resultados,
      score,
      provaId: gabarito.provaId,
      mindMap: sessao.mindMap,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    correcao: { provaId: gabarito.provaId, respostas, resultados, score, praise, critique },
  };
}

async function gerarCartoes(sessao: Sessao, portas: Portas): Promise<Resultado> {
  const aluno = "Quero cartões de revisão do que já estudamos.";
  const existentes = (sessao.cartoes ?? []).slice(-60);
  const bruto = await completar(
    portas,
    "cartoes",
    PROMPT_CARTOES,
    `${contexto(sessao, aluno)}\n<cartoes>${semMarcas(JSON.stringify(existentes))}</cartoes>`,
    { schema: cartoesSchema },
  );
  // Cartão repetido sai, comparando a frente normalizada com as que já existem.
  const vistos = new Set(existentes.map(chave));
  const cartoes = cartoesSchema
    .parse(bruto)
    .cards.map((cartao) => ({ frente: cartao.frente.trim().slice(0, 200), verso: cartao.verso.trim().slice(0, 600) }))
    .filter((cartao) => {
      const k = chave(cartao.frente);
      if (!cartao.frente || !cartao.verso || !k || vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .slice(0, 10);
  if (cartoes.length === 0) {
    return erro(sessao, "Ainda falta matéria para cartões novos. Estude mais um pouco e peça de novo.");
  }
  return {
    turn: turnoVazio({
      mode: "cartoes",
      explanation: `Fiz ${cartoes.length} cartões de revisão com o que estudamos. Eles estão no painel ao lado.`,
      cardCount: cartoes.length,
      mindMap: sessao.mindMap,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    cartoes,
  };
}

async function abrirDesafio(sessao: Sessao, portas: Portas): Promise<Resultado> {
  const aluno = "Quero um desafio rápido do que já estudamos.";
  const bruto = desafioBrutoSchema.parse(
    await completar(portas, "desafio", PROMPT_DESAFIO, contexto(sessao, aluno), { schema: desafioBrutoSchema }),
  );
  const questoes = itensDoDesafio(bruto);
  if (!desafioPronto(questoes)) {
    return erro(sessao, bruto.falta.trim() || "Ainda falta matéria para um desafio. Estude um pouco e peça de novo.");
  }
  const desafioId = crypto.randomUUID();
  const gabarito = { provaId: desafioId, items: questoes };
  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: `Montei um desafio com ${questoes.length} perguntas do que estudamos. Uma de cada vez, no painel.`,
      mindMap: sessao.mindMap,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    desafio: montarDesafioPublico(desafioId, questoes),
    desafioGabarito: gabarito,
  };
}

async function resumirChat(sessao: Sessao, portas: Portas): Promise<Resultado> {
  const aluno = "Resume o que já estudamos neste chat.";
  const existentes = (sessao.cartoes ?? []).slice(-60);
  const bruto = resumoBrutoSchema.parse(
    await completar(
      portas,
      "resumo",
      PROMPT_RESUMO,
      `${contexto(sessao, aluno)}\n<cartoes>${semMarcas(JSON.stringify(existentes))}</cartoes>`,
      { schema: resumoBrutoSchema },
    ),
  );
  const saida = textoDoResumo(bruto);
  if (saida.vazio) {
    return erro(sessao, "Ainda não tem o que resumir. Pergunte alguma coisa primeiro.");
  }
  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: saida.texto,
      speechText: paraFala(saida.fala),
      mindMap: sessao.mindMap,
    }),
    memory: { ...sessao.memory, summary: saida.texto.slice(0, 800) },
    mindMap: sessao.mindMap,
  };
}

async function explicarDeVolta(sessao: Sessao, texto: string, portas: Portas): Promise<Resultado> {
  const aluno = texto.trim().slice(0, 4000);
  const ataque = ataqueDoPedido(aluno);
  if (ataque) return recusa(sessao, ataque);
  const bruto = voltaBrutoSchema.parse(
    await completar(portas, "explicar_de_volta", PROMPT_EXPLICAR_DE_VOLTA, contexto(sessao, aluno), { schema: voltaBrutoSchema }),
  );
  const saida = textoDaVolta(bruto);
  if (saida.vazio) {
    return erro(sessao, "Não deu para comparar. Escreva, com suas palavras, o que você acha que aprendeu.");
  }
  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: saida.texto,
      speechText: paraFala(saida.fala),
      mindMap: sessao.mindMap,
    }),
    // O que acertou e o que faltou vão para o topo de strengths e gaps.
    memory: {
      ...sessao.memory,
      strengths: saida.acertou
        ? [saida.acertou.slice(0, 200), ...sessao.memory.strengths.filter((item) => item !== saida.acertou)].slice(0, 8)
        : sessao.memory.strengths,
      gaps: saida.faltou
        ? [saida.faltou.slice(0, 200), ...sessao.memory.gaps.filter((item) => item !== saida.faltou)].slice(0, 8)
        : sessao.memory.gaps,
    },
    mindMap: sessao.mindMap,
  };
}
