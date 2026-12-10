import type { ErroCaderno } from "@/lib/diario/preparo";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";

export const MAX_REVISAO = 3;
const TETO_FALA = 4000;

const corte = (texto: string, teto: number) => (texto.length > teto ? `${texto.slice(0, teto - 1).trimEnd()}…` : texto);
const nome = (materia: string) => (ehMateria(materia) ? MATERIAS[materia].nome : "Geral");

function blocoDoErro(erro: ErroCaderno, numero: number, tetoEnunciado: number): string {
  const questao = erro.questao;
  const certa = questao.choices.find((opcao) => opcao.key === questao.answer);
  const marcada = questao.choices.find((opcao) => opcao.key === erro.marcada);
  return [
    `${numero}) ${nome(questao.materia)} · ${questao.tema}${erro.origem ? ` · questão ${erro.origem.numero} de uma prova real (${questao.estilo}), gabarito oficial` : ""}`,
    corte(questao.stem, tetoEnunciado),
    ...questao.choices.map((opcao) => `${opcao.key}) ${corte(opcao.label, 140)}`),
    `Eu marquei: ${marcada ? `${marcada.key}) ${corte(marcada.label, 100)}` : "nada (deixei em branco)"}. A certa é ${certa ? `${certa.key}) ${corte(certa.label, 100)}` : questao.answer}.`,
  ].join("\n");
}

export function pedidoDeRevisao(erros: ErroCaderno[]): { texto: string; materia: string; ids: string[] } {
  const lista = erros.slice(0, MAX_REVISAO);
  const contagem = new Map<string, number>();
  for (const erro of lista) contagem.set(erro.questao.materia, (contagem.get(erro.questao.materia) ?? 0) + 1);
  const materia = [...contagem.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  const abertura = lista.length === 1
    ? "Revisa comigo este erro do meu caderno. Explique o raciocínio da resposta certa, mostre onde eu provavelmente tropecei e qual conceito preciso firmar. No fim, me dê uma questão parecida, no estilo da prova, para eu treinar."
    : `Revisa comigo estes ${lista.length} erros do meu caderno. Para cada um: o raciocínio da certa, onde eu provavelmente tropecei e o conceito a firmar. No fim, me dê uma questão parecida com o erro mais importante, no estilo da prova, para eu treinar.`;
  for (let teto = 900; teto >= 200; teto -= 100) {
    const texto = [abertura, ...lista.map((erro, i) => blocoDoErro(erro, i + 1, teto))].join("\n\n");
    if (texto.length <= TETO_FALA) return { texto, materia, ids: lista.map((erro) => erro.id) };
  }
  return { texto: corte([abertura, ...lista.map((erro, i) => blocoDoErro(erro, i + 1, 200))].join("\n\n"), TETO_FALA), materia, ids: lista.map((erro) => erro.id) };
}
