// O ID vem do provedor de identidade; e-mail, sozinho, não prova posse da conta.
function idsAdmin(): Set<string> {
  return new Set(
    (process.env.ADMIN_USER_IDS ?? "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean),
  );
}

export function emailsAdmin(): Set<string> {
  return new Set(
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

// Ninguém cria conta com e-mail de admin; o cadastro responde como se a conta já existisse.
export function emailReservadoParaAdmin(email: string | null | undefined): boolean {
  return Boolean(email && emailsAdmin().has(email.trim().toLowerCase()));
}

// Exige o ID em ADMIN_USER_IDS. Se ADMIN_EMAILS estiver preenchido, o e-mail da sessão também precisa bater.
export function adminAutorizado(email: string | null | undefined, userId: string | null | undefined): boolean {
  if (!userId || !idsAdmin().has(userId)) return false;
  const permitidos = emailsAdmin();
  return permitidos.size === 0 || Boolean(email && permitidos.has(email.trim().toLowerCase()));
}
