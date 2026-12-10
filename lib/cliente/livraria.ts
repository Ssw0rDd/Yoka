import type { EntregaLivraria } from "@/lib/diario/preparo";
import type { ResultadoNumero } from "@/lib/livraria/entrega";
import type { ExameOficial } from "@/lib/livraria/oficiais";
import type { Cartao, EditalPublico, ItemPublico } from "@/lib/livraria/publico";
import type { EditalExtraido, Gabarito, ItemAcervo, Lingua } from "@/lib/livraria/tipos";
import { ErroApi, json, pedir } from "./api";

const SEM_CACHE: RequestInit = { cache: "no-store" };
const caminho = (id: string) => `/api/livraria/${encodeURIComponent(id)}`;
const caminhoAdmin = (id: string) => `/api/admin/livraria/${encodeURIComponent(id)}`;

export type ItemLivraria = ItemPublico;
export type { EdicaoOficial, ExameOficial, ParteOficial } from "@/lib/livraria/oficiais";
export type DetalheLivraria = {
  item: ItemPublico;
  cartao?: Cartao;
  entregas?: EntregaLivraria[];
  ultima?: { entrega: EntregaLivraria; resultados: ResultadoNumero[] };
  edital?: EditalPublico;
};
export type EntregaCartao = { entrega: EntregaLivraria; resultados: ResultadoNumero[]; erros: number; item: ItemPublico };

export const apiLivraria = {
  lista: () => pedir<{ itens: ItemPublico[]; oficiais: ExameOficial[] }>("/api/livraria", SEM_CACHE),
  item: (id: string) => pedir<DetalheLivraria>(caminho(id), SEM_CACHE),
  enderecoDoPdf: (id: string) => `${caminho(id)}/pdf`,
  entregar: (id: string, respostas: { numero: number; letra: string }[], lingua: Lingua | null, segundos: number | null) =>
    pedir<EntregaCartao>(`${caminho(id)}/entrega`, json("POST", { respostas, lingua, segundos })),
};

export type ProgressoAcervo = { feitas: number; total: number; etapa: string } | null;
export type ItemDoPainel = ItemAcervo & { titulo: string; progresso: ProgressoAcervo };
export type QuestaoDoPainel = {
  numero: number;
  lingua: Lingua | null;
  pagina: number;
  materia: string;
  tema: string;
  figura: boolean;
  alternativas: number;
  inicio: string;
};
export type DetalheDoPainel = {
  item: ItemDoPainel;
  questoes: QuestaoDoPainel[];
  gabarito: Gabarito;
  conferencia: { semGabarito: number[]; semQuestao: number[]; semMateria: number[] };
  edital: EditalExtraido | null;
};
export type LimitesDoAcervo = { parte: number; teto: number; anoMin: number; anoMax: number };

type AcaoDoPainel =
  | { acao: "concluir"; alvo: "prova" | "gabarito" }
  | { acao: "gabarito"; texto?: string; gabarito?: Gabarito }
  | { acao: "questao"; numero: number; lingua: Lingua | null; materia: string; tema: string }
  | { acao: "edital"; temas: Record<string, string[]>; obras: string[] }
  | { acao: "dados"; ano: number; rotulo: string }
  | { acao: "publicar" | "despublicar" | "reprocessar" | "parar" };

async function enviarEmPartes(id: string, alvo: "prova" | "gabarito", arquivo: File, parte: number, aoAvancar?: (fracao: number) => void, sinal?: AbortSignal) {
  const total = Math.max(1, Math.ceil(arquivo.size / parte));
  for (let i = 0; i < total; i += 1) {
    if (sinal?.aborted) throw new ErroApi("CANCELADO", "", 499);
    const pedaco = arquivo.slice(i * parte, Math.min(arquivo.size, (i + 1) * parte));
    await pedir<{ recebidos: number }>(`${caminhoAdmin(id)}/arquivo?alvo=${alvo}&parte=${i}`, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: pedaco,
      signal: sinal,
    });
    aoAvancar?.((i + 1) / total);
  }
}

export const apiAcervo = {
  lista: () => pedir<{ itens: ItemDoPainel[]; limites: LimitesDoAcervo }>("/api/admin/livraria", SEM_CACHE),
  detalhe: (id: string) => pedir<DetalheDoPainel>(caminhoAdmin(id), SEM_CACHE),
  enderecoDoPdf: (id: string) => `${caminhoAdmin(id)}/pdf`,
  criar: (dados: { tipo: "prova" | "edital"; exame: string; ano: number; rotulo: string; bytes: number }) =>
    pedir<{ item: ItemDoPainel; parte: number }>("/api/admin/livraria", json("POST", dados)),
  acao: (id: string, acao: AcaoDoPainel) => pedir<{ item?: ItemDoPainel; lidos?: number; parado?: boolean }>(caminhoAdmin(id), json("POST", acao)),
  apagar: (id: string) => pedir<void>(caminhoAdmin(id), { method: "DELETE" }),

  async enviarNovo(
    dados: { tipo: "prova" | "edital"; exame: string; ano: number; rotulo: string },
    arquivo: File,
    aoAvancar?: (fracao: number) => void,
    sinal?: AbortSignal,
  ): Promise<ItemDoPainel> {
    const { item, parte } = await apiAcervo.criar({ ...dados, bytes: arquivo.size });
    await enviarEmPartes(item.id, "prova", arquivo, parte, aoAvancar, sinal);
    const pronto = await apiAcervo.acao(item.id, { acao: "concluir", alvo: "prova" });
    return pronto.item ?? item;
  },

  async enviarGabarito(id: string, arquivo: File, parte: number, aoAvancar?: (fracao: number) => void): Promise<{ item?: ItemDoPainel; lidos?: number }> {
    await enviarEmPartes(id, "gabarito", arquivo, parte, aoAvancar);
    return apiAcervo.acao(id, { acao: "concluir", alvo: "gabarito" });
  },
};
