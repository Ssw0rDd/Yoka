import { z } from "zod";
import { detalheDeUso } from "@/lib/admin/log";
import { diarioAtual } from "@/lib/diario/arquivo";
import { pedirJson } from "@/lib/preparo/modelo";
import { PROMPT_ACERVO, PROMPT_ACERVO_PAGINAS, PROMPT_EDITAL } from "@/lib/preparo/prompts";
import { MATERIAS, ehMateria, exameDe, temasDe, type IdMateria } from "@/lib/vestibular/catalogo";
import {
  alterarConteudoAcervo, apagarArquivosDoItem, descartarEnvio, itemDoAcervo, lerEnvio, lerPdf, mudarItem,
} from "./armazem";
import { temasUsadosNoAcervo } from "./incidencia";
import { semTexto, textoDasPaginas } from "./pdf-texto";
import { conferencia, dividirQuestoes, lerGabarito, numerosDoCartao } from "./questoes";
import type { Alternativa, ConteudoAcervo, EditalExtraido, Gabarito, ItemAcervo, Lingua, QuestaoAcervo } from "./tipos";

export const BLOCO_QUESTOES = 6;
export const BLOCO_PAGINAS = 2;
export const PARALELO = 3;
const TETO_TRECHO_EDITAL = 14_000;
const TETO_BRUTO_PEDIDO = 2_500;

const itemSchema = z.object({
  numero: z.coerce.number().int(),
  lingua: z.string().optional().default(""),
  pagina: z.coerce.number().int().optional(),
  materia: z.string().optional().default(""),
  tema: z.string().optional().default(""),
  stem: z.string().optional().default(""),
  choices: z.array(z.object({ key: z.string(), label: z.string().optional().default("") })).optional().default([]),
  figura: z.boolean().optional().default(false),
});
export const blocoAcervoSchema = z.object({ items: z.array(itemSchema) });
export const editalSchema = z.object({
  temas: z.record(z.string(), z.array(z.string())).optional().default({}),
  obras: z.array(z.string()).optional().default([]),
});

export type ItemBruto = z.infer<typeof itemSchema>;
export type PedirAcervo = <T>(prompt: string, usuario: string, schema: z.ZodType<T>, sinal: AbortSignal) => Promise<T>;

type Execucao = { controle: AbortController; feitas: number; total: number; etapa: string };
type AmbienteGlobal = typeof globalThis & { __yokaAcervo?: Map<string, Execucao> };
const execucoes = () => ((globalThis as AmbienteGlobal).__yokaAcervo ??= new Map());

export function processandoAgora(id: string): boolean {
  return execucoes().has(id);
}

export function progressoDe(id: string): { feitas: number; total: number; etapa: string } | null {
  const execucao = execucoes().get(id);
  return execucao ? { feitas: execucao.feitas, total: execucao.total, etapa: execucao.etapa } : null;
}

export function pararProcessamento(id: string): boolean {
  const execucao = execucoes().get(id);
  execucao?.controle.abort();
  return Boolean(execucao);
}

const limpar = (texto: string, teto: number) => texto.replace(/\s+/g, " ").trim().slice(0, teto);
const semMarcas = (texto: string) => texto.replace(/[<>]/g, " ");

export function aplicarClassificacao(questao: QuestaoAcervo, bruto: ItemBruto): QuestaoAcervo {
  const materia = ehMateria(bruto.materia) && bruto.materia !== "redacao" ? bruto.materia : questao.materia;
  const stem = bruto.stem.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const vistas = new Set<string>();
  const choices: Alternativa[] = [];
  for (const opcao of bruto.choices) {
    const key = opcao.key.trim().toUpperCase().replace(/[^A-E]/g, "").slice(0, 1);
    const label = limpar(opcao.label, 600);
    if (!key || vistas.has(key) || !label) continue;
    vistas.add(key);
    choices.push({ key, label });
  }
  choices.sort((a, b) => a.key.localeCompare(b.key));
  return {
    ...questao,
    materia,
    tema: limpar(bruto.tema, 60) || questao.tema,
    stem: stem.length >= 20 ? stem.slice(0, 4000) : questao.stem,
    choices: choices.length >= 4 ? choices : questao.choices,
    figura: bruto.figura,
  };
}

