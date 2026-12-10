import type { AcertoMateria, EntregaLivraria, ErroCaderno, QuestaoSimulado } from "@/lib/diario/preparo";
import { ERROS_POR_ENTREGA } from "@/lib/simulado/prova-pessoal";
import { exameDe } from "@/lib/vestibular/catalogo";
import { chaveDe, numerosDoCartao, questaoDoNumero, temLinguas } from "./questoes";
import type { ConteudoAcervo, ItemAcervo, Lingua, QuestaoAcervo } from "./tipos";

export type RespostaCartao = { numero: number; letra: string };
export type StatusNumero = "certa" | "errada" | "branco" | "anulada";
export type ResultadoNumero = { numero: number; status: StatusNumero; marcada: string; certa: string; materia: string; pagina: number | null };

export function tituloDoItem(item: Pick<ItemAcervo, "exame" | "ano" | "rotulo" | "tipo">): string {
  const sigla = exameDe(item.exame)?.sigla ?? item.exame.toUpperCase();
  const base = `${sigla} ${item.ano}${item.rotulo ? ` · ${item.rotulo}` : ""}`;
  return item.tipo === "edital" ? `Edital · ${base}` : base;
}

export function letrasDaProva(item: Pick<ItemAcervo, "exame">, conteudo: Pick<ConteudoAcervo, "gabarito">): string[] {
  const doGabarito = Object.values(conteudo.gabarito).flatMap((entrada) => (typeof entrada === "string" ? [entrada] : [entrada.ingles, entrada.espanhol]));
  const usaE = doGabarito.includes("E") || (exameDe(item.exame)?.formato.alternativas ?? 5) === 5;
  return usaE ? ["A", "B", "C", "D", "E"] : ["A", "B", "C", "D"];
}

const idDaQuestao = (item: ItemAcervo, numero: number, variante: Lingua | null) => `${item.id}-q${numero}${variante === "espanhol" ? "-es" : ""}`;

function varianteDe(conteudo: ConteudoAcervo, numero: number, lingua: Lingua | null): Lingua | null {
  const entrada = conteudo.gabarito[String(numero)];
  return lingua && entrada !== null && typeof entrada === "object" ? lingua : null;
}

export function questaoDoErro(
  item: ItemAcervo, questao: QuestaoAcervo | null, numero: number, lingua: Lingua | null, certa: string, letras: string[],
  variante: Lingua | null = questao?.lingua ?? null,
): QuestaoSimulado {
  const sigla = exameDe(item.exame)?.sigla ?? item.exame.toUpperCase();
  const pagina = questao?.pagina ?? 1;
  const id = idDaQuestao(item, numero, variante);
  const doTexto = questao && (!variante || questao.lingua === variante) ? questao : null;
  const choicesProntas = doTexto && doTexto.choices.length >= 4 && doTexto.choices.some((opcao) => opcao.key === certa) ? doTexto.choices : null;
  const aviso = `${sigla} ${item.ano}${item.rotulo ? `, ${item.rotulo}` : ""}, questão ${numero}${variante ? ` (${variante === "ingles" ? "inglês" : "espanhol"})` : ""}, página ${pagina}.`;
  const stem = doTexto?.stem && choicesProntas
    ? `${doTexto.stem}${doTexto.figura ? "\n\n(Esta questão tem figura: veja na prova original.)" : ""}`
    : `${aviso} O texto desta questão não ficou pronto aqui${questao?.figura ? " (ela depende de figura)" : ""}: abra a prova original para ler o enunciado e as alternativas.`;
  return {
    id,
    stem: stem.slice(0, 4000),
    choices: choicesProntas ?? letras.map((letra) => ({ key: letra, label: `Alternativa ${letra} (na prova original, p. ${pagina})` })),
    answer: certa,
    why: "",
    materia: questao?.materia ?? "",
    tema: questao?.tema || "Prova anterior",
    estilo: sigla.slice(0, 20),
  };
}

export type CorrecaoLivraria = { entrega: EntregaLivraria; resultados: ResultadoNumero[]; erros: ErroCaderno[]; acertadas: string[]; erradas: string[] };

function espalhar(lista: ResultadoNumero[], quantos: number): ResultadoNumero[] {
  if (lista.length <= quantos) return lista;
  const grupos = new Map<string, ResultadoNumero[]>();
  for (const resultado of lista) {
    const chave = resultado.materia || "geral";
    grupos.set(chave, [...(grupos.get(chave) ?? []), resultado]);
  }
  const filas = [...grupos.values()];
  const escolhidos: ResultadoNumero[] = [];
  for (let i = 0; escolhidos.length < quantos; i += 1) {
    for (const fila of filas) if (fila[i] && escolhidos.length < quantos) escolhidos.push(fila[i]!);
  }
  return escolhidos.sort((a, b) => a.numero - b.numero);
}

