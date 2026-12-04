import { adminAutorizado } from "@/lib/admin/acesso";
import { avisoDaManutencao, manutencaoAtiva } from "@/lib/admin/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { falha } from "./http";

// Durante a manutenção só admin passa; os outros recebem 503 com o aviso do painel.
export async function freioManutencao(userId: string): Promise<Response | null> {
  const diario = await diarioAtual();
  const estado = diario.manutencaoAtual();
  if (!manutencaoAtiva(estado)) return null;
  const pessoa = diario.pessoaExistente(userId);
  if (adminAutorizado(pessoa?.email ?? "", userId)) return null;
  return falha(503, "MANUTENCAO", avisoDaManutencao(estado));
}

// Links de prova, salas e cadastro não carregam sessão. Só as gravações deles param; a leitura pública continua.
export async function freioManutencaoPublica(): Promise<Response | null> {
  const estado = (await diarioAtual()).manutencaoAtual();
  return manutencaoAtiva(estado) ? falha(503, "MANUTENCAO", avisoDaManutencao(estado)) : null;
}
