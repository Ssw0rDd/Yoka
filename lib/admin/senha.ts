import { origemPublicaDoReset } from "@/lib/identidade/reset";
import { smtpPronto } from "@/lib/rotina/smtp";

export function origemDoReset(): string | null {
  return origemPublicaDoReset(
    process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim(),
    process.env.NODE_ENV === "production",
  );
}

export function resetPorEmailPronto(): boolean {
  return smtpPronto() && origemDoReset() !== null;
}
