// Palavras que não dizem o assunto: artigo, preposição, pronome, pergunta, pedido e verbo genérico.
const VAZIAS = new Set(
  `a o as os um uma uns umas e é de do da dos das em no na nos nas num numa por pelo pela pelos pelas
  para pra pro com sem sob sobre entre até ao aos à às se que quê qual quais quem como onde aonde quando
  quanto quanta quantos quantas porque porquê isso isto aquilo esse essa esses essas este esta estes estas
  aquele aquela ele ela eles elas eu tu você voce vocês nós me mim te lhe meu minha meus minhas seu sua
  seus suas mais menos muito muita muitos muitas pouco também então aqui ali lá já ainda só sim não nao
  mas ou nem ensine ensina ensinar explique explica explicar fale fala falar conte conta contar mostre
  mostra quero queria gostaria preciso aprender entender estudar saber sabe sei pode poderia vamos agora
  depois antes coisa coisas são era foi ser estar está estão ter tem têm faz fazem fazer fica ficar ficam
  usa usam usado usada usados usadas aparece aparecem acontece acontecem funciona funcionam serve servem
  significa existe existem chama chamado chamada`.split(/\s+/),
);

// Consulta de reserva para quando o modelo da pesquisa não responde. A frase inteira, com
// "onde" e "dia a dia", trazia da Wikipédia página de outro assunto.
export function consultaDaFala(fala: string): string {
  const palavras = fala
    .replace(/^Escolhi\s+\S+:\s*/i, "")
    .toLowerCase()
    .replace(/\bdia a dia\b/g, " ")
    .split(/[^\p{L}\p{N}-]+/u)
    .map((palavra) => palavra.replace(/^-+|-+$/g, ""))
    .filter((palavra) => palavra.length >= 2 && !VAZIAS.has(palavra));
  return [...new Set(palavras)].slice(0, 4).join(" ");
}
