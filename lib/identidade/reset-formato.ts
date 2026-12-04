// Separado de reset.ts para o cliente importar sem puxar node:crypto.
// O aviso é o mesmo exista ou não a conta, para não revelar quais e-mails estão cadastrados.
export const AVISO_RESET = "Se esse e-mail existir na Yoka, enviamos um recado.";

export function tokenResetValido(token: string) {
  return /^[A-Za-z0-9_-]{20,80}$/.test(token);
}