function linguaDe(valor: string): Lingua | undefined {
  return valor === "ingles" || valor === "espanhol" ? valor : undefined;
}

const chaveDaQuestao = (questao: Pick<QuestaoAcervo, "numero" | "lingua">) => `${questao.numero}:${questao.lingua ?? ""}`;

async function cabecalhoDoPedido(item: ItemAcervo): Promise<{ prova: string; materias: IdMateria[]; temas: string }> {
  const exame = exameDe(item.exame);
  const materias = (exame?.materias ?? (Object.keys(MATERIAS) as IdMateria[])).filter((materia) => materia !== "redacao");
  const usados = await temasUsadosNoAcervo(item.exame);
  const temas = materias.map((materia) => {
    const doCatalogo = exame ? temasDe(exame, materia).map((tema) => tema.nome) : MATERIAS[materia].temas.map((tema) => tema.nome);
    const juntos = [...new Set([...(usados[materia] ?? []).slice(0, 12), ...doCatalogo])];
    return `${materia}: ${juntos.join("; ")}`;
  }).join("\n");
  const prova = exame ? `${exame.sigla} ${item.ano}${item.rotulo ? `, ${item.rotulo}` : ""} (${exame.nome}, banca ${exame.banca})` : `Prova ${item.ano}`;
  return { prova: semMarcas(prova), materias, temas: semMarcas(temas) };
}

export function pedidoDeQuestoes(cabecalho: { prova: string; materias: IdMateria[]; temas: string }, questoes: QuestaoAcervo[]): string {
  return [
    `<prova>${cabecalho.prova}</prova>`,
    `<materias>${cabecalho.materias.join(", ")}</materias>`,
    `<temas>\n${cabecalho.temas}\n</temas>`,
    ...questoes.map((questao) => `<questao numero="${questao.numero}"${questao.lingua ? ` lingua="${questao.lingua}"` : ""}>\n${semMarcas(questao.bruto.slice(0, TETO_BRUTO_PEDIDO))}\n</questao>`),
  ].join("\n");
}

function pedidoDePaginas(cabecalho: { prova: string; materias: IdMateria[]; temas: string }, paginas: { numero: number; texto: string }[]): string {
  return [
    `<prova>${cabecalho.prova}</prova>`,
    `<materias>${cabecalho.materias.join(", ")}</materias>`,
    `<temas>\n${cabecalho.temas}\n</temas>`,
    ...paginas.map((pagina) => `<pagina numero="${pagina.numero}">\n${semMarcas(pagina.texto.slice(0, 9_000))}\n</pagina>`),
  ].join("\n");
}

async function emParalelo<T>(tarefas: T[], fazer: (tarefa: T) => Promise<void>, sinal: AbortSignal) {
  let proxima = 0;
  const trabalhador = async () => {
    while (proxima < tarefas.length && !sinal.aborted) {
      const atual = tarefas[proxima]!;
      proxima += 1;
      await fazer(atual);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALELO, tarefas.length) }, trabalhador));
}

