// YOKA_SMTP_BLOQUEADO=1 desliga todo envio de e-mail, mesmo com o SMTP preenchido.
export function smtpBloqueado() {
  return process.env.YOKA_SMTP_BLOQUEADO === "1";
}

export function smtpPronto() {
  if (smtpBloqueado()) return false;
  const porta = Number(process.env.SMTP_PORT || 587);
  return Boolean(process.env.SMTP_FROM?.trim() && process.env.SMTP_HOST?.trim()) &&
    Number.isInteger(porta) && porta >= 1 && porta <= 65_535;
}
