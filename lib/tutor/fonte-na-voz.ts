// Na conversa por voz não há rodada de modelo para decidir a busca: a pessoa espera ouvindo.
// Esta regra barata decide. Busca só quando a fala pede um fato que precisa de fonte (quem,
// quando, onde, quanto custa, notícia, algo atual, um nome próprio, um ano). Nunca em cumprimento,
// seguimento ("explica de novo", "por quê?"), opinião, conta ou explicação de conceito.

function normal(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

const CONVERSA = /^(?:oi|ola|opa|e ai|bom dia|boa tarde|boa noite|obrigad[oa]|valeu|beleza|blz|ok|okay|certo|entendi|legal|show|tchau|ate mais|ate logo|sim|nao|isso|pode ser|tudo bem|tudo bom|perfeito|massa)\b/;
const SEGUIMENTO = /\b(?:de novo|outra vez|repete|repita|nao entendi|nao entendo|como assim|explica melhor|explique melhor|mais devagar|mais simples|continua|continue|e depois|e ai\b|por que|porque|pq|por qual motivo|me da um exemplo|outro exemplo)\b/;
const OPINIAO = /\b(?:voce acha|o que acha|o que voce acha|sua opiniao|na sua opiniao|vale a pena|qual (?:e )?o melhor jeito|como (?:eu )?estudo|como devo estudar)\b/;
const CONTA = /\d\s*[-+*/x×÷^=]\s*\d|\b(?:calcul\w*|resolv\w*|equac\w*|deriv\w*|integra\w*|fra(?:cao|coes)|raiz quadrada|porcentagem|quanto (?:e|da|fica|vale)\s+\d)/;
const FATO = /\b(?:quem|quando|onde|em que ano|que ano|em que seculo|qual (?:foi|e|era) (?:a|o) (?:data|ano|capital|populacao|nome|autor|autora|altura|distancia|preco|valor|tamanho)|quantos habitantes|quantas pessoas|quanto custa|quanto custou|quanto mede|quanto pesa|quanto tempo durou|noticias?|atual|atualmente|hoje em dia|recentemente|este ano|esse ano|ano passado|descobriu|inventou|fundou|nasceu|morreu|escreveu|pintou|venceu|ganhou|presidente|capital d[eao])\b/;
const ANO = /\b(?:1[0-9]{3}|20[0-9]{2})\b/;
// Palavra com maiúscula no meio da frase: provável nome próprio (pessoa, lugar, obra).
const NOME = /(?<![.!?…]\s)(?<=\s)\p{Lu}\p{Ll}{2,}/u;
const NAO_NOME = new Set(["Eu", "Você", "Voce", "Yoka", "Ok", "Tá", "Ta"]);

export function pedeFonte(fala: string): boolean {
  const texto = normal(fala);
  if (texto.length < 4) return false;
  const palavras = texto.split(" ").length;
  if (CONVERSA.test(texto) && palavras <= 6) return false;
  if (SEGUIMENTO.test(texto) || OPINIAO.test(texto) || CONTA.test(texto)) return false;
  if (FATO.test(texto) || ANO.test(texto)) return true;
  const nome = NOME.exec(fala.replace(/\s+/g, " ").trim());
  return Boolean(nome && !NAO_NOME.has(nome[0]));
}
