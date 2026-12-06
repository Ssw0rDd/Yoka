import { z } from "zod";
import { ehCancelado, reverterProva } from "@/lib/tutor/cancelamento";
import { abrirChat } from "@/lib/api/chat";
import { respostaDeBloqueio } from "@/lib/api/bloqueio";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { novosCartoes } from "@/lib/cartoes/revisao";
import { paraCliente, mensagensParaTutor, falaNoAr, aplicarTituloDoModelo, type MensagemChat } from "@/lib/diario/diario";
import { apagarImagens, gravarImagem, imagemDoPedido, TETO_IMAGEM, type ImagemLimpa } from "@/lib/diario/imagens";
import { falaComImagem } from "@/lib/tutor/visao";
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
import { textoDoTurno, type CodigoFalha, type Etapa, type Linha } from "@/lib/tutor/types";
import { turnosEmAndamento, type TurnoAtivo } from "@/lib/tutor/turnos-ativos";

// Base64 de TETO_IMAGEM bytes, com folga para o arredondamento.
const TETO_IMAGEM_BASE64 = Math.ceil(TETO_IMAGEM / 3) * 4 + 4;
const TETO_SEM_IMAGEM = 256_000;

const entradaSchema = z.discriminatedUnion("type", [
  // Com imagem, o texto pode vir vazio; sem imagem, a conferência logo depois do parse recusa.
  z.object({
    type: z.literal("fala"),
    text: z.string().trim().max(4000),
    imagem: z.string().max(TETO_IMAGEM_BASE64).optional(),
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

// Motivo da falha do tutor para o código de erro da API.
const codigoDaFalha: Record<CodigoFalha, Parameters<typeof falha>[1]> = {
  conta: "CONTA_MODELO",
  indisponivel: "MODELO_INDISPONIVEL",
  incompleto: "MODELO_INDISPONIVEL",
  "sem-prova": "SEM_PROVA",
  outro: "MODELO_INDISPONIVEL",
};

// Quanto um turno novo espera o anterior, já cancelado, devolver a pergunta e sair da fila.
// O cancelado só precisa ver o corte, devolver a cota e gravar: costuma levar milissegundos,
// mas a gravação em disco pode demorar um pouco mais.
const ESPERA_CANCELADO_MS = 5_000;

// Na conversa por voz, o navegador corta o turno em curso quando a pessoa continua falando e
// manda logo o texto junto. O pedido novo pode chegar antes de o servidor ver o corte do
// anterior (a conexão fecha um pouco depois): ele espera este tanto pelo corte antes do 409.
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

// Espera o turno anterior ser cortado (ou terminar), até ms. Não espera o fim de um turno vivo.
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

// Devolve a pergunta (e o desafio, se reservado) quando o turno não chega ao chat.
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

  // Sem imagem: até 20 respostas de 2.000 caracteres, inclusive Unicode de quatro bytes.
  // Com imagem, o teto sobe o tanto da imagem em base64.
  const limitado = await corpoComTeto(req, TETO_IMAGEM_BASE64 + TETO_SEM_IMAGEM);
  if (!limitado) return falha(413, "PEDIDO_INVALIDO", "O pedido ficou grande demais.");
  const bruto = await limitado.text();
  let corpo: { input?: unknown } | null = null;
  try {
    corpo = JSON.parse(bruto) as { input?: unknown } | null;
  } catch {
    corpo = null;
  }
  const entrada = entradaSchema.safeParse(corpo?.input);
  const comImagem = entrada.success && entrada.data.type === "fala" && Boolean(entrada.data.imagem);
  if (!comImagem && Buffer.byteLength(bruto) > TETO_SEM_IMAGEM) return falha(413, "PEDIDO_INVALIDO", "O pedido ficou grande demais.");
  if (!entrada.success) return invalido();
  // A imagem vale só se for JPEG inteiro; sai sem EXIF (GPS, aparelho) antes de ir ao modelo ou ao disco.
  let imagem: ImagemLimpa | null = null;
  if (entrada.data.type === "fala") {
    if (entrada.data.imagem) {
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
  // Um turno por chat de cada vez.
  if (turnosEmAndamento.has(chaveTurno)) {
    return falha(409, "CONFLITO", "Ainda estou concluindo a resposta anterior neste chat. Tente de novo em instantes.");
  }
  let liberar!: () => void;
  const terminou = new Promise<void>((resolver) => { liberar = resolver; });
  const esteTurno: TurnoAtivo = { signal, terminou };
  turnosEmAndamento.set(chaveTurno, esteTurno);
  try {
  // A cota sai antes de chamar o modelo; todo caminho de falha daqui para baixo devolve.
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

  // Enquanto o modelo pensa, a lista já mostra o assunto. O nome do modelo troca este depois.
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
  // O nível vale a cada turno: plano rebaixado ou nível desligado caem sozinhos para o melhor disponível.
  const nivel = modeloEfetivo(perfil.modelo, plano.id, diario.modelosDesligadosAtuais());
  const historico = mensagensParaTutor(chat);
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
        // O tutor lê se a resposta anterior já trouxe exemplo, para não repetir o mesmo.
        const playground = mensagem.role === "tutor" ? (mensagem.turn?.playground?.title ?? "").trim() : "";
        const figura = mensagem.role === "tutor" && Boolean(mensagem.turn?.figura);
        // A imagem não volta ao modelo; o que ele leu nela, sim, para a conversa seguir sobre ela.
        const descricao = mensagem.role === "aluno" ? (mensagem.imagem?.descricao ?? "").trim() : "";
        return {
          role: mensagem.role,
          text: descricao ? falaComImagem(mensagem.text, descricao) : mensagem.text,
          ...(playground ? { playground: playground.slice(0, 80) } : {}),
          ...(figura ? { figura: true } : {}),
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
    },
    entrada.data,
    {
      complete: (funcao, mensagens, onPartial, extra) =>
        completeRole(funcao, mensagens, chamar, {
          prioridade: plano.prioridade,
          signal: extra?.signal ? AbortSignal.any([signal, extra.signal]) : signal,
          onPartial,
          modelo: nivel,
          // Escrita da conversa por voz na cadeia rápida da voz. Só em entrada "voz", que já passou
          // pelo freio do plano acima; o pedido da escrita não liga isto sozinho em outro tipo de turno.
          voz: entrada.data.type === "voz" && extra?.voz === true,
          aceitar: extra?.aceitar,
          // Uso por tentativa para o painel (tipo "modelo"): função, modelo, ms, ok/falha e nível.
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
        // Memória esquecida no meio do turno invalida a prova que o modelo acabou de montar.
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

  // Turno que falhou não entra no chat. O aluno vê o aviso e o rascunho continua no campo.
  if (resultado.turn.mode === "erro") {
    reverterProva(chat, provaAntes, true);
    diario.registrarLog("tutor-falha", `${entrada.data.type}:${resultado.falha ?? "outro"}`, userId);
    const falhou = await gravarDevolucao(diario, userId, desafioReservado);
    if (falhou) return falhou;
    return falha(502, codigoDaFalha[resultado.falha ?? "outro"], resultado.turn.error);
  }

  // A imagem vai para o disco antes do chat. Se ela não gravar, o turno inteiro volta e a pergunta não conta.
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

  // Desenhos, cartões e nome podem mudar enquanto o modelo trabalha. O turno
  // usa o estado fresco e só substitui os campos que ele próprio produz.
  const alvo = fresco;
  const provasAntes = alvo.provas;
  const desafiosAntes = alvo.desafios ?? [];
  const desafioAntes = alvo.desafio ?? null;
  const memoriaAntes = alvo.memory;
  const mapaAntes = alvo.mindMap;
  const tituloAntes = alvo.title;
  const manualAntes = alvo.tituloManual;
  const idsNovosCartoes = new Set<string>();

  // Quem renomeou no meio do turno fica com o nome que escolheu.
  aplicarTituloDoModelo(alvo, resultado.titulo);
  alvo.exam = chat.exam;
  alvo.memory = resultado.memory;
  alvo.mindMap = resultado.mindMap;
  // Guarda só as 20 provas e os 10 desafios mais recentes.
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
  if (resultado.cartoes) {
    const novos = novosCartoes(alvo.cartoes, resultado.cartoes, Date.now());
    for (const cartao of novos) idsNovosCartoes.add(cartao.id);
    alvo.cartoes = [...alvo.cartoes, ...novos];
    turn = {
      ...turn,
      cardCount: novos.length,
      explanation: `Fiz ${novos.length} cartões de revisão com o que estudamos. Eles estão no painel ao lado.`,
    };
  }

  const mensagensDoTurno: MensagemChat[] = [
    {
      id: crypto.randomUUID(),
      role: "aluno",
      text: textoNaConversa(entrada.data),
      ...(imagemId ? { imagem: { id: imagemId, descricao: resultado.imagemDescricao ?? "" } } : {}),
    },
    { id: crypto.randomUUID(), role: "tutor", text: textoDoTurno(turn), turn },
  ];
  const idsDoTurno = new Set(mensagensDoTurno.map((mensagem) => mensagem.id));
  alvo.messages = [...alvo.messages, ...mensagensDoTurno];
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
    // Esquecer a memória pode acontecer enquanto o disco confirma este turno.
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
  return Response.json({ chat: paraCliente(alvo) });
  } finally {
    // Só tira a própria marca: nunca a de um turno que já tomou o lugar.
    if (turnosEmAndamento.get(chaveTurno) === esteTurno) turnosEmAndamento.delete(chaveTurno);
    liberar();
  }
}

// Com Accept: application/x-ndjson, transmite escrita e etapas linha a linha; sem isso, devolve só o chat final.
export async function POST(req: Request, contexto: { params: Promise<{ id: string }> }) {
  if (req.headers.get("accept")?.includes("application/x-ndjson")) {
    return transmitirTurno(
      (signal, publicar, anunciar) => executarTurno(req, contexto, signal, publicar, anunciar),
      req.signal,
    );
  }
  return executarTurno(req, contexto, req.signal);
}
