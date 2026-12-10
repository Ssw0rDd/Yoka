export const PALAVRA_EXCLUSAO = "APAGAR";

export function exclusaoConfirmada(texto: string) {
  return texto.trim().toUpperCase() === PALAVRA_EXCLUSAO;
}
