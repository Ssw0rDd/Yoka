export const AVISO_RESET = "Se esse e-mail existir na Yoka, enviamos um recado.";

export function tokenResetValido(token: string) {
  return /^[A-Za-z0-9_-]{20,80}$/.test(token);
}
