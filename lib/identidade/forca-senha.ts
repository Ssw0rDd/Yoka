export type ForcaSenha = "fraca" | "ok" | "boa";

// Medidor só para a tela; a regra que barra senha curta mora no servidor.
export function forcaSenha(senha: string): ForcaSenha {
  if (senha.length < 8) return "fraca";
  // Conta quantos tipos aparecem: minúscula, maiúscula, dígito e símbolo.
  const tipos = [
    /[a-z]/.test(senha),
    /[A-Z]/.test(senha),
    /\d/.test(senha),
    /[^A-Za-z0-9]/.test(senha),
  ].filter(Boolean).length;
  if (senha.length >= 12 && tipos >= 3) return "boa";
  if (tipos >= 2) return "ok";
  return "fraca";
}

export function rotuloForca(forca: ForcaSenha): string {
  if (forca === "boa") return "Boa";
  if (forca === "ok") return "Ok";
  return "Fraca";
}
