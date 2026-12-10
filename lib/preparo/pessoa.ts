import {
  DIA_RE, LIMITES, TIPOS_ITEM,
  type EntregaLivraria, type EntregaPessoal, type EntregaSimulado, type ErroCaderno, type EstadoErro, type ItemCalendario, type Preparo, type ProvaPessoal, type Redacao, type TipoItem,
} from "@/lib/diario/preparo";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { ehMateria } from "@/lib/vestibular/catalogo";
import { comDiaMarcado } from "./ofensiva";

const DIA_MS = 86_400_000;
export const ITENS_POR_DIA = 4;
export const JANELA_CALENDARIO = { antes: 60, depois: 400 } as const;

function cortarCaderno(lista: ErroCaderno[]): ErroCaderno[] {
  let sobra = lista.length - LIMITES.erros;
  if (sobra <= 0) return lista;
  const saem = new Set<ErroCaderno>();
  for (const estado of ["dominada", "revisada", "pendente"] as const) {
    for (const erro of lista) {
      if (sobra <= 0) break;
      if (erro.estado !== estado) continue;
      saem.add(erro);
      sobra -= 1;
    }
  }
  return lista.filter((erro) => !saem.has(erro));
}

export function comEntrega(preparo: Preparo, userId: string, entrega: EntregaSimulado, erros: ErroCaderno[]): Preparo {
  const entregas = [...(preparo.entregas[userId] ?? []), entrega].slice(-LIMITES.entregas);
  const atuais = preparo.erros[userId] ?? [];
  const ids = new Set(atuais.map((erro) => erro.id));
  const novos = erros.filter((erro) => !ids.has(erro.id));
  const listaErros = cortarCaderno([...atuais, ...novos]);
  const base = { ...preparo, entregas: { ...preparo.entregas, [userId]: entregas }, erros: { ...preparo.erros, [userId]: listaErros } };
  return comDiaMarcado(base, userId, diaEmSaoPaulo(Date.parse(entrega.entregueEm) || Date.now()));
}

export function comEstadoDeErro(preparo: Preparo, userId: string, id: string, estado: EstadoErro): { preparo: Preparo; achou: boolean } {
  const lista = preparo.erros[userId] ?? [];
  if (!lista.some((erro) => erro.id === id)) return { preparo, achou: false };
  const erros = lista.map((erro) => (erro.id === id ? { ...erro, estado } : erro));
  return { preparo: { ...preparo, erros: { ...preparo.erros, [userId]: erros } }, achou: true };
}

export type ItemNovo = { dia: string; materia?: string; titulo: string; tipo: TipoItem; minutos?: number | null };

function deslocar(dia: string, dias: number): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

export function diaNaJanela(dia: string, hoje: string): boolean {
  if (!DIA_RE.test(dia) || !Number.isFinite(Date.parse(`${dia}T00:00:00Z`))) return false;
  return dia >= deslocar(hoje, -JANELA_CALENDARIO.antes) && dia <= deslocar(hoje, JANELA_CALENDARIO.depois);
}

export function limparItem(bruto: ItemNovo, hoje: string): ItemNovo | string {
  if (!diaNaJanela(bruto.dia, hoje)) return "Escolha um dia entre dois meses atrás e um ano à frente.";
  if (!TIPOS_ITEM.includes(bruto.tipo)) return "Tipo de item desconhecido.";
  const titulo = (bruto.titulo ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!titulo) return "Dê um nome curto ao item.";
  const materia = bruto.materia && ehMateria(bruto.materia) ? bruto.materia : "";
  const minutos = Number(bruto.minutos);
  return { dia: bruto.dia, materia, titulo, tipo: bruto.tipo, minutos: Number.isInteger(minutos) && minutos >= 5 && minutos <= 600 ? minutos : null };
}

