import { exigirAdmin } from "@/lib/admin/acesso";
import { estatisticasVestibular, tituloParaEquipe } from "@/lib/admin/vestibular";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { gerandoAgora, pararGeracao, provaPublica } from "@/lib/simulado/provas-pessoais";

const SEM_CACHE = { "Cache-Control": "private, no-store" };
const ID_PROVA = /^[a-z0-9-]{6,60}$/;

export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { diario } = acesso;
  const preparo = diario.preparoAtual();
  const provasPessoais = Object.fromEntries(Object.entries(preparo.provasPessoais)
    .map(([userId, lista]) => [userId, lista.map((prova) => ({ ...prova, prontas: provaPublica(prova).prontas }))]));
  const numeros = estatisticasVestibular(diario.vestibularesPorPessoa(), { ...preparo, provasPessoais }, diaEmSaoPaulo(), gerandoAgora);
  const nomes = diario.nomesDe(numeros.provasPessoais.emAndamento.map((prova) => prova.userId));
  return Response.json({ ...numeros, nomes }, { headers: SEM_CACHE });
}

export async function POST(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { acao?: unknown; provaId?: unknown } | null;
  if (corpo?.acao !== "parar" || typeof corpo.provaId !== "string" || !ID_PROVA.test(corpo.provaId)) {
    return invalido("Diga qual prova parar.");
  }
  const provaId = corpo.provaId;
  const dona = Object.entries(acesso.diario.preparoAtual().provasPessoais)
    .flatMap(([userId, lista]) => lista.filter((prova) => prova.id === provaId).map((prova) => ({ userId, prova })))[0];
  if (!dona) return falha(404, "NAO_ENCONTRADO", "Essa prova não existe mais.");
  if (!pararGeracao(provaId)) return falha(409, "CONFLITO", "Essa prova não está sendo montada agora.");
  acesso.diario.anotarAcaoDoPainel(acesso.userId, "parar-prova-pessoal", `${dona.userId}:${provaId}`);
  acesso.diario.registrarLog("prova-pessoal", `painel parou a montagem: ${tituloParaEquipe(dona.prova)} (${provaPublica(dona.prova).prontas}/${dona.prova.tamanho})`, dona.userId);
  return Response.json({ parada: true });
}
