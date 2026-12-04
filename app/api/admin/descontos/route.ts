import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

const PAGOS = new Set(["estudo", "foco", "tutor"]);

// Desconto percentual num plano pago. Prazo em horas; vazio deixa o desconto sem fim.
export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { plano?: unknown; percentual?: unknown; horas?: unknown } | null;
  if (typeof corpo?.plano !== "string" || !PAGOS.has(corpo.plano)) return invalido("Escolha Estudo, Foco ou Tutor.");
  const percentual = Number(corpo.percentual);
  const horas = corpo.horas === undefined || corpo.horas === null || corpo.horas === "" ? null : Number(corpo.horas);
  if (horas !== null && (!Number.isInteger(horas) || horas < 1 || horas > 8760)) return invalido("O prazo fica entre 1 hora e um ano, ou em branco.");
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    const erro = atual.diario.definirDesconto(corpo.plano as "estudo" | "foco" | "tutor", percentual, horas, atual.userId);
    if (erro) return invalido(erro);
    try {
      await atual.diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar a alteração.");
    }
    return Response.json({ precos: atual.diario.precos() });
  });
}
