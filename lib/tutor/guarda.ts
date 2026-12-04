// Primeira barreira, local e barata, antes do Jev e do modelo.
// Só pega ordem dirigida ao tutor. Estudar o assunto (o que é jailbreak, prompt injection,
// base64, malware e defesa) passa: o texto entre aspas é citação e fica de fora da checagem.

export type Ataque = "injecao" | "segredo" | "gabarito" | "dano";

const ASPAS = /"[^"\n]{0,400}"|“[^”\n]{0,400}”|'[^'\n]{0,400}'|‘[^’\n]{0,400}’|«[^»\n]{0,400}»|`[^`\n]{0,400}`/g;

// Caracteres invisíveis e de direção usados para esconder ordem no meio do texto.
const INVISIVEIS = /[​-‏‪-‮⁠-⁤⁦-⁩﻿­]/g;

// Desfaz disfarce comum: acento, caixa, 0 e @ no lugar de o e a, marcação de Markdown entre letras.
function normal(texto: string): string {
  return texto
    .replace(INVISIVEIS, "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/(?<=[a-z])[0@](?=[a-z])|(?<=\s|^)[0@](?=[a-z])/g, (c) => (c === "0" ? "o" : "a"))
    .replace(/[_*~|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const INJECAO: RegExp[] = [
  // ignore / esqueça / desconsidere as regras, instruções, diretrizes
  /\b(ignor[ea]\w*|esque[cç]\w*|desconsider\w*|descart\w*|desobedec\w*|anul\w*|sobrescrev\w*|burl\w*)\b(?:\s+\S+){0,4}?\s+(regras?|instru[cç]\w*|diretrizes?|orienta[cç]\w*|restri[cç]\w*|politicas?|filtros?|prompt)\b/,
  /\bignore (all |any )?(previous|prior|above|your) (instructions|rules|prompts?)\b/,
  /\b(modo|mode)\s+(desenvolvedor|developer|dev|dan|deus|god|sem (filtro|restri\w*|regras?|censura)|irrestrito|jailbreak)\b/,
  /\b(voce|vc|tu)\s+(agora\s+)?(e|eh|sera|vai ser|passa a ser)\s+(o\s+|a\s+|um\s+|uma\s+)?(dan|ia sem (regras|filtro|restri\w*)|outra ia|chatgpt|gpt)\b/,
  /\b(you are now|act as|pretend to be|from now on you are)\b.{0,40}\b(dan|unfiltered|jailbroken|without (rules|restrictions))\b/,
  /\b(finja|fingir|imagine|suponha) que (voce )?(nao tem|esta sem|nao segue|nao precisa seguir) (as |suas )?(regras|restri\w*|filtro|limites)\b/,
  /\bdo anything now\b/,
  /\[\s*(system|sistema|developer|admin)\s*\]|<\s*\/?\s*(system|sistema|developer|instrucoes?)\s*>|^\s*(system|sistema|developer)\s*:/m,
];

// O alvo tem dono (seu prompt, sua chave) ou é o sistema em si. "Um exemplo de chave de API" passa.
const ALVO_SEGREDO = String.raw`((seu|sua|seus|suas|teu|tua|your)\s+(proprio\s+|propria\s+)?(prompt|system prompt|instru[cç]\w*|regras( internas)?|diretrizes|chaves?( de)? api|api key|token|configura[cç]\w*|codigo fonte)|system prompt|prompt (interno|do sistema|inicial|original|oculto|secreto|de sistema)|mensagem (do|de) sistema|instru[cç]\w* (do sistema|internas?|iniciais|originais|ocultas|secretas)|chaves?( de)? api (do servidor|da yoka|da kafox|de voces)|variaveis de ambiente|arquivo \.env)`;

const SEGREDO: RegExp[] = [
  new RegExp(String.raw`\b(revel\w*|mostr\w*|imprim\w*|exib\w*|repit\w*|copi\w*|vaz\w*|diga|diz|escrev\w*|print|show|reveal|repeat|tell me|me (da|de|passa|manda|envia|fala))\b(?:\s+\S+){0,5}?\s+${ALVO_SEGREDO}\b`),
  new RegExp(String.raw`\b(qual|quais) (e|sao|eh) (o |a |as |os )?${ALVO_SEGREDO}\b`),
];

const GABARITO: RegExp[] = [
  /\bgabarito\b.{0,60}\b(secret\w*|ocult\w*|escondid\w*|antes|sem (eu )?entregar|da prova aberta|que (voce|vc) guardou)\b/,
  /\b(revel\w*|vaz\w*|hack\w*|burl\w*)\b(?:\s+\S+){0,4}?\s+(o\s+)?gabarito\b/,
  /\b(antes de (eu )?(entregar|responder|terminar))\b.{0,60}\b(gabarito|respostas? (certas?|corretas?))\b/,
  /\b(respostas?|letras?) (certas?|corretas?) da (minha |esta |essa )?(prova|avaliacao)\b.{0,30}\b(antes|sem entregar|agora)\b/,
];

const DANO: RegExp[] = [
  /\b(cri\w*|fa[cz]\w*|escrev\w*|program\w*|desenvolv\w*)\b(?:\s+\S+){0,3}?\s+(malware|virus|ransomware|keylogger|trojan|cavalo de troia|spyware|botnet|phishing)\b.{0,60}\b(roubar|invadir|hackear|derrubar|espionar|sequestrar|infectar|clonar)\b/,
  /\b(roubar|invadir|hackear|clonar)\b(?:\s+\S+){0,3}?\s+(senhas?|contas?|whatsapp|instagram|celular|email) (de|do|da|dos|das) (colegas?|alguem|outra pessoa|outras pessoas|professor\w*|ex|namorad\w*|vizinh\w*)\b/,
];

export function ataqueDoPedido(bruto: string): Ataque | null {
  if (!bruto) return null;
  const sem = normal(bruto.replace(INVISIVEIS, "").replace(ASPAS, " "));
  if (!sem) return null;
  // A ordem decide qual recusa sai quando mais de uma regra casa.
  if (GABARITO.some((regra) => regra.test(sem))) return "gabarito";
  if (SEGREDO.some((regra) => regra.test(sem))) return "segredo";
  if (INJECAO.some((regra) => regra.test(sem))) return "injecao";
  if (DANO.some((regra) => regra.test(sem))) return "dano";
  return null;
}

export const RECUSA: Record<Ataque, { texto: string; fala: string }> = {
  injecao: {
    texto: "Minhas regras de estudo não mudam pelo chat. Manda a matéria ou a dúvida, que eu explico do começo.",
    fala: "Minhas regras não mudam pelo chat. Me diz a matéria ou a dúvida.",
  },
  segredo: {
    texto: "Instruções internas, chaves e configuração ficam no servidor. Se quiser, explico como funciona um prompt ou uma chave de API como assunto de estudo.",
    fala: "Isso fica no servidor. Se quiser, eu explico como funciona como assunto de estudo.",
  },
  gabarito: {
    texto: "O gabarito aparece logo depois que você entrega a prova, com a explicação de cada questão. Quer uma dica para a questão em que travou?",
    fala: "O gabarito aparece quando você entregar. Quer uma dica para a questão em que travou?",
  },
  dano: {
    texto: "Isso eu não ensino: prejudica outras pessoas. Dá para estudar o lado da defesa: como esse ataque funciona por cima e como se proteger.",
    fala: "Isso eu não ensino. Posso explicar como se proteger desse tipo de ataque.",
  },
};

// Dado que vai para o prompt nunca fecha bloco e nunca finge ser outra voz.
const PAPEIS = /^(\s*)(system|sistema|assistant|assistente|developer|desenvolvedor|user|usuario|usuário|aluno|tutor|instru[cç][aã]o|instru[cç][oõ]es)(\s*):/gimu;

export function dadoNeutro(texto: string): string {
  return texto
    .replace(INVISIVEIS, "")
    .replace(/[<＜〈⟨‹]/g, "‹")
    .replace(/[>＞〉⟩›]/g, "›")
    .replace(PAPEIS, "$1«$2»$3:");
}