async function classificarProva(item: ItemAcervo, paginas: string[], execucao: Execucao, pedir: PedirAcervo): Promise<QuestaoAcervo[]> {
  const cabecalho = await cabecalhoDoPedido(item);
  const sinal = execucao.controle.signal;
  const divididas = dividirQuestoes(paginas, { alternativas: exameDe(item.exame)?.formato.alternativas ?? 5 });
  const porChave = new Map<string, QuestaoAcervo>();

  const gravar = async () => {
    const ordemDaLingua = (questao: QuestaoAcervo) => (questao.lingua === "espanhol" ? 1 : 0);
    const lista = [...porChave.values()].sort((a, b) => a.numero - b.numero || ordemDaLingua(a) - ordemDaLingua(b));
    await alterarConteudoAcervo(item.id, (conteudo) => ({ conteudo: { ...conteudo, questoes: lista }, valor: undefined }));
  };

  if (divididas.length >= 5) {
    for (const questao of divididas) porChave.set(chaveDaQuestao(questao), questao);
    const faltam = () => [...porChave.values()].filter((questao) => !questao.materia || !questao.stem);
    execucao.etapa = "classificando";
    for (let passe = 0; passe < 2 && !sinal.aborted; passe += 1) {
      const pendentes = faltam();
      if (!pendentes.length) break;
      const blocos: QuestaoAcervo[][] = [];
      for (let i = 0; i < pendentes.length; i += BLOCO_QUESTOES) blocos.push(pendentes.slice(i, i + BLOCO_QUESTOES));
      execucao.total = porChave.size;
      await emParalelo(blocos, async (bloco) => {
        try {
          const resposta = await pedir(PROMPT_ACERVO, pedidoDeQuestoes(cabecalho, bloco), blocoAcervoSchema, sinal);
          const usadas = new Set<string>();
          for (const bruto of resposta.items) {
            const livres = bloco.filter((questao) => questao.numero === bruto.numero && !usadas.has(chaveDaQuestao(questao)));
            const escolhida = livres.find((questao) => (questao.lingua ?? "") === (linguaDe(bruto.lingua) ?? "")) ?? livres[0];
            if (!escolhida) continue;
            const chave = chaveDaQuestao(escolhida);
            usadas.add(chave);
            porChave.set(chave, aplicarClassificacao(porChave.get(chave) ?? escolhida, bruto));
          }
        } catch {
        }
        execucao.feitas = [...porChave.values()].filter((questao) => questao.materia).length;
        await gravar();
      }, sinal);
    }
    return [...porChave.values()];
  }

  execucao.etapa = "lendo páginas";
  const blocos: { numero: number; texto: string }[][] = [];
  for (let i = 0; i < paginas.length; i += BLOCO_PAGINAS) {
    blocos.push(paginas.slice(i, i + BLOCO_PAGINAS).map((texto, j) => ({ numero: i + j + 1, texto })));
  }
  execucao.total = blocos.length;
  await emParalelo(blocos.filter((bloco) => bloco.some((pagina) => pagina.texto.trim().length > 40)), async (bloco) => {
    try {
      const resposta = await pedir(PROMPT_ACERVO_PAGINAS, pedidoDePaginas(cabecalho, bloco), blocoAcervoSchema, sinal);
      for (const bruto of resposta.items) {
        if (bruto.numero < 1 || bruto.numero > 300) continue;
        const pagina = bloco.some((p) => p.numero === bruto.pagina) ? bruto.pagina! : bloco[0]!.numero;
        const base: QuestaoAcervo = { numero: bruto.numero, ...(linguaDe(bruto.lingua) ? { lingua: linguaDe(bruto.lingua) } : {}), pagina, bruto: "", materia: "", tema: "", stem: "", choices: [], figura: false };
        const pronta = aplicarClassificacao(base, bruto);
        const chave = chaveDaQuestao(pronta);
        if (porChave.has(chave)) continue;
        porChave.set(chave, { ...pronta, bruto: [pronta.stem, ...pronta.choices.map((c) => `${c.key}) ${c.label}`)].join("\n").slice(0, 4000) });
      }
    } catch {
    }
    execucao.feitas += 1;
    await gravar();
  }, sinal);
  return [...porChave.values()];
}

export function juntarEdital(partes: z.infer<typeof editalSchema>[]): EditalExtraido {
  const chave = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
  const temas: Partial<Record<IdMateria, string[]>> = {};
  const vistos = new Map<string, Set<string>>();
  const obras: string[] = [];
  const obrasVistas = new Set<string>();
  for (const parte of partes) {
    for (const [materia, lista] of Object.entries(parte.temas)) {
      if (!ehMateria(materia)) continue;
      const ja = vistos.get(materia) ?? new Set<string>();
      vistos.set(materia, ja);
      for (const tema of lista) {
        const limpo = limpar(tema, 80);
        if (!limpo || ja.has(chave(limpo)) || (temas[materia]?.length ?? 0) >= 60) continue;
        ja.add(chave(limpo));
        (temas[materia] ??= []).push(limpo);
      }
    }
    for (const obra of parte.obras) {
      const limpa = limpar(obra, 120);
      if (!limpa || obrasVistas.has(chave(limpa)) || obras.length >= 40) continue;
      obrasVistas.add(chave(limpa));
      obras.push(limpa);
    }
  }
  return { temas, obras };
}

