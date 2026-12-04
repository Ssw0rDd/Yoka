import { exigirAdmin } from "@/lib/admin/acesso";
import { comPainelAtual } from "@/lib/admin/operacao";
import { origemDoReset } from "@/lib/admin/senha";
import { falha, invalido, muitos, naoEncontrado } from "@/lib/api/http";
import { cartaDoReset, urlDoReset } from "@/lib/identidade/reset";
import { permitir } from "@/lib/limite";
import { enviarCorreio, smtpPronto } from "@/lib/rotina/envio";

// Manda para o e-mail da própria conta o mesmo link de redefinição do fluxo "esqueci a senha".
// O token não sai do servidor (nem para o painel); a ação entra na auditoria.
export async function POST(_req: Request, contexto: { params: Promise<{ id: string }> }) {
  const acesso = await exigirAdmin();
  if (!acesso.ok) return acesso.resposta;
  if (!permitir(`admin-${acesso.userId}`, 30)) return invalido("Muitas ações seguidas. Espere um minuto.");
  const { id } = await contexto.params;
  if (!id || id.length > 80) return invalido();
  const origem = origemDoReset();
  if (!origem || !smtpPronto()) {
    return falha(503, "INTERNO", "O envio de e-mail não está configurado neste servidor.");
  }
  if (!permitir(`admin-reset-${acesso.userId}`, 10, 60 * 60_000)) return muitos("Muitos e-mails de senha nesta hora. Espere um pouco.");

  let envio: { email: string; url: string } | null = null;
  const resposta = await comPainelAtual(acesso, async (atual) => {
    const { diario } = atual;
    if (!diario.pessoaExistente(id)) return naoEncontrado("Pessoa");
    if (!diario.temSenha(id)) return invalido("Essa pessoa entra com Google e não tem senha para redefinir.");
    // Mesmo teto por conta do fluxo público: no máximo 3 pedidos a cada 15 minutos.
    if (!permitir(`admin-reset-alvo-${id}`, 3, 15 * 60_000)) return muitos("Já mandamos e-mails de senha para essa pessoa agora há pouco.");
    const desfazer = diario.prepararReversaoReset();
    const pedido = diario.pedirResetPeloAdmin(id, atual.userId);
    const url = pedido ? urlDoReset(origem, pedido.token) : null;
    if (!pedido || !url) {
      desfazer();
      return invalido("Não deu para criar o pedido de redefinição.");
    }
    try {
      await diario.garantirGravado();
    } catch {
      desfazer();
      return falha(503, "INTERNO", "Não consegui guardar o pedido de redefinição.");
    }
    envio = { email: pedido.email, url };
    return Response.json({ enviado: true });
  });
  if (!envio) return resposta;
  // O envio fica fora da fila do painel: um SMTP lento não trava as outras ações da equipe.
  const { email, url } = envio as { email: string; url: string };
  const carta = cartaDoReset(url);
  if (!await enviarCorreio(email, carta.assunto, carta.texto)) {
    acesso.diario.registrarLog("email-falha", "reset");
    await acesso.diario.garantirGravado().catch(() => {});
    return falha(502, "INTERNO", "O servidor de e-mail recusou o envio. Tente de novo mais tarde.");
  }
  return resposta;
}
