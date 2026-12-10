export class TaxaBaixa extends Error {
  constructor() {
    super("Taxa do microfone abaixo de 16 kHz.");
    this.name = "TaxaBaixa";
  }
}

export const TAXA_MINIMA_MICROFONE = 16_000;

export function mensagemDoMicrofone(erro: unknown, resto = "A conversa por voz parou. Tente abrir de novo."): string {
  if (erro instanceof TaxaBaixa) return "Esse fone não serve para a conversa; use o microfone do aparelho.";
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) return "A voz precisa do site em https.";
  const nome = (erro as { name?: unknown } | null | undefined)?.name;
  if (nome === "NotAllowedError" || nome === "SecurityError") {
    return "O navegador não entregou o microfone. Libere o acesso nas permissões do site.";
  }
  if (nome === "NotFoundError") return "Não achei microfone conectado.";
  if (nome === "NotReadableError" || nome === "AbortError") return "Outro app está usando o microfone. Feche-o e tente de novo.";
  return resto;
}