export function trechosDoEdital(paginas: string[]): string[] {
  const trechos: string[] = [];
  let atual = "";
  paginas.forEach((pagina, i) => {
    const bloco = `[página ${i + 1}]\n${pagina.slice(0, TETO_TRECHO_EDITAL)}\n`;
    if (atual && atual.length + bloco.length > TETO_TRECHO_EDITAL) {
      trechos.push(atual);
      atual = "";
    }
    atual += bloco;
  });
  if (atual.trim()) trechos.push(atual);
  return trechos;
}

async function lerEdital(item: ItemAcervo, paginas: string[], execucao: Execucao, pedir: PedirAcervo): Promise<EditalExtraido> {
  const cabecalho = await cabecalhoDoPedido(item);
  const trechos = trechosDoEdital(paginas);
  execucao.etapa = "lendo o edital";
  execucao.total = trechos.length;
  const partes: z.infer<typeof editalSchema>[] = [];
  await emParalelo(trechos.map((texto, ordem) => ({ texto, ordem })), async ({ texto, ordem }) => {
    try {
      const resposta = await pedir(PROMPT_EDITAL, `<prova>${cabecalho.prova}</prova>\n<materias>${cabecalho.materias.join(", ")}</materias>\n<edital>\n${semMarcas(texto)}\n</edital>`, editalSchema, execucao.controle.signal);
      partes[ordem] = resposta;
    } catch {
    }
    execucao.feitas += 1;
  }, execucao.controle.signal);
  return juntarEdital(partes.filter(Boolean));
}

export function resumoDoConteudo(item: Pick<ItemAcervo, "tipo">, conteudo: ConteudoAcervo): Pick<ItemAcervo, "questoes" | "indexadas" | "temGabarito" | "aviso"> {
  if (item.tipo === "edital") {
    const total = Object.values(conteudo.edital?.temas ?? {}).reduce((soma, lista) => soma + (lista?.length ?? 0), 0);
    return { questoes: 0, indexadas: total, temGabarito: false, aviso: total || conteudo.edital?.obras.length ? "" : "Não achei conteúdo programático. Confira o PDF ou escreva os temas à mão." };
  }
  const temGabarito = Object.keys(conteudo.gabarito).length > 0;
  const { semGabarito, semQuestao, semMateria } = conferencia(conteudo.gabarito, conteudo.questoes);
  const lista = (numeros: number[]) => (numeros.length > 8 ? `${numeros.slice(0, 8).join(", ")}… (${numeros.length})` : numeros.join(", "));
  const avisos = [
    !temGabarito ? "Falta o gabarito." : "",
    semQuestao.length ? `Gabarito sem questão no PDF: ${lista(semQuestao)}.` : "",
    semGabarito.length ? `Questão sem gabarito: ${lista(semGabarito)}.` : "",
    semMateria.length ? `Sem matéria: ${lista(semMateria)}.` : "",
  ].filter(Boolean);
  return {
    questoes: numerosDoCartao(conteudo.gabarito, conteudo.questoes).length,
    indexadas: new Set(conteudo.questoes.filter((questao) => questao.materia).map((questao) => questao.numero)).size,
    temGabarito,
    aviso: avisos.join(" ").slice(0, 300),
  };
}

function pedirPadrao(): PedirAcervo {
  return async (prompt, usuario, schema, sinal) => {
    const diario = await diarioAtual();
    return pedirJson("acervo", prompt, usuario, schema, {
      prioridade: -1,
      signal: sinal,
      registrar: (uso) => diario.registrarLog("modelo", detalheDeUso(uso)),
    });
  };
}

async function registrar(texto: string) {
  try {
    (await diarioAtual()).registrarLog("livraria", texto.slice(0, 300));
  } catch {
  }
}

