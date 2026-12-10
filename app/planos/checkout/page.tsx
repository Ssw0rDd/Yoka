import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { dadosDosPlanos } from "@/lib/planos/dados";
import { planoPago } from "@/lib/planos/zpay";
import { TelaBloqueio } from "../../tela-bloqueio";
import { Checkout } from "./checkout";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pagamento", robots: { index: false } };

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plano?: string | string[] }> }) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  const pedido = (await searchParams).plano;
  const plano = planoPago(typeof pedido === "string" ? pedido : "");
  if (!plano) redirect("/planos");
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) redirect("/entrar");
    const diario = await diarioAtual();
    if (!diario.pessoaExistente(userId)) redirect("/entrar");
    const bloqueio = diario.bloqueioDe(userId);
    if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;
    return <Checkout plano={plano.id} liberacao={marcaDeLiberacao()} inicial={dadosDosPlanos(diario, userId)} />;
  });
}
