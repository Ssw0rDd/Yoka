import { z } from "zod";
import { exigirAdmin } from "@/lib/admin/acesso";
import { corpoJson, falha, invalido, naoEncontrado } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import {
  alterarConteudoAcervo, alterarIndice, apagarArquivosDoItem, descartarEnvio, gravarPdf, itemDoAcervo, lerConteudoAcervo, lerEnvio, mudarItem,
} from "@/lib/livraria/armazem";
import { tituloDoItem } from "@/lib/livraria/entrega";
import {
  aplicarGabaritoTexto, gabaritoDoEnvio, iniciarProcessamento, pararProcessamento, processandoAgora, progressoDe, resumoDoConteudo, salvarGabarito,
} from "@/lib/livraria/indexar";
import { pareceUmPdf } from "@/lib/livraria/pdf-texto";
import { conferencia, gabaritoLimpo } from "@/lib/livraria/questoes";
import { ANO_MAX, ANO_MIN, type EditalExtraido, type ItemAcervo } from "@/lib/livraria/tipos";
import { ehMateria, type IdMateria } from "@/lib/vestibular/catalogo";

const SEM_CACHE = { "Cache-Control": "private, no-store" };
type Contexto = { params: Promise<{ id: string }> };

const comTitulo = (item: ItemAcervo) => ({ ...item, titulo: tituloDoItem(item), progresso: progressoDe(item.id) });

export async function GET(_req: Request, contexto: Contexto) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item) return naoEncontrado("Item da Livraria");
  const conteudo = await lerConteudoAcervo(id);
  return Response.json({
    item: comTitulo(item),
    questoes: (conteudo?.questoes ?? []).map((questao) => ({
      numero: questao.numero,
      lingua: questao.lingua ?? null,
      pagina: questao.pagina,
      materia: questao.materia,
      tema: questao.tema,
      figura: questao.figura,
      alternativas: questao.choices.length,
      inicio: (questao.stem || questao.bruto).replace(/\s+/g, " ").slice(0, 220),
    })),
    gabarito: conteudo?.gabarito ?? {},
    conferencia: conferencia(conteudo?.gabarito ?? {}, conteudo?.questoes ?? []),
    edital: conteudo?.edital ?? null,
  }, { headers: SEM_CACHE });
}

const acaoSchema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("concluir"), alvo: z.enum(["prova", "gabarito"]) }),
  z.object({ acao: z.literal("gabarito"), texto: z.string().max(100_000).optional(), gabarito: z.record(z.string(), z.unknown()).optional() }),
  z.object({ acao: z.literal("questao"), numero: z.number().int().min(1).max(300), lingua: z.enum(["ingles", "espanhol"]).nullable().optional(), materia: z.string().max(20), tema: z.string().max(80) }),
  z.object({ acao: z.literal("edital"), temas: z.record(z.string(), z.array(z.string().max(80)).max(80)), obras: z.array(z.string().max(120)).max(40) }),
  z.object({ acao: z.literal("dados"), ano: z.number().int().min(ANO_MIN).max(ANO_MAX), rotulo: z.string().max(60) }),
  z.object({ acao: z.enum(["publicar", "despublicar", "reprocessar", "parar"]) }),
]);

async function resumir(id: string): Promise<ItemAcervo | null> {
  const item = await itemDoAcervo(id);
  const conteudo = await lerConteudoAcervo(id);
  if (!item || !conteudo) return item;
  return mudarItem(id, resumoDoConteudo(item, conteudo));
}

