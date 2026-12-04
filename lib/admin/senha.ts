import { origemPublicaDoReset } from "@/lib/identidade/reset";
import { smtpPronto } from "@/lib/rotina/smtp";

// Origem pública usada no link de redefinição; null quando o servidor não tem uma confiável.
export function origemDoReset(): string | null {
  return origemPublicaDoReset(
    process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim(),
    process.env.NODE_ENV === "production",
  );
}

// O painel só oferece "enviar redefinição de senha" quando o servidor consegue mandar o e-mail.
export function resetPorEmailPronto(): boolean {
  return smtpPronto() && origemDoReset() !== null;
}
