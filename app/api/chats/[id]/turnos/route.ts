import { z } from "zod";
import { ehCancelado, reverterProva } from "@/lib/tutor/cancelamento";
import { abrirChat } from "@/lib/api/chat";
import { respostaDeBloqueio } from "@/lib/api/bloqueio";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { LIMITE_CARTOES, novosCartoes } from "@/lib/cartoes/revisao";
import { paraCliente, mensagensParaTutor, falaNoAr, aplicarTituloDoModelo, type MensagemChat } from "@/lib/diario/diario";
import { apagarImagens, gravarImagem, imagemDoPedido, TETO_IMAGEM, type ImagemLimpa } from "@/lib/diario/imagens";
import { falaComImagem } from "@/lib/tutor/visao";
import { enxugarArquivos, falaComArquivo } from "@/lib/arquivos/prompt";
import { TETO_NOME_ARQUIVO, TETO_PAGINAS, TETO_TEXTO_ARQUIVO, TIPOS_ARQUIVO, arquivoLimpo, type ArquivoLido } from "@/lib/arquivos/texto";
import { permitir } from "@/lib/limite";
import { freioManutencao } from "@/lib/api/manutencao";
import { pesquisar } from "@/lib/busca/buscar";
import { detalheDeUso } from "@/lib/admin/log";
import { completeRole } from "@/lib/tutor/gateway";
import { modeloEfetivo } from "@/lib/tutor/modelos";
import { escolherChamada } from "@/lib/tutor/kafox";
import { textoNaConversa } from "@/lib/tutor/presenca";
import { transmitirTurno } from "@/lib/tutor/fluxo";
import { nomeProvisorio } from "@/lib/tutor/titulo";
import { takeTurn } from "@/lib/tutor/take-turn";
import { incidenciaDe } from "@/lib/livraria/incidencia";
import { textoDoVestibular } from "@/lib/vestibular/contexto";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { comDiaMarcado } from "@/lib/preparo/ofensiva";
import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { textoDosCartoes, textoDoTurno, type CodigoFalha, type Etapa, type Linha } from "@/lib/tutor/types";
import { turnosEmAndamento, type TurnoAtivo } from "@/lib/tutor/turnos-ativos";

const TETO_IMAGEM_BASE64 = Math.ceil(TETO_IMAGEM / 3) * 4 + 4;
const TETO_SEM_IMAGEM = 256_000;
const TETO_ARQUIVO_DIA = 1_000_000;
const DIA_MS = 24 * 60 * 60_000;

const TETO_ARQUIVO_JSON = TETO_TEXTO_ARQUIVO * 6 + 4_096;

const arquivoSchema = z.object({
  nome: z.string().max(TETO_NOME_ARQUIVO * 2),
  tipo: z.enum(TIPOS_ARQUIVO),
  paginas: z.number().int().min(1).max(TETO_PAGINAS).optional(),
  caracteres: z.number().int().min(0).max(TETO_TEXTO_ARQUIVO),
  cortado: z.boolean(),
  texto: z.string().max(TETO_TEXTO_ARQUIVO),
});

const entradaSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("fala"),
    text: z.string().trim().max(4000),
    imagem: z.string().max(TETO_IMAGEM_BASE64).optional(),
    arquivo: arquivoSchema.optional(),
  }),
  z.object({
    type: z.literal("escolha"),
    key: z.string().trim().min(1).max(2),
    label: z.string().trim().min(1).max(160),
  }),
  z.object({ type: z.literal("prova") }),
  z.object({ type: z.literal("cartoes") }),
  z.object({ type: z.literal("desafio") }),
  z.object({ type: z.literal("resumo") }),
  z.object({ type: z.literal("explicar_de_volta"), text: z.string().trim().min(1).max(4000) }),
  z.object({ type: z.literal("voz"), text: z.string().trim().min(1).max(4000), cortou: z.boolean().optional() }),
  z.object({
    type: z.literal("tentativa"),
    provaId: z.string().min(1).max(64).optional(),
    answers: z
      .array(
        z.object({
          id: z.string().min(1).max(32),
          key: z.string().max(2).optional(),
          text: z.string().max(2000).optional(),
        }),
      )
      .max(20),
  }),
]);