export function comItens(
  preparo: Preparo,
  userId: string,
  itens: ItemNovo[],
  origem: ItemCalendario["origem"],
  opcoes: { substituirDaYokaEntre?: { de: string; ate: string } } = {},
): { preparo: Preparo; criados: ItemCalendario[]; recusados: number } {
  let atuais = preparo.calendarios[userId] ?? [];
  const faixa = opcoes.substituirDaYokaEntre;
  if (faixa) atuais = atuais.filter((item) => !(item.origem === "yoka" && !item.feito && item.dia >= faixa.de && item.dia <= faixa.ate));
  const porDia = new Map<string, number>();
  for (const item of atuais) porDia.set(item.dia, (porDia.get(item.dia) ?? 0) + 1);
  const criados: ItemCalendario[] = [];
  let recusados = 0;
  for (const item of itens) {
    const ocupados = porDia.get(item.dia) ?? 0;
    if (ocupados >= ITENS_POR_DIA) {
      recusados += 1;
      continue;
    }
    porDia.set(item.dia, ocupados + 1);
    criados.push({
      id: crypto.randomUUID().slice(0, 12),
      dia: item.dia,
      materia: item.materia ?? "",
      titulo: item.titulo,
      tipo: item.tipo,
      minutos: item.minutos ?? null,
      feito: false,
      origem,
    });
  }
  const lista = [...atuais, ...criados].sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0)).slice(-LIMITES.calendario);
  return { preparo: { ...preparo, calendarios: { ...preparo.calendarios, [userId]: lista } }, criados, recusados };
}

export type MudancaItem = Partial<Pick<ItemCalendario, "dia" | "materia" | "titulo" | "tipo" | "minutos" | "feito">>;

export function comItemMudado(
  preparo: Preparo,
  userId: string,
  id: string,
  mudanca: MudancaItem,
  hoje: string,
): { preparo: Preparo; item: ItemCalendario | null; erro?: string } {
  const lista = preparo.calendarios[userId] ?? [];
  const atual = lista.find((item) => item.id === id);
  if (!atual) return { preparo, item: null, erro: "Item não encontrado." };
  const limpo = limparItem({
    dia: mudanca.dia ?? atual.dia,
    materia: mudanca.materia ?? atual.materia,
    titulo: mudanca.titulo ?? atual.titulo,
    tipo: mudanca.tipo ?? atual.tipo,
    minutos: mudanca.minutos === undefined ? atual.minutos : mudanca.minutos,
  }, hoje);
  if (typeof limpo === "string") return { preparo, item: null, erro: limpo };
  if (limpo.dia !== atual.dia && lista.filter((item) => item.dia === limpo.dia).length >= ITENS_POR_DIA) {
    return { preparo, item: null, erro: `Esse dia já tem ${ITENS_POR_DIA} itens.` };
  }
  const item: ItemCalendario = { ...atual, ...limpo, materia: limpo.materia ?? "", minutos: limpo.minutos ?? null, feito: mudanca.feito ?? atual.feito };
  const calendario = lista.map((existente) => (existente.id === id ? item : existente)).sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
  let novo: Preparo = { ...preparo, calendarios: { ...preparo.calendarios, [userId]: calendario } };
  if (item.feito && !atual.feito) novo = comDiaMarcado(novo, userId, hoje);
  return { preparo: novo, item };
}

export function semItem(preparo: Preparo, userId: string, id: string): { preparo: Preparo; achou: boolean } {
  const lista = preparo.calendarios[userId] ?? [];
  if (!lista.some((item) => item.id === id)) return { preparo, achou: false };
  return { preparo: { ...preparo, calendarios: { ...preparo.calendarios, [userId]: lista.filter((item) => item.id !== id) } }, achou: true };
}

export function comRedacao(preparo: Preparo, userId: string, redacao: Redacao, hoje: string): Preparo {
  const redacoes = [...(preparo.redacoes[userId] ?? []), redacao].slice(-LIMITES.redacoes);
  return comDiaMarcado({ ...preparo, redacoes: { ...preparo.redacoes, [userId]: redacoes } }, userId, hoje);
}

