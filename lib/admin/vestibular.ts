import type { Preparo } from "@/lib/diario/preparo";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";
import { chaveDaCategoria, nomeDaCategoria, type CategoriaVestibular } from "@/lib/vestibular/categorias";

const DIA_MS = 86_400_000;

export function tituloParaEquipe(prova: { exame: string; titulo: string; tamanho: number }): string {
  return prova.exame === "outro" ? `Concurso · ${prova.tamanho} questões` : prova.titulo;
}

export type PessoaVestibular = {
  userId: string;
  categorias: CategoriaVestibular[];
  chats: { exame: string; nomeLivre?: string }[];
  consente: boolean;
  viu: boolean;
};

export type ProvaEmAndamento = {
  id: string;
  userId: string;
  titulo: string;
  prontas: number;
  tamanho: number;
  estado: "montando" | "parada";
  atualizadaEm: string;
};

function pct(acertos: number, total: number): number | null {
  return total > 0 ? Math.round((acertos / total) * 100) : null;
}

export function estatisticasVestibular(
  pessoas: readonly PessoaVestibular[],
  preparo: Readonly<Preparo>,
  hoje: string,
  montandoAgora: (provaId: string) => boolean,
) {
  const desde = new Date(Date.parse(`${hoje}T00:00:00Z`) - 29 * DIA_MS).toISOString().slice(0, 10);

  const porProva = new Map<string, { nome: string; pessoas: number; chats: number }>();
  const linha = (categoria: { exame: string; nomeLivre?: string }) => {
    const chave = categoria.exame === "outro" ? "outro" : chaveDaCategoria(categoria);
    const atual = porProva.get(chave) ?? { nome: categoria.exame === "outro" ? "Outros concursos" : nomeDaCategoria(categoria), pessoas: 0, chats: 0 };
    porProva.set(chave, atual);
    return atual;
  };
  let comProva = 0;
  let chatsTotal = 0;
  for (const pessoa of pessoas) {
    if (pessoa.categorias.length) comProva += 1;
    const vistas = new Set<string>();
    for (const categoria of pessoa.categorias) {
      const chave = categoria.exame === "outro" ? "outro" : chaveDaCategoria(categoria);
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      linha(categoria).pessoas += 1;
    }
    for (const chat of pessoa.chats) linha(chat).chats += 1;
    chatsTotal += pessoa.chats.length;
  }

  const entregas = Object.values(preparo.entregas).flat();
  const doMes = entregas.filter((entrega) => entrega.dia >= desde);
  const somaMes = doMes.reduce((soma, entrega) => ({ acertos: soma.acertos + entrega.acertos, total: soma.total + entrega.total }), { acertos: 0, total: 0 });

  const pessoais = Object.entries(preparo.provasPessoais).flatMap(([userId, lista]) => lista.map((prova) => ({ userId, prova })));
  const entregues = pessoais.filter(({ prova }) => prova.entrega);
  const somaPessoais = entregues.reduce((soma, { prova }) => ({ acertos: soma.acertos + prova.entrega!.acertos, total: soma.total + prova.entrega!.total }), { acertos: 0, total: 0 });
  const emAndamento: ProvaEmAndamento[] = pessoais
    .filter(({ prova }) => prova.status === "gerando" && !prova.entrega)
    .map(({ userId, prova }) => ({
      id: prova.id,
      userId,
      titulo: tituloParaEquipe(prova),
      prontas: prova.prontas,
      tamanho: prova.tamanho,
      estado: montandoAgora(prova.id) ? "montando" as const : "parada" as const,
      atualizadaEm: prova.atualizadaEm,
    }))
    .sort((a, b) => (a.estado === b.estado ? b.atualizadaEm.localeCompare(a.atualizadaEm) : a.estado === "montando" ? -1 : 1));

  const redacoes = Object.values(preparo.redacoes).flat();
  const redacoesMes = redacoes.filter((redacao) => redacao.em.slice(0, 10) >= desde);

  const erros = Object.values(preparo.erros).flat();
  const errosPorMateria = new Map<string, number>();
  for (const erro of erros) {
    if (erro.estado === "dominada") continue;
    errosPorMateria.set(erro.questao.materia, (errosPorMateria.get(erro.questao.materia) ?? 0) + 1);
  }

  return {
    hoje,
    area: {
      visitaram: pessoas.filter((pessoa) => pessoa.viu).length,
      comProva,
      consentem: pessoas.filter((pessoa) => pessoa.consente).length,
      chats: chatsTotal,
    },
    porProva: [...porProva.entries()]
      .map(([chave, valor]) => ({ chave, ...valor }))
      .sort((a, b) => b.pessoas - a.pessoas || b.chats - a.chats || a.nome.localeCompare(b.nome)),
    simulado: {
      hoje: entregas.filter((entrega) => entrega.dia === hoje).length,
      mes: doMes.length,
      pessoasMes: Object.entries(preparo.entregas).filter(([, lista]) => lista.some((entrega) => entrega.dia >= desde)).length,
      mediaMes: pct(somaMes.acertos, somaMes.total),
    },
    provasPessoais: {
      total: pessoais.length,
      montando: emAndamento.filter((prova) => prova.estado === "montando").length,
      paradas: emAndamento.filter((prova) => prova.estado === "parada").length,
      prontas: pessoais.filter(({ prova }) => prova.status === "pronta" && !prova.entrega).length,
      falharam: pessoais.filter(({ prova }) => prova.status === "falhou" && !prova.entrega).length,
      entregues: entregues.length,
      questoes: pessoais.reduce((soma, { prova }) => soma + prova.prontas, 0),
      media: pct(somaPessoais.acertos, somaPessoais.total),
      emAndamento: emAndamento.slice(0, 30),
    },
    redacoes: {
      total: redacoes.length,
      mes: redacoesMes.length,
      mediaMes: redacoesMes.length ? Math.round(redacoesMes.reduce((soma, redacao) => soma + redacao.total, 0) / redacoesMes.length) : null,
    },
    erros: {
      pendentes: erros.filter((erro) => erro.estado === "pendente").length,
      revisadas: erros.filter((erro) => erro.estado === "revisada").length,
      dominadas: erros.filter((erro) => erro.estado === "dominada").length,
      porMateria: [...errosPorMateria.entries()]
        .map(([materia, quantos]) => ({ materia, nome: ehMateria(materia) ? MATERIAS[materia].nome : materia, quantos }))
        .sort((a, b) => b.quantos - a.quantos)
        .slice(0, 10),
    },
  };
}

export type EstatisticasVestibular = ReturnType<typeof estatisticasVestibular>;
