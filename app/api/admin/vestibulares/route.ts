import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { DIA_RE } from "@/lib/diario/preparo";
import { permitir } from "@/lib/limite";
import { EXAMES, exameDe } from "@/lib/vestibular/catalogo";
import { dataDoExame } from "@/lib/vestibular/dias";

export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const ajustes = acesso.diario.preparoAtual().datas;
  return Response.json({
    exames: EXAMES.filter((exame) => exame.id !== "outro").map((exame) => ({
      id: exame.id,
      sigla: exame.sigla,
      nome: exame.nome,
      catalogo: exame.proxima,
      ajuste: ajustes[exame.id] ?? null,
      vale: dataDoExame(exame, ajustes),
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { id?: unknown; data?: unknown; situacao?: unknown } | null;
  const exame = typeof corpo?.id === "string" ? exameDe(corpo.id) : null;
  if (!exame || exame.id === "outro") return invalido("Prova desconhecida.");
  const data = corpo?.data;
  if (data !== null && (typeof data !== "string" || !DIA_RE.test(data) || !Number.isFinite(Date.parse(`${data}T00:00:00Z`)))) {
    return invalido("Data no formato AAAA-MM-DD.");
  }
  const situacao = corpo?.situacao === "confirmada" ? "confirmada" : "prevista";
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    atual.diario.definirDataVestibular(exame.id, data ? { data, situacao } : null, atual.userId);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return Response.json({ vale: dataDoExame(exame, atual.diario.preparoAtual().datas) });
  });
}
