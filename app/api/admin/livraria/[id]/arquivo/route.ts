import { exigirAdmin } from "@/lib/admin/acesso";
import { falha, invalido, naoEncontrado } from "@/lib/api/http";
import { anexarParte, itemDoAcervo, type AlvoEnvio } from "@/lib/livraria/armazem";
import { TAMANHO_PARTE, TETO_PDF } from "@/lib/livraria/tipos";

export async function PUT(req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item) return naoEncontrado("Item da Livraria");
  const url = new URL(req.url);
  const alvo: AlvoEnvio = url.searchParams.get("alvo") === "gabarito" ? "gabarito" : "prova";
  const parte = Number(url.searchParams.get("parte"));
  if (!Number.isInteger(parte) || parte < 0 || parte > 1000) return invalido("Parte inválida.");
  if (alvo === "prova" && item.status !== "enviando") return falha(409, "CONFLITO", "O PDF deste item já chegou.");
  const declarado = Number(req.headers.get("content-length") ?? "0");
  if (declarado > TAMANHO_PARTE) return invalido("Parte grande demais.");
  const bytes = Buffer.from(await req.arrayBuffer());
  if (!bytes.length || bytes.length > TAMANHO_PARTE) return invalido("Parte vazia ou grande demais.");
  const total = await anexarParte(id, alvo, parte, bytes, alvo === "prova" ? Math.min(item.bytes, TETO_PDF) : 20 * 1024 * 1024);
  if (total === "fora-de-ordem") return falha(409, "CONFLITO", "As partes chegaram fora de ordem. Envie de novo do começo.");
  if (total === "grande-demais") return invalido("O arquivo passou do tamanho avisado.");
  return Response.json({ recebidos: total });
}
