import { emailLimpo } from "./conta";

export function nomeProntoParaEmail(nome: string): boolean {
  return nome.trim().length >= 2;
}

export function emailProntoParaSenha(email: string): boolean {
  return emailLimpo(email) !== null;
}