export function comProvaPessoal(preparo: Preparo, userId: string, id: string, mudar: (prova: ProvaPessoal) => ProvaPessoal | null): { preparo: Preparo; achou: boolean } {
  const lista = preparo.provasPessoais[userId] ?? [];
  const atual = lista.find((prova) => prova.id === id);
  if (!atual) return { preparo, achou: false };
  const nova = mudar(atual);
  const provas = nova ? lista.map((prova) => (prova.id === id ? nova : prova)) : lista.filter((prova) => prova.id !== id);
  return { preparo: { ...preparo, provasPessoais: { ...preparo.provasPessoais, [userId]: provas } }, achou: true };
}

export function provasCriadasNoDia(preparo: Preparo, userId: string, dia: string): number {
  const contador = (preparo.provasCriadas ?? {})[userId];
  const naLista = (preparo.provasPessoais[userId] ?? []).filter((prova) => diaEmSaoPaulo(Date.parse(prova.criadaEm)) === dia).length;
  return Math.max(contador?.dia === dia ? contador.n : 0, naLista);
}

export function comProvaNova(preparo: Preparo, userId: string, prova: ProvaPessoal): { preparo: Preparo; saem: string[] } {
  const lista = [...(preparo.provasPessoais[userId] ?? []), prova];
  const saem = lista.slice(0, Math.max(0, lista.length - LIMITES.provasPessoais)).map((item) => item.id);
  const fica = lista.slice(-LIMITES.provasPessoais);
  const dia = diaEmSaoPaulo(Date.parse(prova.criadaEm) || Date.now());
  const criadas = provasCriadasNoDia(preparo, userId, dia) + 1;
  return {
    preparo: {
      ...preparo,
      provasPessoais: { ...preparo.provasPessoais, [userId]: fica },
      provasCriadas: { ...preparo.provasCriadas, [userId]: { dia, n: criadas } },
    },
    saem,
  };
}

export function comEntregaLivraria(
  preparo: Preparo, userId: string, entrega: EntregaLivraria, erros: ErroCaderno[], acertadas: string[] = [], erradas: string[] = [],
): Preparo {
  const entregas = [...((preparo.entregasLivraria ?? {})[userId] ?? []), entrega].slice(-LIMITES.entregasLivraria);
  const novos = new Set(erros.map((erro) => erro.id));
  const certas = new Set(acertadas);
  const deNovo = new Set(erradas);
  const antigos = (preparo.erros[userId] ?? [])
    .filter((erro) => !novos.has(erro.id))
    .map((erro) => {
      if (certas.has(erro.id) && erro.estado !== "dominada") return { ...erro, estado: "dominada" as const };
      if (deNovo.has(erro.id) && erro.estado !== "pendente") return { ...erro, estado: "pendente" as const };
      return erro;
    });
  const listaErros = cortarCaderno([...antigos, ...erros]);
  const base = {
    ...preparo,
    entregasLivraria: { ...(preparo.entregasLivraria ?? {}), [userId]: entregas },
    erros: { ...preparo.erros, [userId]: listaErros },
  };
  return comDiaMarcado(base, userId, diaEmSaoPaulo(Date.parse(entrega.entregueEm) || Date.now()));
}

export function comEntregaPessoal(preparo: Preparo, userId: string, id: string, entrega: EntregaPessoal, erros: ErroCaderno[]): Preparo {
  const { preparo: comProva } = comProvaPessoal(preparo, userId, id, (prova) => ({ ...prova, entrega, atualizadaEm: entrega.entregueEm }));
  const atuais = comProva.erros[userId] ?? [];
  const ids = new Set(atuais.map((erro) => erro.id));
  const listaErros = cortarCaderno([...atuais, ...erros.filter((erro) => !ids.has(erro.id))]);
  const base = { ...comProva, erros: { ...comProva.erros, [userId]: listaErros } };
  return comDiaMarcado(base, userId, diaEmSaoPaulo(Date.parse(entrega.entregueEm) || Date.now()));
}
