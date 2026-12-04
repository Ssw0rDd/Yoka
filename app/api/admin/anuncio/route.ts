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

// Publica o anúncio geral, de 1 a 168 horas (24 se não vier prazo). Um anúncio novo substitui o anterior.
export async function PUT(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = (await corpoJson(req)) as { texto?: unknown; horas?: unknown; nivel?: unknown } | null;
  const texto = typeof corpo?.texto === "string" ? corpo.texto : "";
  const horas = typeof corpo?.horas === "number" ? corpo.horas : 24;
  if (!texto.trim() || horas < 1 || horas > 168) return invalido("Escreva o anúncio (4 a 140 letras) e um prazo de 1 a 168 horas.");
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    const anuncio = atual.diario.publicarAnuncio(texto, horas, atual.userId, corpo?.nivel);
    if (!anuncio) return invalido("O anúncio ficou vazio.");
    const falhou = await gravar(atual, desfazer);
    if (falhou) return falhou;
    return Response.json({ anuncio });
  });
}

// Tira o anúncio do ar.
export async function DELETE() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  return comPainelAtual(acesso, async (atual) => {
    const desfazer = atual.diario.prepararReversaoPainel();
    atual.diario.apagarAnuncio(atual.userId);
    const falhou = await gravar(atual, desfazer);
    if (falhou) return falhou;
    return Response.json({ anuncio: null });
  });
}
