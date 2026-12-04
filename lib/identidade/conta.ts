export type Conta = {
  id: string;
  email: string;
  nome: string;
  // Hash no formato "sal.hash" em base64, gerado por gerarSenha; nunca a senha em claro.
  senha: string;
};

// Normaliza para minúsculas e devolve null se não parecer e-mail; a checagem é de forma, não de entrega.
export function emailLimpo(bruto: string): string | null {
  const email = bruto.trim().toLowerCase();
  if (email.length < 6 || email.length > 80) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}