const codigoDaFalha: Record<CodigoFalha, Parameters<typeof falha>[1]> = {
  conta: "CONTA_MODELO",
  indisponivel: "MODELO_INDISPONIVEL",
  incompleto: "MODELO_INDISPONIVEL",
  "sem-prova": "SEM_PROVA",
  outro: "MODELO_INDISPONIVEL",
};

const ESPERA_CANCELADO_MS = 5_000;

const ESPERA_CORTE_VOZ_MS = 1_500;

function aguardarCancelamento(turno: TurnoAtivo, signal: AbortSignal, ms = ESPERA_CANCELADO_MS): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolver) => {
    let encerrado = false;
    const concluir = () => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(prazo);
      signal.removeEventListener("abort", concluir);
      resolver();
    };
    const prazo = setTimeout(concluir, ms);
    signal.addEventListener("abort", concluir, { once: true });
    void turno.terminou.then(concluir);
  });
}

function aguardarCorte(turno: TurnoAtivo, signal: AbortSignal, ms: number): Promise<void> {
  if (signal.aborted || turno.signal.aborted) return Promise.resolve();
  return new Promise((resolver) => {
    let encerrado = false;
    const concluir = () => {
      if (encerrado) return;
      encerrado = true;
      clearTimeout(prazo);
      signal.removeEventListener("abort", concluir);
      turno.signal.removeEventListener("abort", concluir);
      resolver();
    };
    const prazo = setTimeout(concluir, ms);
    signal.addEventListener("abort", concluir, { once: true });
    turno.signal.addEventListener("abort", concluir, { once: true });
    void turno.terminou.then(concluir);
  });
}

async function gravarDevolucao(
  diario: {
    devolverPergunta: (userId: string) => void;
    devolverDesafio?: (userId: string) => void;
    garantirGravado: () => Promise<void>;
  },
  userId: string,
  devolverDesafio = false,
): Promise<Response | null> {
  diario.devolverPergunta(userId);
  if (devolverDesafio) diario.devolverDesafio?.(userId);
  try {
    await diario.garantirGravado();
    return null;
  } catch {
    return falha(503, "INTERNO", "Não consegui devolver a pergunta.");
  }
}

function falhaDoNome(devolucao: Response | null) {
  if (!devolucao) return falha(503, "INTERNO", "Não consegui guardar o nome do chat.");
  return falha(503, "INTERNO", "Não consegui guardar o nome do chat. A pergunta continua na conta de hoje.");
}

