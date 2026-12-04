import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { corpoJson, falha, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";

async function gravar(acesso: { diario: { garantirGravado: () => Promise<void> } }, desfazer: () => void) {
  try {
    await acesso.diario.garantirGravado();
    return null;
  } catch {
    desfazer();
    return falha(503, "INTERNO", "Não consegui guardar a alteração.");
  }
}

// Liga ou desliga a manutenção, com aviso e fim opcional. Admins continuam usando o app normalmente.
export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { ligada?: unknown; texto?: unknown; ate?: unknown } | null;
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    const manutencao = atual.diario.definirManutencao({
      ligada: Boolean(corpo?.ligada),
      texto: typeof corpo?.texto === "string" ? corpo.texto : "",
      ate: typeof corpo?.ate === "string" ? corpo.ate : null,
    }, atual.userId);
    const falhou = await gravar(atual, desfazer);
    if (falhou) return falhou;
    return Response.json({ manutencao });
  });
}
