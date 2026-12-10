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
  PROMPT_CONSERTO_PLAYGROUND,
  LEMBRETE_ESCRITA,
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
import { explicacaoParcial, semAbertura } from "./explicacao-parcial";
import { nomeDeChat, nomeProvisorio } from "./titulo";
import { pedeFonte } from "./fonte-na-voz";
import { destaqueDaVoz, ehConta, formaDaVoz, formaLiberada, limparDestaque } from "./destaque";
import { semExpressoes } from "@/lib/voz/expressao";
import { semMarcasDeExpressao } from "@/lib/voz/fala";
import { formaValida } from "@/lib/voz/formas";
import { limparFigura, limparPlayground, recusaDoPlayground } from "./artefato";
import { revisarPlayground } from "./revisar-playground";
import { textoDoTom } from "./tom";
import { ataqueDoPedido, dadoNeutro, RECUSA, type Ataque } from "./guarda";
import { falaComImagem, lerImagemDoAluno, type LeituraDaImagem } from "./visao";
import { arquivosNoPedido, falaComArquivo } from "@/lib/arquivos/prompt";
import type { ArquivoLido } from "@/lib/arquivos/texto";
import { continuaAula, pedePlayground, recursosDoTurno, type Recursos } from "./recursos";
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
  Playground,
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
import { etapaValida, textoDosCartoes, turnoVazio } from "./types";

const LETRAS = ["A", "B", "C", "D", "E"];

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
  destaque: z.string().nullable().optional().catch(null),
  forma: z.string().nullable().optional().catch(null),
});

const escritaAceita = escritaSchema.refine((escrita) => escrita.explanation.trim().length > 0);

const FOLGA_BASTIDOR_MS = 8_000;

const FOLGA_MEMORIA_VOZ_MS = 1_000;

const PRAZO_BUSCA_VOZ_MS = 2_500;

const RECENTES_VOZ = 8;
const TETO_LINHA_VOZ = 700;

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

function falaDoAluno(entrada: Entrada): string {
  if (entrada.type === "fala") return (entrada.arquivo ? falaComArquivo(entrada.text, entrada.arquivo) : entrada.text.trim()).slice(0, 8000);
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

function semMarcas(texto: string): string {
  return dadoNeutro(texto);
}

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
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
  };
}

