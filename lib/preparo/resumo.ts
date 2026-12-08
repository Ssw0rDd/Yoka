import type { DiarioArquivo } from "@/lib/diario/arquivo";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { desempenhoDe } from "@/lib/simulado/entrega";
import { simuladoDoDia } from "@/lib/simulado/do-dia";
import { exameDe } from "@/lib/vestibular/catalogo";
import { categoriasDaPessoa, chaveDaCategoria, materiasDaCategoria, nomeDaCategoria } from "@/lib/vestibular/categorias";
import { dataDoPreparo, diasAte } from "@/lib/vestibular/dias";
import { ofensivaDe } from "./ofensiva";

const DIA_MS = 86_400_000;

export type ProvaEscolhida = {
  chave: string;
  exame: string;
  nome: string;
  sigla: string;
  data: string | null;
  situacao: "confirmada" | "prevista" | null;
  dias: number | null;
  materias: string[];
  chats: { id: string; materia: string; title: string }[];
};

export function provasDaPessoa(diario: DiarioArquivo, userId: string, agora = Date.now()): ProvaEscolhida[] {
  const ajustes = diario.preparoAtual().datas;
  const chats = diario.listar(userId);
  const categorias = categoriasDaPessoa(diario.lerPerfil(userId).vestibulares, chats);
  const provas = categorias.flatMap((categoria): ProvaEscolhida[] => {
    const exame = exameDe(categoria.exame);
    if (!exame) return [];
    const chave = chaveDaCategoria(categoria);
    const data = dataDoPreparo(categoria, ajustes);
    const materias = materiasDaCategoria(categoria);
    const daProva = chats.filter((chat) => chat.vestibular && chaveDaCategoria(chat.vestibular) === chave);
    for (const chat of daProva) if (!materias.includes(chat.vestibular!.materia)) materias.push(chat.vestibular!.materia);
    return [{
      chave,
      exame: exame.id,
      nome: exame.id === "outro" ? nomeDaCategoria(categoria) : exame.nome,
      sigla: nomeDaCategoria(categoria),
      data: data?.data ?? null,
      situacao: data?.situacao ?? null,
      dias: data ? diasAte(data.data, agora) : null,
      materias,
      chats: daProva.map((chat) => ({ id: chat.id, materia: chat.vestibular!.materia, title: chat.title })),
    }];
  });
  const peso = (prova: ProvaEscolhida) => (prova.dias === null || prova.dias < 0 ? Number.MAX_SAFE_INTEGER : prova.dias);
  return provas.sort((a, b) => peso(a) - peso(b));
}

export function resumoDoPreparo(diario: DiarioArquivo, userId: string, agora = Date.now()) {
  const hoje = diaEmSaoPaulo(agora);
  const preparo = diario.preparoAtual();
  const entregas = preparo.entregas[userId] ?? [];
  const desde30 = new Date(Date.parse(`${hoje}T00:00:00Z`) - 29 * DIA_MS).toISOString().slice(0, 10);
  const calendario = preparo.calendarios[userId] ?? [];
  const deHoje = calendario.filter((item) => item.dia === hoje);
  const ate7 = new Date(Date.parse(`${hoje}T00:00:00Z`) + 7 * DIA_MS).toISOString().slice(0, 10);
  const simulado = simuladoDoDia(preparo, hoje);
  const entreguesHoje = entregas.filter((entrega) => entrega.dia === hoje).map((entrega) => entrega.provaId);
  const usadas = Math.max(0, diario.tetoDoDia(userId, agora) - diario.restantes(userId, agora));
  const estudaveis = deHoje.filter((item) => item.tipo !== "descanso");
  const meta = estudaveis.length
    ? { tipo: "calendario" as const, feitos: estudaveis.filter((item) => item.feito).length, total: estudaveis.length }
    : { tipo: "livre" as const, feitos: entreguesHoje.length > 0 || usadas >= 3 ? 1 : 0, total: 1, perguntas: Math.min(usadas, 3) };
  const erros = preparo.erros[userId] ?? [];
  const redacoes = preparo.redacoes[userId] ?? [];
  const ultima = redacoes.at(-1);
  return {
    hoje,
    provas: provasDaPessoa(diario, userId, agora),
    ofensiva: ofensivaDe(preparo.dias[userId] ?? [], hoje),
    meta,
    desempenho: { mes: desempenhoDe(entregas, desde30), geral: desempenhoDe(entregas) },
    erros: { pendentes: erros.filter((erro) => erro.estado !== "dominada").length, total: erros.length },
    agenda: {
      hoje: deHoje,
      proximos: calendario.filter((item) => item.dia > hoje && item.dia <= ate7 && !item.feito).slice(0, 6),
    },
    simulado: {
      provas: (simulado?.provas ?? []).map((prova) => ({ id: prova.id, tamanho: prova.tamanho, status: prova.status, entregue: entreguesHoje.includes(prova.id) })),
      temaRedacao: simulado?.redacao?.titulo ?? null,
    },
    redacao: ultima ? { total: ultima.total, tema: ultima.tema, em: ultima.em, quantas: redacoes.length } : null,
    consenteResumoGeral: diario.lerPerfil(userId).consenteResumoGeral,
  };
}

export type ResumoPreparo = ReturnType<typeof resumoDoPreparo>;
