import { adminAutorizado } from "@/lib/admin/acesso";
import { avisoDaManutencao, manutencaoAtiva } from "@/lib/admin/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { falha } from "./http";

export async function freioManutencao(userId: string): Promise<Response | null> {
  const diario = await diarioAtual();
  const estado = diario.manutencaoAtual();
  if (!manutencaoAtiva(estado)) return null;
  const pessoa = diario.pessoaExistente(userId);
  if (adminAutorizado(pessoa?.email ?? "", userId)) return null;
  return falha(503, "MANUTENCAO", avisoDaManutencao(estado));
}

export async function freioManutencaoPublica(): Promise<Response | null> {
  const estado = (await diarioAtual()).manutencaoAtual();
  return manutencaoAtiva(estado) ? falha(503, "MANUTENCAO", avisoDaManutencao(estado)) : null;
}
