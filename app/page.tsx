import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { Estudio } from "./estudo/estudio";
import { montarInicio } from "./estudo/montar-inicio";
import { TelaBloqueio } from "./tela-bloqueio";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; s?: string }> }) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  const diario = await diarioAtual();
  if (!diario.pessoaExistente(userId)) redirect("/entrar");
  const bloqueio = diario.bloqueioDe(userId);
  if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;

  const { c, s } = await searchParams;
  const chats = diario.listar(userId);
  const abertoId = typeof c === "string" && chats.some((item) => item.id === c) ? c : null;
  const aberto = abertoId ? diario.ler(userId, abertoId) : null;
  if (typeof s === "string" && s) redirect(`/vestibular?s=${encodeURIComponent(s)}`);
  if (aberto?.vestibular) redirect(`/vestibular?c=${encodeURIComponent(aberto.id)}`);
  const manutencao = diario.manutencaoAtual();

  return (
    <Estudio
      modo="geral"
      inicio={montarInicio(diario, userId, sessao)}
      chatInicial={aberto ? paraCliente(aberto) : null}
      manutencao={manutencao.ligada ? { texto: manutencao.texto, ate: manutencao.ate } : null}
      liberacao={marcaDeLiberacao()}
    />
  );
}
