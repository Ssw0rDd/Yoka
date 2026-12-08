import { exigirAdmin } from "@/lib/admin/acesso";
import { invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { gerandoAgora, gerarSimuladoDoDia, simuladoDoDia } from "@/lib/simulado/do-dia";

export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const dia = diaEmSaoPaulo();
  const preparo = acesso.diario.preparoAtual();
  const simulado = simuladoDoDia(preparo, dia);
  const entregas = Object.values(preparo.entregas).flat().filter((entrega) => entrega.dia === dia);
  return Response.json({
    dia,
    gerando: gerandoAgora(dia),
    geradoEm: simulado?.geradoEm ?? null,
    provas: (simulado?.provas ?? []).map((prova) => ({
      tamanho: prova.tamanho,
      status: prova.status,
      questoes: prova.itens.length,
      entregas: entregas.filter((entrega) => entrega.provaId === prova.id).length,
    })),
    redacao: simulado?.redacao?.titulo ?? null,
    temas: simulado?.temas ?? [],
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-simulado-${acesso.userId}`, 4)) return invalido("Espere um minuto antes de gerar de novo.");
  const corpo = (await req.json().catch(() => null)) as { tudo?: unknown } | null;
  const forcar = corpo?.tudo === true;
  const dia = diaEmSaoPaulo();
  if (gerandoAgora(dia)) return Response.json({ gerando: true });
  acesso.diario.registrarLog("simulado", forcar ? "painel pediu para refazer tudo" : "painel pediu para refazer o que falhou", acesso.userId);
  void gerarSimuladoDoDia(acesso.diario, { forcar });
  return Response.json({ gerando: true }, { status: 202 });
}
