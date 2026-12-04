// Expressões da fala da Yoka. O modelo escreve marcas neutras no speechText; o servidor de voz
// traduz para o provedor (Fish S2 ou ElevenLabs) e a legenda mostra o efeito na tela.
//
// No início de uma frase (vale para a frase inteira):
//   [sussurro]  fala baixinho, como quem conta um segredo
//   [animada]   empolgada
//   [calma]     devagar, tranquila
//   [curiosa]   intrigada, puxando a pergunta
//   [risinho]   um risinho curto antes da frase
// Dentro da frase, em um trecho curto:
//   [enfase]palavra ou expressão[/enfase]

export const TONS = ["sussurro", "animada", "calma", "curiosa", "risinho"] as const;
export type Tom = (typeof TONS)[number];
export type Provedor = "fish" | "eleven";

const TOM_PARA: Record<Provedor, Record<Tom, string>> = {
  fish: { sussurro: "[whisper]", animada: "[excited]", calma: "[calm]", curiosa: "[curious]", risinho: "[chuckle]" },
  eleven: { sussurro: "[whispers]", animada: "[excited]", calma: "[calm]", curiosa: "[curious]", risinho: "[chuckles]" },
};

const MARCA_TOM = new RegExp(`\\[(${TONS.join("|")})\\]\\s*`, "gi");
const ENFASE = /\[enfase\]([\s\S]*?)\[\/enfase\]/gi;
// Qualquer outra coisa entre colchetes que pareça marca (inclusive de provedor) sai antes de traduzir:
// assim o texto do aluno ou do modelo não injeta efeito que não está na lista.
const MARCA_SOLTA = /\[\/?[a-zà-ú][a-zà-ú\s-]{0,30}\]/gi;

// Mantém só as marcas conhecidas e bem formadas, no máximo 3 tons e 3 ênfases por fala.
export function limparExpressoes(texto: string): string {
  let tons = 0;
  let enfases = 0;
  const protegido = texto
    .replace(ENFASE, (_, trecho: string) => {
      const limpo = trecho.replace(MARCA_SOLTA, "").trim();
      if (!limpo) return "";
      enfases += 1;
      return enfases <= 3 && limpo.length <= 60 ? `\u0001${limpo}\u0002` : limpo;
    })
    .replace(MARCA_TOM, (_, tom: string) => {
      tons += 1;
      return tons <= 3 ? `\u0003${tom.toLowerCase()}\u0004` : "";
    })
    .replace(MARCA_SOLTA, "");
  return protegido
    .replace(/\u0001/g, "[enfase]")
    .replace(/\u0002/g, "[/enfase]")
    .replace(/\u0003(\w+)\u0004/g, "[$1] ")
    .replace(/\s+/g, " ")
    .trim();
}

// Texto puro, sem marca nenhuma: para legenda acessível, histórico e contagem de caracteres.
export function semExpressoes(texto: string): string {
  return texto.replace(ENFASE, "$1").replace(MARCA_TOM, "").replace(MARCA_SOLTA, "").replace(/\s+/g, " ").trim();
}

// Tradução para o provedor de voz. Ênfase: Fish entende a marca [emphasis]; ElevenLabs enfatiza em CAIXA ALTA.
export function paraProvedor(texto: string, provedor: Provedor): string {
  const limpo = limparExpressoes(texto);
  return limpo
    .replace(ENFASE, (_, trecho: string) => (provedor === "fish" ? `[emphasis] ${trecho}` : trecho.toLocaleUpperCase("pt-BR")))
    .replace(MARCA_TOM, (_, tom: string) => `${TOM_PARA[provedor][tom.toLowerCase() as Tom]} `)
    .replace(/\s+/g, " ")
    .trim();
}

export type ParteLegenda = { texto: string; tom: Tom | null; enfase: boolean };

// Partes para a legenda: cada palavra sabe o tom da frase e se está em ênfase.
export function partesDaLegenda(texto: string): ParteLegenda[] {
  const limpo = limparExpressoes(texto);
  const partes: ParteLegenda[] = [];
  let tom: Tom | null = null;
  let enfase = false;
  const pedacos = limpo.split(/(\[(?:\/?enfase|sussurro|animada|calma|curiosa|risinho)\])/i);
  for (const pedaco of pedacos) {
    const marca = /^\[(\/?)(\w+)\]$/.exec(pedaco);
    if (marca) {
      const nome = marca[2]!.toLowerCase();
      if (nome === "enfase") enfase = marca[1] !== "/";
      else tom = nome as Tom;
      continue;
    }
    const colado = !/^\s/.test(pedaco);
    pedaco.split(/\s+/).filter(Boolean).forEach((palavra, indice) => {
      const anterior = partes.at(-1);
      // Pontuação logo depois de uma marca fechada gruda na palavra anterior.
      if (indice === 0 && colado && anterior && /^[.,!?…:;)"”]+$/.test(palavra)) {
        anterior.texto += palavra;
        if (/[.!?…]/.test(palavra)) tom = null;
        return;
      }
      partes.push({ texto: palavra, tom, enfase });
      // O tom vale até o fim da frase.
      if (/[.!?…]["”)]?$/.test(palavra)) tom = null;
    });
  }
  return partes;
}

// Fala dividida em blocos para a voz começar cedo: o primeiro bloco é curto (uma frase),
// os seguintes juntam frases até ~220 caracteres. As marcas ficam no bloco da frase delas.
export function blocosDaFala(texto: string): string[] {
  const limpo = limparExpressoes(texto);
  const frases = limpo.match(/[^.!?…]+(?:[.!?…]+["”)]?|$)/g)?.map((frase) => frase.trim()).filter(Boolean) ?? [];
  const blocos: string[] = [];
  for (const frase of frases) {
    const ultimo = blocos.at(-1);
    if (ultimo !== undefined && blocos.length > 1 && ultimo.length + frase.length < 220) blocos[blocos.length - 1] = `${ultimo} ${frase}`;
    else if (ultimo !== undefined && blocos.length === 1 && semExpressoes(ultimo).length < 40) blocos[0] = `${ultimo} ${frase}`;
    else blocos.push(frase);
  }
  // Ênfase aberta num bloco e fechada noutro vira texto comum.
  return blocos.map((bloco) => (/\[enfase\](?![\s\S]*\[\/enfase\])/i.test(bloco) ? bloco.replace(/\[\/?enfase\]/gi, "") : bloco));
}
