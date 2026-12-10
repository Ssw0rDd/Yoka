import type { EntregaLivraria } from "@/lib/diario/preparo";
import { MATERIAS, exameDe, type IdMateria } from "@/lib/vestibular/catalogo";
import { letrasDaProva, tituloDoItem } from "./entrega";
import { creditoDe } from "./oficiais";
import { numerosDoCartao, questaoDoNumero, temLinguas } from "./questoes";
import type { ConteudoAcervo, ItemAcervo } from "./tipos";

export type ItemPublico = {
  id: string;
  tipo: ItemAcervo["tipo"];
  exame: string;
  sigla: string;
  ano: number;
  rotulo: string;
  titulo: string;
  paginas: number;
  questoes: number;
  publicadoEm: string | null;
  credito: { nome: string; url: string; licenca: string | null } | null;
  feita: { acertos: number; total: number; entregueEm: string; vezes: number } | null;
};

export type NumeroDoCartao = { numero: number; pagina: number | null; materia: string; paginaEspanhol?: number | null };
export type Cartao = { numeros: NumeroDoCartao[]; letras: string[]; linguas: boolean };
export type EditalPublico = { temas: { materia: IdMateria; nome: string; temas: string[] }[]; obras: string[] };

export function itemPublico(item: ItemAcervo, entregas: readonly EntregaLivraria[] = []): ItemPublico {
  const minhas = entregas.filter((entrega) => entrega.itemId === item.id);
  const ultima = minhas[minhas.length - 1];
  return {
    id: item.id,
    tipo: item.tipo,
    exame: item.exame,
    sigla: exameDe(item.exame)?.sigla ?? item.exame.toUpperCase(),
    ano: item.ano,
    rotulo: item.rotulo,
    titulo: tituloDoItem(item),
    paginas: item.paginas,
    questoes: item.questoes,
    publicadoEm: item.publicadoEm,
    credito: creditoDe(item.fonte),
    feita: ultima ? { acertos: ultima.acertos, total: ultima.total, entregueEm: ultima.entregueEm, vezes: minhas.length } : null,
  };
}

export function cartaoDe(item: ItemAcervo, conteudo: ConteudoAcervo): Cartao {
  const linguas = temLinguas(conteudo.gabarito);
  return {
    numeros: numerosDoCartao(conteudo.gabarito, conteudo.questoes).map((numero) => {
      const questao = questaoDoNumero(conteudo.questoes, numero, "ingles");
      const espanhol = linguas ? conteudo.questoes.find((q) => q.numero === numero && q.lingua === "espanhol") : undefined;
      return {
        numero,
        pagina: questao?.pagina ?? null,
        materia: questao?.materia ?? "",
        ...(espanhol ? { paginaEspanhol: espanhol.pagina } : {}),
      };
    }),
    letras: letrasDaProva(item, conteudo),
    linguas,
  };
}

export function editalPublico(conteudo: ConteudoAcervo): EditalPublico {
  const temas = (Object.keys(MATERIAS) as IdMateria[]).flatMap((materia) => {
    const lista = conteudo.edital?.temas[materia] ?? [];
    return lista.length ? [{ materia, nome: MATERIAS[materia].nome, temas: lista }] : [];
  });
  return { temas, obras: conteudo.edital?.obras ?? [] };
}
