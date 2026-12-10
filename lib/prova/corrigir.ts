import type { GabaritoItem, ItemProva, Resposta, ResultadoQuestao, StatusQuestao } from "@/lib/tutor/types";

export type ItemGabarito = GabaritoItem;

export function textoDaResposta(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function numeroComUnidade(texto: string): { numero: number; unidade: string } | null {
  const limpo = textoDaResposta(texto).replace(/−/g, "-").replace(/[.\s]+$/, "");
  const achado = /^([+-]?\d+(?:[.,]\d+)?)\s*([^\d\s.,×*·^][^\d]*)?$/.exec(limpo);
  if (!achado) return null;
  const numero = Number(achado[1]!.replace(",", "."));
  return Number.isFinite(numero) ? { numero, unidade: (achado[2] ?? "").replace(/\s+/g, "") } : null;
}

export function compararResultado(esperado: string, dado: string): Exclude<StatusQuestao, "branco"> {
  const certo = numeroComUnidade(esperado);
  const resposta = numeroComUnidade(dado);
  if (!certo || !resposta) return textoDaResposta(dado) === textoDaResposta(esperado) ? "certa" : "errada";
  const maior = Math.max(Math.abs(certo.numero), Math.abs(resposta.numero));
  if (Math.abs(certo.numero - resposta.numero) > 1e-6 * maior) return "errada";
  return certo.unidade === resposta.unidade ? "certa" : "parcial";
}

export function statusDaResposta(item: ItemGabarito, resposta: Resposta | undefined): StatusQuestao {
  if (item.kind === "multipla") {
    const letra = (resposta?.key ?? "").trim().toUpperCase();
    if (!letra) return "branco";
    return letra === item.answer.toUpperCase() ? "certa" : "errada";
  }
  const texto = (resposta?.text ?? "").trim();
  if (!texto) return "branco";
  return compararResultado(item.answer, texto);
}

export function corrigirSemModelo(gabarito: ItemGabarito[], respostas: Resposta[]): {
  resultados: ResultadoQuestao[];
  score: number;
} {
  const porId = new Map(respostas.map((item) => [item.id, item]));
  const resultados = gabarito.map((item) => {
    const status = statusDaResposta(item, porId.get(item.id));
    return {
      id: item.id,
      status,
      answer: item.answer,
      explanation: item.why.slice(0, 1200),
    };
  });
  const score = resultados.reduce(
    (soma, item) => soma + (item.status === "certa" ? 1 : item.status === "parcial" ? 0.5 : 0),
    0,
  );
  return { resultados, score };
}

export function itensPublicos(gabarito: ItemGabarito[]): ItemProva[] {
  return gabarito.map(({ id, kind, stem, choices }) => ({ id, kind, stem, choices }));
}
