import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { operacaoDoUsuario } from "@/lib/diario/operacao-usuario";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { TelaBloqueio } from "../tela-bloqueio";
import { Vitrine } from "./vitrine";

export const dynamic = "force-dynamic";

export default async function PlanosPage() {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  // Entra na fila da pessoa: se a conta estiver sendo apagada agora, espera e confere a sessão de novo lá dentro.
  return operacaoDoUsuario(userId, async () => {
    if ((await auth())?.user?.id !== userId) redirect("/entrar");
    const diario = await diarioAtual();
    if (!diario.pessoaExistente(userId)) redirect("/entrar");
    const bloqueio = diario.bloqueioDe(userId);
    if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;
    // Preço, plano e cota vêm de GET /api/planos dentro da vitrine.
    return <Vitrine liberacao={marcaDeLiberacao()} />;
  });
}
