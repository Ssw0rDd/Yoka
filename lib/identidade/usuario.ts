export function exigirUsuario<T extends { id: string }>(usuario: T | null | undefined): T {
  if (!usuario?.id) {
    throw new Error("ENTRAR");
  }
  return usuario;
}
