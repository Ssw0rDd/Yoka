import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { dadosDosPlanos } from "@/lib/planos/dados";
import { TelaBloqueio } from "../tela-bloqueio";
import { Vitrine } from "./vitrine";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Planos" };

export default async function PlanosPage() {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) redirect("/entrar");
    const diario = await diarioAtual();
    if (!diario.pessoaExistente(userId)) redirect("/entrar");
    const bloqueio = diario.bloqueioDe(userId);
    if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;
    return <Vitrine liberacao={marcaDeLiberacao()} inicial={dadosDosPlanos(diario, userId)} />;
  });
}