async function executarTurno(
  req: Request,
  contexto: { params: Promise<{ id: string }> },
  signal: AbortSignal,
  onWriting?: (texto: string) => void,
  onEtapa?: (etapa: Etapa) => void,
) {
  const aberto = await abrirChat((await contexto.params).id);
  if (!aberto.ok) return aberto.resposta;
  const { userId, diario, chat } = aberto;
  const manutencao = await freioManutencao(userId);
  if (manutencao) return manutencao;
  if (!permitir(userId)) return muitos("Muitos turnos seguidos. Espere um minuto.");

  const limitado = await corpoComTeto(req, Math.max(TETO_IMAGEM_BASE64, TETO_ARQUIVO_JSON) + TETO_SEM_IMAGEM);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "O pedido ficou grande demais.");
  const bruto = await limitado.text();
  let corpo: { input?: unknown } | null = null;
  try {
    corpo = JSON.parse(bruto) as { input?: unknown } | null;
  } catch {
    corpo = null;
  }
  const entrada = entradaSchema.safeParse(corpo?.input);
  const fala = entrada.success && entrada.data.type === "fala" ? entrada.data : null;
  const folga = fala?.imagem ? TETO_IMAGEM_BASE64 : fala?.arquivo ? TETO_ARQUIVO_JSON : 0;
  if (Buffer.byteLength(bruto) > TETO_SEM_IMAGEM + folga) return falha(413, "PEDIDO_INVALIDO", "O pedido ficou grande demais.");
  if (!entrada.success) return invalido();
  let imagem: ImagemLimpa | null = null;
  let arquivo: ArquivoLido | null = null;
  if (entrada.data.type === "fala") {
    if (entrada.data.imagem && entrada.data.arquivo) return invalido("Mande uma imagem ou um arquivo por mensagem.");
    if (entrada.data.arquivo) {
      arquivo = arquivoLimpo(entrada.data.arquivo);
      if (!arquivo) return falha(400, "PEDIDO_INVALIDO", "Não achei texto nesse arquivo. Mande de novo ou cole o trecho no campo.");
      if (!permitir(`arquivo-${userId}`, TETO_ARQUIVO_DIA, DIA_MS, Math.max(1, arquivo.texto.length))) {
        return muitos("Você já mandou muito texto em arquivos hoje. Cole no campo só o trecho que precisa ou tente amanhã.");
      }
      entrada.data.arquivo = arquivo;
    } else if (entrada.data.imagem) {
      imagem = imagemDoPedido(entrada.data.imagem);
      if (!imagem) return falha(400, "PEDIDO_INVALIDO", "Não consegui abrir essa imagem. Mande uma foto JPEG, PNG ou WebP de novo.");
      entrada.data.imagem = imagem.bytes.toString("base64");
    } else if (!entrada.data.text) {
      return invalido();
    }
  }
  const plano = diario.planoDe(userId);
  if (entrada.data.type === "voz" && !plano.voz) return muitos("A voz faz parte do plano Tutor.");
  const chaveTurno = `${userId}:${chat.id}`;
  const anterior = turnosEmAndamento.get(chaveTurno);
  if (anterior && !anterior.signal.aborted && entrada.data.type === "voz") await aguardarCorte(anterior, signal, ESPERA_CORTE_VOZ_MS);
  if (anterior?.signal.aborted) await aguardarCancelamento(anterior, signal);
  if (signal.aborted) return new Response(null, { status: 499 });
  if (turnosEmAndamento.has(chaveTurno)) {
    return falha(409, "CONFLITO", "Ainda estou concluindo a resposta anterior neste chat. Tente de novo em instantes.");
  }
  let liberar!: () => void;
  const terminou = new Promise<void>((resolver) => { liberar = resolver; });
  const esteTurno: TurnoAtivo = { signal, terminou };
  turnosEmAndamento.set(chaveTurno, esteTurno);
  try {
  if (entrada.data.type === "cartoes" && chat.cartoes.length >= LIMITE_CARTOES) {
    return falha(409, "CONFLITO", `Este chat chegou ao limite de ${LIMITE_CARTOES} cartões.`);
  }
  if (!diario.reservarPergunta(userId)) {
    return muitos(`Suas ${diario.tetoDoDia(userId)} perguntas de hoje acabaram. Um plano maior libera mais.`);
  }
  let desafioReservado = false;
  if (entrada.data.type === "desafio") {
    if (!diario.reservarDesafio(userId)) {
      diario.devolverPergunta(userId);
      return muitos("O desafio de hoje deste plano já foi usado. Um plano maior libera mais.");
    }
    desafioReservado = true;
  }

  let nomeGuardado = false;
  if (chat.title === "Chat novo" && entrada.data.type === "fala") {
    const nome = nomeProvisorio(entrada.data.text);
    if (nome) {
      const tituloAntes = chat.title;
      const manualAntes = chat.tituloManual;
      chat.title = nome;
      chat.tituloManual = false;
      if (!diario.gravar(userId, chat)) {
        chat.title = tituloAntes;
        chat.tituloManual = manualAntes;
        const falhou = await gravarDevolucao(diario, userId, desafioReservado);
        return falhaDoNome(falhou);
      }
      try {
        await diario.garantirGravado();
        nomeGuardado = true;
      } catch {
        chat.title = tituloAntes;
        chat.tituloManual = manualAntes;
        diario.gravar(userId, chat);
        const falhou = await gravarDevolucao(diario, userId, desafioReservado);
        return falhaDoNome(falhou);
      }
    }
  }

  const chamar = escolherChamada();
  if (!chamar) {
    diario.registrarLog("gateway", "sem-chave", userId);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    return falhou ?? falha(503, "MODELO_INDISPONIVEL", "A chave da Kafox não está no servidor. Sem ela, o Yoka não explica.");
  }

  const perfil = diario.lerPerfil(userId);
  const nivel = modeloEfetivo(perfil.modelo, plano.id, diario.modelosDesligadosAtuais());
  const historico = mensagensParaTutor(chat);
  const incidencia = chat.vestibular && chat.vestibular.exame !== "outro" ? await incidenciaDe(chat.vestibular.exame) : null;
  const revisaoMemoria = chat.memoryRevision ?? 0;
  const provaAntes = chat.exam == null ? chat.exam : structuredClone(chat.exam);
  const avisosGateway: string[] = [];
  const guardarAvisos = () => {
    for (const aviso of avisosGateway) diario.registrarLog("gateway", aviso, userId);
  };
  let resultado;
  try {
    resultado = await takeTurn(
    {
      chatId: chat.id,
      memory: chat.memory,
      recent: historico.map((mensagem): Linha => {
        const playground = mensagem.role === "tutor" ? (mensagem.turn?.playground?.title ?? "").trim() : "";
        const figura = mensagem.role === "tutor" && Boolean(mensagem.turn?.figura);
        const forma = mensagem.role === "tutor" ? (mensagem.turn?.forma ?? "") : "";
        const descricao = mensagem.role === "aluno" ? (mensagem.imagem?.descricao ?? "").trim() : "";
        const anexo = mensagem.role === "aluno" ? mensagem.arquivo : undefined;
        return {
          role: mensagem.role,
          text: descricao ? falaComImagem(mensagem.text, descricao) : anexo ? falaComArquivo(mensagem.text, anexo) : mensagem.text,
          ...(anexo?.texto ? { arquivo: { ...anexo, texto: anexo.texto } } : {}),
          ...(playground ? { playground: playground.slice(0, 80) } : {}),
          ...(figura ? { figura: true } : {}),
          ...(forma ? { forma } : {}),
        };
      }),
      falaEmCurso: entrada.data.type === "voz" && entrada.data.cortou ? falaNoAr(historico) : undefined,
      mindMap: chat.mindMap,
      cartoes: chat.cartoes.map((cartao) => cartao.frente),
      titulo: chat.title,
      tom: perfil.tom,
      jeito: perfil.jeito,
      exemplos: perfil.exemplos && plano.playground,
      figuras: perfil.figuras && plano.figuras,
      ...(chat.vestibular ? { vestibular: textoDoVestibular(chat.vestibular, diario.preparoAtual?.().datas ?? {}, Date.now(), incidencia) } : {}),
    },
    entrada.data,
    {
      complete: (funcao, mensagens, onPartial, extra) =>
        completeRole(funcao, mensagens, chamar, {
          prioridade: plano.prioridade,
          signal: extra?.signal ? AbortSignal.any([signal, extra.signal]) : signal,
          onPartial,
          modelo: nivel,
          voz: entrada.data.type === "voz" && extra?.voz === true,
          aceitar: extra?.aceitar,
          registrar: (uso) => diario.registrarLog("modelo", detalheDeUso(uso), userId),
          aviso: (linha) => {
            console.warn(linha);
            if (avisosGateway.length < 8) avisosGateway.push(linha);
          },
        }),
      onWriting: entrada.data.type === "fala" || entrada.data.type === "escolha" ? onWriting : undefined,
      onEtapa,
      search: (consulta, corte) => pesquisar(consulta, corte ? AbortSignal.any([signal, corte]) : signal),
      signal,
      loadExam: async () => chat.exam,
      saveExam: async (_id, exam) => {
        const atual = diario.ler(userId, chat.id);
        if (!atual || (atual.memoryRevision ?? 0) !== revisaoMemoria) {
          throw new Error("O chat mudou enquanto eu respondia.");
        }
        chat.exam = exam;
      },
    },
    );
  } catch (erro) {
    const cancelado = ehCancelado(erro) || signal.aborted;
    reverterProva(chat, provaAntes, true);
    guardarAvisos();
    if (!cancelado) diario.registrarLog("tutor-falha", `${entrada.data.type}:excecao`, userId);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    if (cancelado) return new Response(null, { status: 499 });
    throw erro;
  }

  guardarAvisos();

  if (signal.aborted) {
    reverterProva(chat, provaAntes, true);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return new Response(null, { status: 499 });
  }

  const bloqueio = diario.bloqueioDe(userId);
  if (bloqueio) {
    reverterProva(chat, provaAntes, true);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return respostaDeBloqueio(bloqueio, { nomeGuardado });
  }

  const fresco = diario.ler(userId, chat.id);
  if (!fresco || (fresco.memoryRevision ?? 0) !== revisaoMemoria) {
    reverterProva(chat, provaAntes, true);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return falha(409, "CONFLITO", "O chat mudou enquanto eu respondia. Envie a mensagem de novo.");
  }

  if (resultado.turn.mode === "erro") {
    reverterProva(chat, provaAntes, true);
    diario.registrarLog("tutor-falha", `${entrada.data.type}:${resultado.falha ?? "outro"}`, userId);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return falha(502, codigoDaFalha[resultado.falha ?? "outro"], resultado.turn.error);
  }

  const novos = resultado.cartoes ? novosCartoes(fresco.cartoes, resultado.cartoes, Date.now()) : [];
  if (resultado.cartoes && !novos.length) {
    reverterProva(chat, provaAntes, true);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return falha(409, "CONFLITO", fresco.cartoes.length >= LIMITE_CARTOES
      ? `Este chat chegou ao limite de ${LIMITE_CARTOES} cartões.`
      : "Não saiu cartão novo: os que gerei já estavam no seu baralho.");
  }

  const imagemId = imagem ? crypto.randomUUID() : null;
  if (imagem && imagemId) {
    try {
      await gravarImagem(userId, imagemId, imagem.bytes);
    } catch {
      reverterProva(chat, provaAntes, true);
      const falhou = await gravarDevolucao(diario, userId, desafioReservado);
      return falhou ?? falha(503, "INTERNO", "Não consegui guardar a imagem. Tente de novo.");
    }
  }
  const soltarImagem = () => {
    if (imagemId) void apagarImagens(userId, [imagemId]);
  };

  const alvo = fresco;
  const provasAntes = alvo.provas;
  const desafiosAntes = alvo.desafios ?? [];
  const desafioAntes = alvo.desafio ?? null;
  const memoriaAntes = alvo.memory;
  const mapaAntes = alvo.mindMap;
  const tituloAntes = alvo.title;
  const manualAntes = alvo.tituloManual;
  const idsNovosCartoes = new Set<string>();

  aplicarTituloDoModelo(alvo, resultado.titulo);
  alvo.exam = chat.exam;
  alvo.memory = resultado.memory;
  alvo.mindMap = resultado.mindMap;
  if (resultado.prova) alvo.provas = [...alvo.provas, resultado.prova].slice(-20);
  if (resultado.desafio) alvo.desafios = [...(alvo.desafios ?? []), resultado.desafio].slice(-10);
  if (resultado.desafioGabarito) alvo.desafio = resultado.desafioGabarito;
  if (resultado.correcao) {
    const { provaId, ...correcao } = resultado.correcao;
    const corrigidaEm = new Date().toISOString();
    alvo.provas = alvo.provas.map((prova) => (prova.id === provaId
      ? { ...prova, ...correcao, correctedAt: prova.correctedAt ?? corrigidaEm }
      : prova));
  }
  let turn = resultado.turn;
  if (novos.length) {
    for (const cartao of novos) idsNovosCartoes.add(cartao.id);
    alvo.cartoes = [...alvo.cartoes, ...novos];
    turn = { ...turn, cardCount: novos.length, explanation: textoDosCartoes(novos.length) };
  }

  const mensagensDoTurno: MensagemChat[] = [
    {
      id: crypto.randomUUID(),
      role: "aluno",
      text: textoNaConversa(entrada.data),
      ...(imagemId && imagem ? { imagem: { id: imagemId, descricao: resultado.imagemDescricao ?? "", largura: imagem.largura, altura: imagem.altura } } : {}),
      ...(arquivo ? { arquivo } : {}),
    },
    { id: crypto.randomUUID(), role: "tutor", text: textoDoTurno(turn), turn },
  ];
  const idsDoTurno = new Set(mensagensDoTurno.map((mensagem) => mensagem.id));
  alvo.messages = enxugarArquivos([...alvo.messages, ...mensagensDoTurno]);
  const tituloDoTurno = alvo.title;
  const manualDoTurno = alvo.tituloManual;
  const mapaDoTurno = alvo.mindMap;
  const provasDoTurno = alvo.provas;
  const desafiosDoTurno = alvo.desafios;
  const desafioDoTurno = alvo.desafio;
  const exameDoTurno = alvo.exam;
  const restaurar = () => {
    const atual = diario.ler(userId, alvo.id) ?? alvo;
    if (atual.title === tituloDoTurno && atual.tituloManual === manualDoTurno) {
      atual.title = tituloAntes;
      atual.tituloManual = manualAntes;
    }
    if ((atual.memoryRevision ?? 0) === revisaoMemoria) {
      atual.memory = memoriaAntes;
      if (atual.mindMap === mapaDoTurno) atual.mindMap = mapaAntes;
    }
    if (atual.provas === provasDoTurno) atual.provas = provasAntes;
    if (atual.desafios === desafiosDoTurno) atual.desafios = desafiosAntes;
    if (atual.desafio === desafioDoTurno) atual.desafio = desafioAntes;
    if (idsNovosCartoes.size) atual.cartoes = atual.cartoes.filter((cartao) => !idsNovosCartoes.has(cartao.id));
    atual.messages = atual.messages.filter((mensagem) => !idsDoTurno.has(mensagem.id));
    atual.memoryCutoff = Math.min(atual.memoryCutoff ?? 0, atual.messages.length);
    if (atual.exam === exameDoTurno) atual.exam = provaAntes;
    return atual;
  };
  if (!diario.gravar(userId, alvo)) {
    restaurar();
    soltarImagem();
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    return falhou ?? falha(503, "INTERNO", "Não consegui guardar a resposta.");
  }
  try {
    await diario.garantirGravado();
  } catch {
    diario.gravar(userId, restaurar());
    soltarImagem();
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    return falhou ?? falha(503, "INTERNO", "Não consegui guardar a resposta.");
  }
  marcarDiaEstudado(diario, userId);
  return Response.json({ chat: paraCliente(alvo) });
  } finally {
    if (turnosEmAndamento.get(chaveTurno) === esteTurno) turnosEmAndamento.delete(chaveTurno);
    liberar();
  }
}

function marcarDiaEstudado(diario: Pick<DiarioArquivo, "alterarPreparo">, userId: string) {
  try {
    void diario.alterarPreparo((preparo) => ({ preparo: comDiaMarcado(preparo, userId, diaEmSaoPaulo()), valor: undefined })).catch(() => {});
  } catch {
  }
}

export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  if (req.headers.get("accept")?.includes("application/x-ndjson")) {
    return transmitirTurno(
      (signal, publicar, anunciar) => executarTurno(req, contexto, signal, publicar, anunciar),
      req.signal,
    );
  }
  return executarTurno(req, contexto, req.signal);
}
