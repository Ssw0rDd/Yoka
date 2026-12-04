// Lança "ENTRAR" quando não há sessão; quem chama decide como tratar.
export function exigirUsuario<T extends { id: string }>(usuario: T | null | undefined): T {
  if (!usuario?.id) {
    throw new Error("ENTRAR");
  }
  return usuario;
}