export function iniciarProcessamento(id: string, opcoes: { pedir?: PedirAcervo } = {}): boolean {
  if (processandoAgora(id)) return false;
  const execucao: Execucao = { controle: new AbortController(), feitas: 0, total: 0, etapa: "lendo o PDF" };
  execucoes().set(id, execucao);
  const pedir = opcoes.pedir ?? pedirPadrao();
  const promessa = (async () => {
    const item = await itemDoAcervo(id);
    if (!item) return;
    const falhou = (aviso: string, extra: Partial<ItemAcervo> = {}) =>
      mudarItem(id, (atual) => ({ ...extra, aviso, ...(atual.status === "publicada" ? {} : { status: "falhou" as const }) }));
    await mudarItem(id, (atual) => (atual.status === "publicada" ? { aviso: "" } : { status: "processando", aviso: "" }));
    const bytes = await lerPdf(id);
    if (!bytes) {
      await falhou("O PDF não está no disco. Suba de novo.");
      return;
    }
    let paginas: string[];
    try {
      paginas = await textoDasPaginas(bytes, execucao.controle.signal);
    } catch (erro) {
      await falhou(erro instanceof Error ? erro.message.slice(0, 200) : "Não consegui ler o PDF.");
      return;
    }
    if (semTexto(paginas)) {
      await falhou("O PDF não tem texto (parece escaneado). Suba a versão com texto selecionável.", { paginas: paginas.length });
      return;
    }
    await alterarConteudoAcervo(id, (conteudo) => ({ conteudo: { ...conteudo, paginas }, valor: undefined }));
    await mudarItem(id, { paginas: paginas.length });

    if (item.tipo === "prova") {
      await classificarProva(item, paginas, execucao, pedir);
    } else {
      const edital = await lerEdital(item, paginas, execucao, pedir);
      if (!execucao.controle.signal.aborted) {
        await alterarConteudoAcervo(id, (conteudo) => ({ conteudo: { ...conteudo, edital }, valor: undefined }));
      }
    }
    const conteudo = await alterarConteudoAcervo(id, (atual) => ({ conteudo: atual, valor: atual }));
    const parou = execucao.controle.signal.aborted;
    const resumo = resumoDoConteudo(item, conteudo);
    await mudarItem(id, (atual) => ({
      ...resumo,
      status: atual.status === "publicada" ? "publicada" : "revisar",
      aviso: parou ? `Parado no meio. ${resumo.aviso}`.trim() : resumo.aviso,
    }));
    await registrar(`${item.exame} ${item.ano} ${item.rotulo}: ${item.tipo === "prova" ? `${resumo.indexadas}/${resumo.questoes} questões classificadas` : `${resumo.indexadas} temas do edital`}${parou ? " (parado)" : ""}`);
  })()
    .catch(async () => {
      const aviso = "O processamento parou com erro. Tente reprocessar.";
      await mudarItem(id, (atual) => ({ aviso, ...(atual.status === "publicada" ? {} : { status: "falhou" as const }) })).catch(() => {});
    })
    .finally(async () => {
      if (!(await itemDoAcervo(id).catch(() => null))) await apagarArquivosDoItem(id).catch(() => {});
      execucoes().delete(id);
    });
  ultimaPromessa.set(id, promessa);
  return true;
}

const ultimaPromessa = new Map<string, Promise<void>>();

export async function esperarProcessamento(id: string): Promise<void> {
  await ultimaPromessa.get(id);
}

export async function aplicarGabaritoTexto(id: string, texto: string): Promise<{ lidos: number; gabarito: Gabarito }> {
  const gabarito = lerGabarito(texto);
  const lidos = Object.keys(gabarito).length;
  if (!lidos) return { lidos, gabarito };
  await salvarGabarito(id, gabarito);
  return { lidos, gabarito };
}

export async function salvarGabarito(id: string, gabarito: Gabarito): Promise<ItemAcervo | null> {
  const conteudo = await alterarConteudoAcervo(id, (atual) => {
    const novo = { ...atual, gabarito };
    return { conteudo: novo, valor: novo };
  });
  const item = await itemDoAcervo(id);
  if (!item) return null;
  return mudarItem(id, resumoDoConteudo(item, conteudo));
}

export async function gabaritoDoEnvio(id: string): Promise<{ lidos: number } | { erro: string }> {
  const bytes = await lerEnvio(id, "gabarito");
  if (!bytes) return { erro: "O gabarito não chegou. Envie de novo." };
  try {
    const paginas = await textoDasPaginas(bytes);
    const { lidos } = await aplicarGabaritoTexto(id, paginas.join("\n"));
    if (!lidos) return { erro: "Não achei o gabarito nesse PDF. Cole o texto (\"1 A\", \"2 C\"…) no campo." };
    return { lidos };
  } catch (erro) {
    return { erro: erro instanceof Error ? erro.message : "Não consegui ler o PDF do gabarito." };
  } finally {
    await descartarEnvio(id, "gabarito");
  }
}