export function corrigirLivraria(
  item: ItemAcervo,
  conteudo: ConteudoAcervo,
  brutas: RespostaCartao[],
  linguaPedida: Lingua | null,
  segundos: number | null,
  agora = Date.now(),
): CorrecaoLivraria {
  const lingua = temLinguas(conteudo.gabarito) ? linguaPedida ?? "ingles" : null;
  const letras = letrasDaProva(item, conteudo);
  const numeros = numerosDoCartao(conteudo.gabarito, conteudo.questoes);
  const validos = new Set(numeros);
  const marcadas = new Map<number, string>();
  for (const resposta of brutas) {
    const letra = String(resposta.letra ?? "").trim().toUpperCase();
    if (!validos.has(resposta.numero) || marcadas.has(resposta.numero) || !letras.includes(letra)) continue;
    marcadas.set(resposta.numero, letra);
  }
  const resultados: ResultadoNumero[] = [];
  const porMateria = new Map<string, AcertoMateria>();
  for (const numero of numeros) {
    const certa = chaveDe(conteudo.gabarito[String(numero)], lingua);
    if (!certa) continue;
    const questao = questaoDoNumero(conteudo.questoes, numero, lingua);
    const marcada = marcadas.get(numero) ?? "";
    const status: StatusNumero = certa === "X" ? "anulada" : !marcada ? "branco" : marcada === certa ? "certa" : "errada";
    const materia = questao?.materia ?? "";
    resultados.push({ numero, status, marcada, certa: certa === "X" ? "" : certa, materia, pagina: questao?.pagina ?? null });
    if (status === "anulada") continue;
    const chave = materia || "geral";
    const atual = porMateria.get(chave) ?? { materia: chave, acertos: 0, total: 0 };
    atual.total += 1;
    if (status === "certa") atual.acertos += 1;
    porMateria.set(chave, atual);
  }
  const contaveis = resultados.filter((resultado) => resultado.status !== "anulada");
  const em = new Date(agora).toISOString();
  const fezAProva = contaveis.filter((resultado) => resultado.marcada).length * 2 >= contaveis.length;
  const erradas = espalhar(contaveis.filter((resultado) => resultado.status === "errada"), ERROS_POR_ENTREGA);
  const brancos = fezAProva ? espalhar(contaveis.filter((resultado) => resultado.status === "branco"), ERROS_POR_ENTREGA - erradas.length) : [];
  const idDoCaderno = (numero: number) => `erro-${idDaQuestao(item, numero, varianteDe(conteudo, numero, lingua))}`;
  const erros: ErroCaderno[] = [...erradas, ...brancos].map((resultado) => {
    const questao = questaoDoNumero(conteudo.questoes, resultado.numero, lingua);
    const questaoDoCaderno = questaoDoErro(item, questao, resultado.numero, lingua, resultado.certa, letras, varianteDe(conteudo, resultado.numero, lingua));
    return {
      id: `erro-${questaoDoCaderno.id}`,
      questao: questaoDoCaderno,
      marcada: resultado.marcada,
      estado: "pendente",
      em,
      origem: { livraria: item.id, numero: resultado.numero, pagina: questao?.pagina ?? 1 },
    };
  });
  return {
    entrega: {
      itemId: item.id,
      titulo: tituloDoItem(item),
      exame: item.exame,
      lingua,
      respostas: [...marcadas.entries()].map(([numero, letra]) => ({ numero, letra })).sort((a, b) => a.numero - b.numero),
      acertos: contaveis.filter((resultado) => resultado.status === "certa").length,
      total: contaveis.length,
      anuladas: resultados.length - contaveis.length,
      porMateria: [...porMateria.values()].sort((a, b) => b.total - a.total),
      segundos: segundos !== null && Number.isFinite(segundos) ? Math.max(0, Math.min(8 * 3600, Math.round(segundos))) : null,
      entregueEm: em,
    },
    resultados,
    erros,
    acertadas: contaveis.filter((resultado) => resultado.status === "certa").map((resultado) => idDoCaderno(resultado.numero)),
    erradas: contaveis.filter((resultado) => resultado.status === "errada").map((resultado) => idDoCaderno(resultado.numero)),
  };
}
