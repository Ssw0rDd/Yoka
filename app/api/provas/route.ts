import { z } from "zod";
import { corpoJson, falha, invalido, muitos, semSessao } from "@/lib/api/http";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import type { ProvaPessoal } from "@/lib/diario/preparo";
import { usuarioId } from "@/lib/identidade/sessao";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { comProvaNova, provasCriadasNoDia } from "@/lib/preparo/pessoa";
import { incidenciaDe } from "@/lib/livraria/incidencia";
import { entrarNoPreparo, SEM_CACHE } from "@/lib/preparo/rota";
import { apagarConteudo, gravarConteudo } from "@/lib/simulado/arquivo-prova";
import { PASSO_TAMANHO, TAMANHO_MAX, TAMANHO_MIN, vagasDaProvaPessoal } from "@/lib/simulado/prova-pessoal";
import { gerandoDaPessoa, iniciarGeracao, pararGeracao, provaPublica } from "@/lib/simulado/provas-pessoais";
import { ehMateria, exameDe, MATERIAS } from "@/lib/vestibular/catalogo";
import { nomeDaCategoria } from "@/lib/vestibular/categorias";

export const PROVAS_POR_DIA = 3;

export async function GET() {
  const entrada = await entrarNoPreparo("provas", 120);
  if (!entrada.ok) return entrada.resposta;
  const diario = await diarioAtual();
  const provas = diario.preparoAtual().provasPessoais[entrada.userId] ?? [];
  return Response.json({
    provas: [...provas].reverse().map(provaPublica),
    limites: { porDia: PROVAS_POR_DIA, hoje: provasCriadasNoDia(diario.preparoAtual(), entrada.userId, diaEmSaoPaulo()), min: TAMANHO_MIN, max: TAMANHO_MAX, passo: PASSO_TAMANHO },
  }, SEM_CACHE);
}

const corpoSchema = z.object({
  exame: z.string().max(40),
  nomeLivre: z.string().max(80).optional(),
  materias: z.array(z.string().max(20)).min(1).max(20),
  tamanho: z.number().int(),
  foco: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const entrada = await entrarNoPreparo("provas-criar", 6, true);
  if (!entrada.ok) return entrada.resposta;
  const corpo = corpoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Escolha a prova, as matérias e o número de questões.");
  const exame = exameDe(corpo.data.exame);
  if (!exame) return invalido("Prova desconhecida.");
  const nomeLivre = (corpo.data.nomeLivre ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (exame.id === "outro" && !nomeLivre) return invalido("Escreva o nome do concurso.");
  const materias = [...new Set(corpo.data.materias)].filter(ehMateria).filter((materia) => materia !== "redacao" && exame.materias.includes(materia));
  if (!materias.length) return invalido("Escolha pelo menos uma matéria que essa prova cobra.");
  const { tamanho } = corpo.data;
  if (tamanho < TAMANHO_MIN || tamanho > TAMANHO_MAX || tamanho % PASSO_TAMANHO !== 0) {
    return invalido(`A prova tem de ${TAMANHO_MIN} a ${TAMANHO_MAX} questões, de ${PASSO_TAMANHO} em ${PASSO_TAMANHO}.`);
  }
  const foco = (corpo.data.foco ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  const userId = entrada.userId;
  return operacaoDoUsuario(userId, async () => {
    if (await usuarioId() !== userId) return semSessao();
    const diario = await diarioAtual();
    if (gerandoDaPessoa(userId) > 0) return falha(409, "CONFLITO", "Espere a prova que está sendo montada terminar (ou pare ela).");
    if (provasCriadasNoDia(diario.preparoAtual(), userId, diaEmSaoPaulo()) >= PROVAS_POR_DIA) return muitos(`Dá para montar ${PROVAS_POR_DIA} provas por dia. Amanhã tem mais.`);
    if (!diario.reservarPergunta(userId)) return muitos(`Suas ${diario.tetoDoDia(userId)} perguntas de hoje acabaram. Amanhã tem mais.`);
    const agora = new Date().toISOString();
    const sigla = nomeDaCategoria({ exame: exame.id, nomeLivre });
    const id = `pp-${crypto.randomUUID().slice(0, 18)}`;
    const incidencia = exame.id === "outro" ? null : await incidenciaDe(exame.id);
    const vagas = vagasDaProvaPessoal(exame.id, materias, tamanho, exame.id === "outro" ? nomeLivre || "Concurso" : exame.sigla, incidencia);
    const prova: ProvaPessoal = {
      id,
      titulo: `${sigla} · ${tamanho} questões`,
      exame: exame.id,
      ...(exame.id === "outro" ? { nomeLivre } : {}),
      materias,
      foco,
      tamanho: vagas.length,
      prontas: 0,
      status: "gerando",
      criadaEm: agora,
      atualizadaEm: agora,
      entrega: null,
    };
    let saem: string[] = [];
    try {
      await gravarConteudo(userId, id, { vagas, itens: vagas.map(() => null) });
      await diario.alterarPreparo((atual) => {
        const feito = comProvaNova(atual, userId, prova);
        saem = feito.saem;
        return { preparo: feito.preparo, valor: undefined };
      });
    } catch {
      diario.devolverPergunta(userId);
      await apagarConteudo(userId, id);
      return falha(503, "INTERNO", "Não consegui começar a prova. Tente de novo.");
    }
    for (const antiga of saem) {
      pararGeracao(antiga);
      await apagarConteudo(userId, antiga);
    }
    diario.registrarLog("prova-pessoal", `${exame.id === "outro" ? "Concurso" : sigla} · ${vagas.length} questões · ${materias.map((materia) => MATERIAS[materia].nome).join(", ")}`.slice(0, 300), userId);
    iniciarGeracao(userId, id, { devolverSeVazia: true });
    return Response.json({ prova: provaPublica(prova) }, { status: 201 });
  });
}