export async function POST(req: Request, contexto: Contexto) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-livraria-${acesso.userId}`, 60)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item) return naoEncontrado("Item da Livraria");
  const corpo = acaoSchema.safeParse(await corpoJson(req));
  if (!corpo.success) return invalido("Ação desconhecida.");
  const pedido = corpo.data;
  const anotar = (acao: string) => acesso.diario.anotarAcaoDoPainel(acesso.userId, acao, `${id}:${tituloDoItem(item)}`);

  switch (pedido.acao) {
    case "concluir": {
      if (pedido.alvo === "gabarito") {
        if (item.tipo !== "prova") return invalido("Edital não tem gabarito.");
        const lido = await gabaritoDoEnvio(id);
        if ("erro" in lido) return invalido(lido.erro);
        anotar("livraria-editar");
        return Response.json({ item: comTitulo((await itemDoAcervo(id))!), lidos: lido.lidos });
      }
      if (item.status !== "enviando") return falha(409, "CONFLITO", "O PDF deste item já chegou.");
      const bytes = await lerEnvio(id, "prova");
      if (!bytes || bytes.length !== item.bytes) return invalido("O PDF não chegou inteiro. Envie de novo.");
      if (!pareceUmPdf(bytes)) {
        await descartarEnvio(id, "prova");
        return invalido("O arquivo não é um PDF.");
      }
      await gravarPdf(id, bytes);
      await descartarEnvio(id, "prova");
      const novo = await mudarItem(id, { status: "processando" });
      iniciarProcessamento(id);
      return Response.json({ item: comTitulo(novo ?? item) });
    }
    case "gabarito": {
      if (item.tipo !== "prova") return invalido("Edital não tem gabarito.");
      if (pedido.gabarito) {
        const limpo = gabaritoLimpo(pedido.gabarito);
        const novo = await salvarGabarito(id, limpo);
        anotar("livraria-editar");
        return Response.json({ item: comTitulo(novo ?? item), lidos: Object.keys(limpo).length });
      }
      const { lidos } = await aplicarGabaritoTexto(id, pedido.texto ?? "");
      if (!lidos) return invalido("Não achei nenhum par número e letra. Use uma linha por questão: \"1 A\", \"2 C\"…");
      anotar("livraria-editar");
      return Response.json({ item: comTitulo((await itemDoAcervo(id))!), lidos });
    }
    case "questao": {
      const materia = pedido.materia === "" ? "" : ehMateria(pedido.materia) ? pedido.materia : null;
      if (materia === null) return invalido("Matéria desconhecida.");
      const achou = await alterarConteudoAcervo(id, (conteudo) => {
        let mudou = false;
        const questoes = conteudo.questoes.map((questao) => {
          if (questao.numero !== pedido.numero || (pedido.lingua && questao.lingua !== pedido.lingua)) return questao;
          mudou = true;
          return { ...questao, materia: materia as IdMateria | "", tema: pedido.tema.replace(/\s+/g, " ").trim().slice(0, 60) };
        });
        return { conteudo: { ...conteudo, questoes }, valor: mudou };
      });
      if (!achou) return naoEncontrado("Questão");
      anotar("livraria-editar");
      return Response.json({ item: comTitulo((await resumir(id)) ?? item) });
    }
    case "edital": {
      if (item.tipo !== "edital") return invalido("Só edital tem conteúdo programático.");
      const temas: EditalExtraido["temas"] = {};
      for (const [materia, lista] of Object.entries(pedido.temas)) {
        if (!ehMateria(materia)) continue;
        const limpos = [...new Set(lista.map((tema) => tema.replace(/\s+/g, " ").trim()).filter(Boolean))].slice(0, 60);
        if (limpos.length) temas[materia] = limpos;
      }
      const obras = [...new Set(pedido.obras.map((obra) => obra.replace(/\s+/g, " ").trim()).filter(Boolean))];
      await alterarConteudoAcervo(id, (conteudo) => ({ conteudo: { ...conteudo, edital: { temas, obras } }, valor: undefined }));
      anotar("livraria-editar");
      return Response.json({ item: comTitulo((await resumir(id)) ?? item) });
    }
    case "dados": {
      const novo = await mudarItem(id, { ano: pedido.ano, rotulo: pedido.rotulo.replace(/\s+/g, " ").trim() });
      anotar("livraria-editar");
      return Response.json({ item: comTitulo(novo ?? item) });
    }
    case "publicar": {
      if (processandoAgora(id)) return falha(409, "CONFLITO", "Espere o processamento terminar.");
      if (item.status !== "revisar" && item.status !== "publicada") return falha(409, "CONFLITO", "Só dá para publicar depois do processamento.");
      if (item.tipo === "prova" && !item.temGabarito) return falha(409, "CONFLITO", "Falta o gabarito: sem ele o cartão-resposta não corrige.");
      const novo = await mudarItem(id, (atual) => ({ status: "publicada", publicadoEm: atual.publicadoEm ?? new Date().toISOString() }));
      anotar("livraria-publicar");
      return Response.json({ item: comTitulo(novo ?? item) });
    }
    case "despublicar": {
      if (item.status !== "publicada") return falha(409, "CONFLITO", "Este item não está publicado.");
      const novo = await mudarItem(id, { status: "revisar" });
      anotar("livraria-despublicar");
      return Response.json({ item: comTitulo(novo ?? item) });
    }
    case "reprocessar": {
      if (item.status === "enviando") return falha(409, "CONFLITO", "O PDF ainda não chegou.");
      if (!iniciarProcessamento(id)) return falha(409, "CONFLITO", "Já está processando.");
      anotar("livraria-editar");
      return Response.json({ item: comTitulo((await itemDoAcervo(id)) ?? item) });
    }
    case "parar": {
      if (!pararProcessamento(id)) return falha(409, "CONFLITO", "Não está processando agora.");
      return Response.json({ parado: true });
    }
  }
}

export async function DELETE(_req: Request, contexto: Contexto) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  const { id } = await contexto.params;
  const item = await itemDoAcervo(id);
  if (!item) return naoEncontrado("Item da Livraria");
  pararProcessamento(id);
  await alterarIndice((itens) => ({ itens: itens.filter((atual) => atual.id !== id), valor: undefined }));
  await apagarArquivosDoItem(id);
  acesso.diario.anotarAcaoDoPainel(acesso.userId, "livraria-apagar", `${id}:${tituloDoItem(item)}`);
  return new Response(null, { status: 204 });
}
