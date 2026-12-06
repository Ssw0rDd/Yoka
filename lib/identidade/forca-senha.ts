export type ForcaSenha = "fraca" | "ok" | "boa";

export function forcaSenha(senha: string): ForcaSenha {
  if (senha.length < 8) return "fraca";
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
