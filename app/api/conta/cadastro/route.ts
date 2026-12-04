import { z } from "zod";
import { emailReservadoParaAdmin } from "@/lib/admin/emails";
import { corpoComTeto, falha, invalido, muitos } from "@/lib/api/http";
import { freioManutencaoPublica } from "@/lib/api/manutencao";
import { diarioAtual } from "@/lib/diario/arquivo";
import { emailLimpo } from "@/lib/identidade/conta";
import { permitir } from "@/lib/limite";

const cadastroSchema = z.object({
  nome: z.string().trim().min(1).max(40),
  email: z.string().max(80),
  senha: z.string().min(8).max(72),
});

// Barra cadastro disparado de outro site. Sem Origin passa, porque nem todo cliente manda o cabeçalho.
function origemPermitida(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    const publica = process.env.AUTH_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
    const esperada = new URL(publica || req.url).origin;
    return new URL(origin).origin === esperada;
  } catch {
    return false;
  }
}

// Cria conta com e-mail e senha. Não abre sessão; o login vem num pedido separado.
export async function POST(req: Request) {
  const manutencao = await freioManutencaoPublica();
  if (manutencao) return manutencao;
  if (!origemPermitida(req)) return invalido("Origem não permitida.");
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") ?? "")) {
    return invalido("Envie os dados em JSON.");
  }
  const limitado = await corpoComTeto(req, 1024).catch(() => null);
  const bruto = limitado ? await limitado.json().catch(() => null) : null;
  const dados = cadastroSchema.safeParse(bruto);
  const email = dados.success ? emailLimpo(dados.data.email) : null;
  if (!dados.success || !email) return invalido("Use um e-mail válido, um nome e uma senha de 8 a 72 caracteres.");
  // Sem sessão para limitar por pessoa: teto global e outro por e-mail.
  if (!permitir("criar-conta", 20) || !permitir(`nova-${email}`, 5)) {
    return muitos("Muitas tentativas. Espere um minuto.");
  }
  // E-mail reservado para admin responde como conta existente, sem revelar a reserva.
  if (emailReservadoParaAdmin(email)) return falha(409, "CONFLITO", "Já existe uma conta com esse e-mail.");
  // A manutenção pode ter ligado enquanto o corpo chegava.
  const manutencaoAtual = await freioManutencaoPublica();
  if (manutencaoAtual) return manutencaoAtual;

  try {
    const resultado = await (await diarioAtual()).criarContaConfirmada(dados.data.nome, email, dados.data.senha);
    if (!resultado.ok) {
      if (resultado.motivo === "manutencao") {
        return (await freioManutencaoPublica()) ?? falha(503, "MANUTENCAO", "O Yoka está em manutenção. Tente de novo em instantes.");
      }
      return resultado.motivo === "existe"
        ? falha(409, "CONFLITO", "Já existe uma conta com esse e-mail.")
        : invalido("Use um e-mail válido, um nome e uma senha de 8 a 72 caracteres.");
    }
    return Response.json({ ok: true }, { status: 201 });
  } catch {
    return falha(503, "INTERNO", "Não consegui guardar a conta. Tente de novo.");
  }
}
