import { z } from "zod";
import { exigirAdmin } from "@/lib/admin/acesso";
import { corpoJson, invalido } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { alterarIndice, listarAcervo, novoIdDoAcervo } from "@/lib/livraria/armazem";
import { tituloDoItem } from "@/lib/livraria/entrega";
import { progressoDe } from "@/lib/livraria/indexar";
import { ANO_MAX, ANO_MIN, TAMANHO_PARTE, TETO_PDF, type ItemAcervo } from "@/lib/livraria/tipos";
import { exameDe } from "@/lib/vestibular/catalogo";

const SEM_CACHE = { "Cache-Control": "private, no-store" };

export async function GET() {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const itens = (await listarAcervo())
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))
    .map((item) => ({ ...item, titulo: tituloDoItem(item), progresso: progressoDe(item.id) }));
  return Response.json({ itens, limites: { parte: TAMANHO_PARTE, teto: TETO_PDF, anoMin: ANO_MIN, anoMax: ANO_MAX } }, { headers: SEM_CACHE });
}

const novoSchema = z.object({
  tipo: z.enum(["prova", "edital"]),
  exame: z.string().max(40),
  ano: z.number().int().min(ANO_MIN).max(ANO_MAX),
  rotulo: z.string().max(60).optional(),
  bytes: z.number().int().min(1).max(TETO_PDF),
});

export async function POST(req: Request) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-livraria-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const corpo = novoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido(`Diga o tipo, a prova, o ano (${ANO_MIN} a ${ANO_MAX}) e o tamanho do PDF (até ${Math.round(TETO_PDF / 1024 / 1024)} MB).`);
  const exame = exameDe(corpo.data.exame);
  if (!exame || exame.id === "outro") return invalido("Escolha uma prova do catálogo.");
  const agora = new Date().toISOString();
  const item: ItemAcervo = {
    id: novoIdDoAcervo(),
    tipo: corpo.data.tipo,
    exame: exame.id,
    ano: corpo.data.ano,
    rotulo: (corpo.data.rotulo ?? "").replace(/\s+/g, " ").trim().slice(0, 60),
    status: "enviando",
    paginas: 0,
    questoes: 0,
    indexadas: 0,
    temGabarito: false,
    bytes: corpo.data.bytes,
    aviso: "",
    criadoEm: agora,
    atualizadoEm: agora,
    publicadoEm: null,
    por: acesso.userId,
  };
  await alterarIndice((itens) => ({ itens: [...itens, item], valor: undefined }));
  acesso.diario.anotarAcaoDoPainel(acesso.userId, "livraria-enviar", `${item.id}:${tituloDoItem(item)}`);
  return Response.json({ item: { ...item, titulo: tituloDoItem(item), progresso: null }, parte: TAMANHO_PARTE }, { status: 201 });
}