function marcaDeExemplo(linha: Sessao["recent"][number]): string {
  if (linha.role !== "tutor") return "";
  const titulo = (linha.playground ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const forma = formaValida(linha.forma);
  const marcas = [
    titulo ? `[playground já mostrado: ${semMarcas(titulo)}]` : "",
    linha.figura ? "[figura já mostrada]" : "",
    forma ? `[forma já mostrada: ${forma}]` : "",
  ].filter(Boolean);
  return marcas.length ? ` ${marcas.join(" ")}` : "";
}

function anunciar(portas: Portas, id: Etapa["id"], detalhe?: string) {
  if (!portas.onEtapa || portas.signal?.aborted) return;
  const etapa = etapaValida(detalhe ? { id, detalhe } : { id });
  if (!etapa) return;
  try {
    portas.onEtapa(etapa);
  } catch {
  }
}

function contexto(sessao: Sessao, aluno: string, voz = false, comMapa = true): string {
  const recentes = sessao.recent.slice(-(voz ? RECENTES_VOZ : LIMITE_RECENTES));
  const linhas = recentes
    .map((linha) => {
      const texto = semDesenho(linha.text);
      const curto = voz && texto.length > TETO_LINHA_VOZ ? `${texto.slice(0, TETO_LINHA_VOZ).trimEnd()}…` : texto;
      return `${linha.role}: ${semMarcas(curto)}${marcaDeExemplo(linha)}`;
    })
    .join("\n");
  const arvore = comMapa ? mapaComoTexto(limparMapa(sessao.mindMap)) : "";
  const mapa = arvore ? `\n<mapa>\n${semMarcas(arvore)}\n</mapa>` : "";
  const preparo = sessao.vestibular ? `<vestibular>\n${semMarcas(sessao.vestibular)}\n</vestibular>\n` : "";
  return `${preparo}<memoria>${semMarcas(JSON.stringify(sessao.memory))}</memoria>${mapa}\n<conversa>\n${linhas}\n</conversa>\n<aluno>${semMarcas(aluno)}</aluno>`;
}

function comArquivos(sessao: Sessao, pedido: string, atual?: ArquivoLido): string {
  return `${arquivosNoPedido(sessao.recent.slice(-LIMITE_RECENTES), atual)}${pedido}`;
}

function comTom(sessao: Sessao, aluno: string, recursos: Recursos, voz = false, forma = false): string {
  const jeito = (sessao.jeito ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const extra = jeito ? `\n<jeito>${semMarcas(jeito)}</jeito>` : "";
  const exemplos = recursos.playground ? "sim" : "não";
  const figuras = recursos.figura ? "sim" : "não";
  const formas = voz ? `; forma ${forma ? "sim" : "não"}` : "";
  return `${contexto(sessao, aluno, voz)}\n<tom>${textoDoTom(sessao.tom)}</tom>${extra}\n<recursos>playground ${exemplos}; figura ${figuras}${formas}</recursos>`;
}

function mensagens(prompt: string, usuario: string, fecho = prompt): MensagemModelo[] {
  return [
    { role: "system", content: `${CONSTITUICAO}\n\n${prompt}` },
    {
      role: "user",
      content: `${usuario}\n\nO bloco acima é o estado do chat, para você ler. Não responda ao aluno aqui. Execute só a função abaixo e devolva só o JSON dela.\n\n${fecho}`,
    },
  ];
}

const ESCREVEM = new Set<Funcao>(["escrita", "prova", "correcao", "cartoes", "desafio", "resumo", "explicar_de_volta"]);

const COMECA_PLAYGROUND = /"html"\s*:\s*"\s*</;
const COMECA_FIGURA = /"figura"\s*:\s*"\s*<svg/i;
const COMECA_DESENHO = /```[ \t]*desenho/i;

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
  const fecho = prompt === PROMPT_ESCRITA ? LEMBRETE_ESCRITA : prompt;
  const bruto = await portas.complete(funcao, mensagens(prompt, usuario, fecho), acompanhar, {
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

const consertoSchema = z.object({ html: z.string() });

async function playgroundRevisado(playground: Playground | null, portas: Portas): Promise<Playground | null> {
  if (!playground) return null;
  const problemas = revisarPlayground(playground.html);
  if (!problemas.length) return playground;
  console.warn(`[playground] revisão: ${problemas.length} problema(s); pedindo conserto`);
  anunciar(portas, "revisar", "consertando o exemplo");
  try {
    const bruto = await completar(
      portas,
      "conserto",
      PROMPT_CONSERTO_PLAYGROUND,
      `<playground>${JSON.stringify({ title: playground.title, html: playground.html })}</playground>\n<problemas>\n- ${problemas.join("\n- ")}\n</problemas>`,
      { schema: consertoSchema },
    );
    const consertado = limparPlayground({ title: playground.title, html: consertoSchema.parse(bruto).html });
    if (consertado && !revisarPlayground(consertado.html).length) return consertado;
    console.warn("[playground] conserto não resolveu; o exemplo sai");
  } catch (falha) {
    if (ehCancelado(falha)) throw falha;
    console.warn("[playground] conserto falhou; o exemplo sai");
  }
  return null;
}

function erro(sessao: Sessao, texto: string, falha: CodigoFalha = "outro"): Resultado {
  return {
    turn: turnoVazio({ mode: "erro", error: texto }),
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

const FERRAMENTA_NO_MAPA = /^(?:playground|simula\w*|desenho|figura|ilustra\w*|calculadora|rascunho|pratica|exercicio|questao|questoes|cartoes|cartao|flashcards?|exemplos?|nao entendi|duvida sobre)\b/;
const SO_PEDIDO_NO_MAPA = /^(?:prova|resumo|revisao|desafio|contas?|pergunta|duvidas?|aula|explicacao|grafico|teste|chat|introducao|conclusao)$/;

function ehFerramenta(titulo: string): boolean {
  const texto = titulo.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  return !texto || FERRAMENTA_NO_MAPA.test(texto) || SO_PEDIDO_NO_MAPA.test(texto);
}

export function limparMapa(nos: NoMapa[]): NoMapa[] {
  const fora = new Map(nos.filter((no) => !no.manual && ehFerramenta(no.title)).map((no) => [no.id, no.parentId]));
  if (!fora.size) return nos;
  const subir = (pai: string | null): string | null => {
    for (let passo = 0; pai && fora.has(pai) && passo < 32; passo++) pai = fora.get(pai) ?? null;
    return pai;
  };
  return nos.filter((no) => !fora.has(no.id)).map((no) => (fora.has(no.parentId ?? "") ? { ...no, parentId: subir(no.parentId) } : no));
}

const TETO_MAPA_TEXTO = 40;
export function mapaComoTexto(nos: NoMapa[]): string {
  const filhos = new Map<string | null, NoMapa[]>();
  const ids = new Set(nos.map((no) => no.id));
  for (const no of nos) {
    const pai = no.parentId && ids.has(no.parentId) ? no.parentId : null;
    filhos.set(pai, [...(filhos.get(pai) ?? []), no]);
  }
  const linhas: string[] = [];
  const visitados = new Set<string>();
  const andar = (pai: string | null, fundo: number) => {
    for (const no of filhos.get(pai) ?? []) {
      if (linhas.length >= TETO_MAPA_TEXTO || visitados.has(no.id)) return;
      visitados.add(no.id);
      linhas.push(`${"  ".repeat(Math.min(fundo, 4))}- ${no.title.slice(0, 60)} (${no.mastery})`);
      andar(no.id, fundo + 1);
    }
  };
  andar(null, 0);
  return linhas.join("\n");
}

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
    anunciar(portas, "entender", entrada.type === "fala" && entrada.arquivo ? "Lendo o arquivo" : undefined);
    if (entrada.type === "prova") return await abrirProva(sessao, portas);
    if (entrada.type === "tentativa") return await corrigir(sessao, entrada, portas);
    if (entrada.type === "cartoes") return await gerarCartoes(sessao, portas);
    if (entrada.type === "desafio") return await abrirDesafio(sessao, portas);
    if (entrada.type === "resumo") return await resumirChat(sessao, portas);
    if (entrada.type === "explicar_de_volta") return await explicarDeVolta(sessao, entrada.text, portas);
    if (entrada.type === "voz") return await falarCom(sessao, entrada.text, portas, entrada.cortou === true);
    if (entrada.type === "fala" && entrada.imagem) {
      anunciar(portas, "entender", "Lendo a imagem");
      let leitura: LeituraDaImagem;
      try {
        leitura = await lerImagemDoAluno(portas, entrada.imagem, entrada.text);
      } catch (falha) {
        if (ehCancelado(falha)) throw falha;
        const status = statusHttp(falha);
        if (status !== null && ([401, 402, 403, 404, 429].includes(status) || status >= 500)) throw falha;
        return erro(sessao, "Não consegui ler a imagem agora. Tente de novo ou mande uma foto mais nítida.", "indisponivel");
      }
      if (!leitura.legivel || leitura.vazia) {
        return erro(sessao, "A foto ficou borrada, escura ou cortada. Tire outra com mais luz e a folha inteira.", "incompleto");
      }
      const imagemDescricao = leitura.descricao;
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
  const arquivo = entrada.type === "fala" ? entrada.arquivo : undefined;
  const seguimento = entrada.type === "fala" && !entrada.imagem && !arquivo && continuaAula(sessao.recent, aluno);
  const pedePlay = pedePlayground(aluno);
  if (seguimento) anunciar(portas, "entender", pedePlay ? "quer um playground do que já viu" : "continuação da aula");
  let pesquisaPromessa: Promise<{ query: string; needImages: boolean }> | null = null;
  const comecarPesquisa = () => {
    if (seguimento) pesquisaPromessa ??= Promise.resolve({ query: "", needImages: false });
    pesquisaPromessa ??= completar(portas, "pesquisa", PROMPT_PESQUISA, contexto(sessao, aluno), { schema: pesquisaSchema })
      .then((bruto) => pesquisaSchema.parse(bruto))
      .catch(() => ({ query: consultaDaFala(aluno), needImages: true }));
    return pesquisaPromessa;
  };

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
        }),
        memory: sessao.memory,
        mindMap: sessao.mindMap,
      };
    }
    if (acao === "prova") return abrirProva(sessao, portas, arquivo);
    if (acao === "cartoes") return gerarCartoes(sessao, portas, arquivo);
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
            question: semAbertura(triagem.question).trim(),
            options,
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
  if (consulta) anunciar(portas, "buscar", `“${consulta}”`);
  const achados = consulta
    ? await portas.search(consulta)
    : { sources: [], images: [] };
  const sources = fontesValidas(achados.sources).slice(0, 5);
  const images = pesquisa.needImages ? imagensValidas(achados.images).slice(0, 4) : [];

  const recursos = recursosDoTurno(sessao, entrada, aluno);
  const pedidoEscrita = comArquivos(sessao, `${comTom(sessao, aluno, recursos)}\n<busca>${semMarcas(JSON.stringify({ sources, images }))}</busca>`, arquivo);
  const bastidor = new AbortController();
  const memoriaP = atualizarMemoria(sessao, aluno, portas, bastidor.signal);
  const mapaP = seguimento ? Promise.resolve(limparMapa(sessao.mindMap)) : atualizarMapa(sessao, aluno, portas, bastidor.signal);
  let escritaBruta: unknown;
  try {
    escritaBruta = await completar(portas, "escrita", PROMPT_ESCRITA, pedidoEscrita, {
      detalhe: detalheDaEscrita(sources.length, Boolean(consulta), seguimento, recursos.playground && pedePlay),
      recursos,
      schema: escritaAceita,
    });
  } catch (falha) {
    bastidor.abort();
    throw falha;
  }
  const escrita = escritaSchema.parse(escritaBruta);
  const fontesDaResposta = fontesDoTurno(sources, escrita.sourceIds);
  if (sources.length && !fontesDaResposta.length) {
    anunciar(portas, "escrever", detalheDaEscrita(0, true, false, recursos.playground && pedePlay, true));
  }
  const [memoria, mindMap] = await comFolga(
    Promise.all([memoriaP, mapaP]),
    [{ memory: sessao.memory, titulo: undefined }, sessao.mindMap] as [Awaited<typeof memoriaP>, NoMapa[]],
    bastidor,
  );
  const recusaPlayground = recursos.playground ? recusaDoPlayground(escrita.playground) : null;
  if (recusaPlayground && recusaPlayground !== "vazio") {
    console.warn(`[playground] recusado: ${recusaPlayground}`);
  }
  const playground = recursos.playground ? await playgroundRevisado(limparPlayground(escrita.playground), portas) : null;
  const figura = recursos.figura ? limparFigura(escrita.figura) : null;
  const fontesCitadas = fontesDoTurno(sources, escrita.sourceIds).filter((fonte) => fonte.citada);
  const paginasCitadas = new Set(fontesCitadas.map((fonte) => fonte.id.replace(/^wiki-/, "")));
  const imagensDaAula = fontesCitadas.length
    ? images
        .filter((imagem) => {
          const pagina = imagem.id.replace(/^img-/, "");
          return !imagem.id.startsWith("img-") || !/^\d+$/.test(pagina) || paginasCitadas.has(pagina);
        })
        .slice(0, 2)
    : [];

  const aula = semAbertura(escrita.explanation);
  const explicacao = recursos.figura
    ? aula.trim()
    : aula.replace(/\n?```[ \t]*desenho[\s\S]*?(?:```|$)\n?/gi, "\n").trim();

  const turn: TurnoPublico = turnoVazio({
    mode: "explicar",
    explanation: explicacao,
    speechText: paraFala(semAbertura(escrita.speechText) || explicacao),
    sources: fontesDaResposta,
    images: imagensDaAula,
    playground,
    figura,
  });

  return { turn, memory: memoria.memory, mindMap, titulo: memoria.titulo };
}

export function fontesDoTurno(consultadas: Fonte[], sourceIds: readonly string[]): Fonte[] {
  const citadas = new Set(sourceIds);
  const marcadas = consultadas.map((fonte) => ({ ...fonte, citada: citadas.has(fonte.id) }));
  if (!marcadas.some((fonte) => fonte.citada)) return [];
  return [...marcadas.filter((fonte) => fonte.citada), ...marcadas.filter((fonte) => !fonte.citada)];
}

function detalheDaEscrita(fontes: number, buscou: boolean, seguimento = false, playground = false, naoServiram = false): string {
  const base = fontes
    ? fontes === 1 ? "com 1 fonte" : `com ${fontes} fontes`
    : naoServiram ? "sem usar as fontes achadas"
    : seguimento ? "com o que já foi visto"
    : buscou ? "a busca não trouxe fonte boa"
    : "sem precisar de busca";
  return playground ? `${base}, com playground` : base;
}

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
        `${contexto(sessao, aluno, false, false)}\n<mapa>${semMarcas(JSON.stringify(limparMapa(sessao.mindMap)))}</mapa>`,
        { schema: mapaSchema, signal },
      ),
    );
    return limparMapa(juntarMapa(sessao.mindMap, mapa.nodes));
  } catch (falha) {
    console.warn("[tutor] mapa não atualizou:", falha instanceof Error ? falha.message : falha);
    return sessao.mindMap;
  }
}

function pedeTexto(kind: TipoQuestao) {
  return kind === "escrita" || kind === "rascunho";
}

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
    .slice(0, 5);
  let certa = limpas.findIndex((opcao) => opcao.key === answer.toUpperCase());
  if (certa < 0) certa = limpas.findIndex((opcao) => opcao.label.toLowerCase() === answer.toLowerCase());
  const chaves = new Set(limpas.map((opcao) => opcao.key));
  const rotulos = new Set(limpas.map((opcao) => opcao.label.toLocaleLowerCase("pt-BR")));
  const total = limpas.length;
  if (total < 4 || chaves.size !== total || !LETRAS.slice(0, total).every((letra) => chaves.has(letra)) || rotulos.size !== total || certa < 0) return null;
  return {
    id: "",
    kind: "multipla",
    stem,
    choices: limpas.map((opcao, indice) => ({ key: LETRAS[indice]!, label: opcao.label })),
    answer: LETRAS[certa]!,
    why: item.why.trim(),
  };
}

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

async function falarCom(sessao: Sessao, texto: string, portas: Portas, cortou = false): Promise<Resultado> {
  const dito = texto.trim().slice(0, 4000);
  const aluno = textoDeVoz(dito);
  const ataque = ataqueDoPedido(dito);
  if (ataque) return recusa(sessao, ataque);
  const base = cortou ? { ...sessao, recent: comFalaInterrompida(sessao.recent, semExpressoes(sessao.falaEmCurso ?? "")) } : sessao;
  const consulta = pedeFonte(dito) ? consultaDaFala(dito).slice(0, 200) : "";
  const recursos = recursosDoTurno(base, { type: "voz", text: dito }, aluno);
  const liberada = formaLiberada(sessao, dito);
  const bastidor = new AbortController();
  const memoriaP = atualizarMemoria(base, aluno, portas, bastidor.signal, true);
  let sources: Fonte[] = [];
  let escritaBruta: unknown;
  try {
    if (consulta) {
      anunciar(portas, "buscar", `“${consulta}”`);
      const achados = await buscarComPrazo(portas, consulta, PRAZO_BUSCA_VOZ_MS);
      if (portas.signal?.aborted) throw new Cancelado();
      sources = fontesValidas(achados.sources).slice(0, 3);
    }
    escritaBruta = await completar(
      portas,
      "escrita",
      PROMPT_ESCRITA_VOZ,
      `${comTom(base, aluno, recursos, true, liberada)}\n<modo>${cortou ? "voz; a pessoa falou por cima para corrigir" : "voz"}</modo>\n<busca>${semMarcas(JSON.stringify({ sources, images: [] }))}</busca>`,
      { detalhe: detalheDaEscrita(sources.length, Boolean(consulta)), recursos, schema: escritaAceita, voz: true },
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
  const explicacao = semAbertura(semMarcasDeExpressao(escrita.explanation).trim());
  const textoModelo = typeof escrita.destaque === "string" ? limparDestaque(escrita.destaque) : "";
  const pedida = liberada ? formaDaVoz(escrita.forma, sessao, dito) : null;
  const forma = pedida && !ehConta(textoModelo) ? pedida : null;
  const destaque = forma ? "" : destaqueDaVoz(escrita.destaque, explicacao, Boolean(formaValida(escrita.forma)));
  const fontesDaResposta = fontesDoTurno(sources, escrita.sourceIds);
  if (sources.length && !fontesDaResposta.length) anunciar(portas, "escrever", detalheDaEscrita(0, true, false, false, true));
  const turn = turnoVazio({
    mode: "explicar",
    explanation: explicacao,
    speechText: paraFala(escrita.speechText.trim() ? semAbertura(escrita.speechText) : explicacao),
    ...(destaque ? { destaque } : {}),
    ...(forma ? { forma } : {}),
    sources: fontesDaResposta,
    playground: null,
    figura: null,
  });
  return { turn, memory: memoria.memory, mindMap: sessao.mindMap, titulo: memoria.titulo };
}

async function abrirProva(sessao: Sessao, portas: Portas, arquivo?: ArquivoLido): Promise<Resultado> {
  const aluno = "Quero uma prova do que já estudamos.";
  const prova = provaSchema.parse(
    await completar(portas, "prova", PROMPT_PROVA, comArquivos(sessao, contexto(sessao, aluno), arquivo), { schema: provaSchema }),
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
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    prova: publica,
  };
}

function normalizarTexto(texto: string): string {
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
  if (entrada.provaId && gabarito.provaId && gabarito.provaId !== entrada.provaId) {
    return erro(sessao, "Esta prova foi substituída por uma mais nova. Gere outra ou entregue a mais recente.", "sem-prova");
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
      why: (item.why ?? "").slice(0, 1200),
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
  await portas.saveExam(sessao.chatId, null);

  return {
    turn: turnoVazio({
      mode: "corrigir",
      praise,
      critique,
      results: resultados,
      score,
      provaId: gabarito.provaId,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    correcao: { provaId: gabarito.provaId, respostas, resultados, score, praise, critique },
  };
}

async function gerarCartoes(sessao: Sessao, portas: Portas, arquivo?: ArquivoLido): Promise<Resultado> {
  const aluno = "Quero cartões de revisão do que já estudamos.";
  const existentes = (sessao.cartoes ?? []).slice(-60);
  const bruto = await completar(
    portas,
    "cartoes",
    PROMPT_CARTOES,
    comArquivos(sessao, `${contexto(sessao, aluno)}\n<cartoes>${semMarcas(JSON.stringify(existentes))}</cartoes>`, arquivo),
    { schema: cartoesSchema },
  );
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
      explanation: textoDosCartoes(cartoes.length),
      cardCount: cartoes.length,
    }),
    memory: sessao.memory,
    mindMap: sessao.mindMap,
    cartoes,
  };
}

async function abrirDesafio(sessao: Sessao, portas: Portas): Promise<Resultado> {
  const aluno = "Quero um desafio rápido do que já estudamos.";
  const bruto = desafioBrutoSchema.parse(
    await completar(portas, "desafio", PROMPT_DESAFIO, comArquivos(sessao, contexto(sessao, aluno)), { schema: desafioBrutoSchema }),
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
      comArquivos(sessao, `${contexto(sessao, aluno)}\n<cartoes>${semMarcas(JSON.stringify(existentes))}</cartoes>`),
      { schema: resumoBrutoSchema },
    ),
  );
  const saida = textoDoResumo(bruto);
  if (saida.vazio) {
    return erro(sessao, "Ainda não tem o que resumir. Pergunte alguma coisa primeiro.");
  }
  const resumo = semAbertura(saida.texto);
  return {
    turn: turnoVazio({
      mode: "explicar",
      explanation: resumo,
      speechText: paraFala(saida.fala),
    }),
    memory: { ...sessao.memory, summary: resumo.slice(0, 800) },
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
      explanation: semAbertura(saida.texto),
      speechText: paraFala(saida.fala),
    }),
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
