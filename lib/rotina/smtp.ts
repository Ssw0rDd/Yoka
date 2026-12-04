export function smtpPronto() {
  const porta = Number(process.env.SMTP_PORT || 587);
  return Boolean(process.env.SMTP_FROM?.trim() && process.env.SMTP_HOST?.trim()) &&
    Number.isInteger(porta) && porta >= 1 && porta <= 65_535;
}
