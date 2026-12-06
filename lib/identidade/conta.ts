export type Conta = {
  id: string;
  email: string;
  nome: string;
  senha: string;
};

export function emailLimpo(bruto: string): string | null {
  const email = bruto.trim().toLowerCase();
  if (email.length < 6 || email.length > 80) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
