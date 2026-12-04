export const PALAVRA_EXCLUSAO = "EXCLUIR";

export function exclusaoConfirmada(texto: string) {
  return texto === PALAVRA_EXCLUSAO;
}
