import { diarioAtual } from "@/lib/diario/arquivo";
import { AVISO_RESET, cartaDoReset, ipDoPedido, origemPublicaDoReset, urlDoReset } from "@/lib/identidade/reset";
import { emailLimpo } from "@/lib/identidade/conta";
import { corpoJson, muitos } from "@/lib/api/http";
import { permitir } from "@/lib/limite";
import { enviarCorreio, smtpPronto } from "@/lib/rotina/envio";

// Pede o e-mail de redefinição de senha. A resposta é sempre a mesma, exista ou não a conta.
export async function POST(req: Request) {
  const ip = ipDoPedido(req);
  if (!permitir(`reset-ip-${ip}`, 5, 15 * 60_000)) {
    return muitos("Muitos pedidos seguidos. Espere um pouco.");
  }
  const bruto = (await corpoJson(req)) as { email?: unknown } | null;
  const email = emailLimpo(String(bruto?.email ?? ""));
  // Limite também por e-mail, para ninguém encher a caixa de alguém trocando de IP.
  if (email && !permitir(`reset-email-${email}`, 3, 15 * 60_000)) {
    return muitos("Muitos pedidos seguidos. Espere um pouco.");
  }
  const origem = origemPublicaDoReset(
    process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim(),
    process.env.NODE_ENV === "production",
  );
  // Sem endereço público ou SMTP não há como mandar o link; responde igual para não revelar nada.
  if (!origem || !smtpPronto()) return Response.json({ ok: true, aviso: AVISO_RESET });
  const diario = await diarioAtual();
  const token = email ? diario.pedirReset(email) : null;
  try {
    await diario.garantirGravado();
  } catch {
    return Response.json({ ok: true, aviso: AVISO_RESET });
  }
  const url = token ? urlDoReset(origem, token) : null;
  if (token && url) {
    const carta = cartaDoReset(url);
    const enviado = await enviarCorreio(email!, carta.assunto, carta.texto);
    if (!enviado) {
      diario.registrarLog("email-falha", "reset");
      await diario.garantirGravado().catch(() => {});
    }
  }
  return Response.json({ ok: true, aviso: AVISO_RESET });
}
