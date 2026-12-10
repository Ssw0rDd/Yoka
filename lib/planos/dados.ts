import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { MODELOS, type IdModelo } from "@/lib/tutor/modelos";
import { PLANOS, type IdPlano, type Plano } from "./planos";

export type OpcaoPlano = {
  id: IdPlano;
  nome: string;
  precoCentavos: number;
  perguntasDia: number;
  resumo: string;
  precoFinal: number;
  desconto: number;
  playground: boolean;
  figuras: boolean;
  voz: boolean;
  prioridade: number;
  inclui: string[];
};

export type Pendente = { id: string; plano: string; criadoEm: string; situacao?: "expired" | "failed" };

export type DadosPlanos = {
  atual: string;
  liberado?: boolean;
  restantes: number;
  ate: string | null;
  teto: number;
  pendentes: Pendente[];
  opcoes: OpcaoPlano[];
};

type LeituraPlanos = Pick<
  DiarioArquivo,
  | "planoContratadoDe"
  | "pessoaExistente"
  | "liberacaoAtual"
  | "restantes"
  | "tetoDoDia"
  | "checkoutsDoUsuario"
  | "precoCobrado"
  | "descontoDe"
  | "modelosDesligadosAtuais"
>;

function incluiDo(plano: Plano, desligados: readonly IdModelo[]): string[] {
  const modelo = MODELOS.find((item) => item.planoMinimo === plano.id);
  const linhaModelo = modelo && !desligados.includes(modelo.id)
    ? `${modelo.nome}: ${modelo.descricao.charAt(0).toLowerCase()}${modelo.descricao.slice(1)}`
    : "";
  return [
    linhaModelo,
    `${plano.perguntasDia} perguntas por dia`,
    plano.playground ? "Playground: exemplos interativos para mexer" : "",
    plano.figuras ? "Figuras: desenhos na explicação" : "",
    plano.voz ? "Conversa por voz" : "",
    plano.prioridade === 2 ? "Resposta primeiro nos horários de pico" : plano.prioridade === 1 ? "Prioridade nos horários de pico" : "",
  ].filter(Boolean);
}

export function dadosDosPlanos(diario: LeituraPlanos, userId: string, agora = Date.now()): DadosPlanos {
  const plano = diario.planoContratadoDe(userId, agora);
  const pessoa = diario.pessoaExistente(userId);
  const desligados = diario.modelosDesligadosAtuais();
  return {
    atual: plano.id,
    liberado: diario.liberacaoAtual().tutorParaTodos,
    restantes: diario.restantes(userId, agora),
    ate: pessoa?.plano === plano.id ? pessoa.planoAte : null,
    teto: diario.tetoDoDia(userId, agora),
    pendentes: diario.checkoutsDoUsuario(userId).map(({ id, plano: destino, criadoEm, situacao }) => ({
      id, plano: destino, criadoEm, ...(situacao ? { situacao } : {}),
    })),
    opcoes: PLANOS.map((item) => ({
      id: item.id,
      nome: item.nome,
      precoCentavos: item.precoCentavos,
      perguntasDia: item.perguntasDia,
      resumo: item.resumo,
      precoFinal: diario.precoCobrado(item.id, agora),
      desconto: diario.descontoDe(item.id, agora),
      playground: item.playground,
      figuras: item.figuras,
      voz: item.voz,
      prioridade: item.prioridade,
      inclui: incluiDo(item, desligados),
    })),
  };
}
