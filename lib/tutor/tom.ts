export const TONS = ["padrao", "resumido", "emoji", "sarcastico", "serio"] as const;

export type Tom = (typeof TONS)[number];

const TEXTOS: Record<Tom, string> = {
  padrao: "Português simples. Escolha a forma que a leitura pede: uma frase, uma lista ou dois parágrafos. Sem emoji.",
  resumido: "Seja bem curto. Pode ser um ponto só ou até três itens de lista. Sem emoji.",
  emoji: "Pode usar um ou dois emojis para marcar a ideia, no formato que a leitura pedir. Sem exagero.",
  sarcastico: "Tom seco e irônico, sem humilhar e sem xingamento. A forma segue a leitura. Sem emoji.",
  serio: "Tom formal e direto, sem piada. A forma segue a leitura. Sem emoji.",
};

export function tomValido(valor: string | undefined): Tom {
  return TONS.find((tom) => tom === valor) ?? "padrao";
}

export function textoDoTom(tom: Tom | undefined): string {
  return TEXTOS[tomValido(tom)];
}
