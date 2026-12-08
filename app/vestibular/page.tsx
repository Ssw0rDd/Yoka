import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { paraCliente } from "@/lib/diario/diario";
import { marcaDeLiberacao } from "@/lib/identidade/liberacao";
import { Estudio } from "../estudo/estudio";
import { montarInicio } from "../estudo/montar-inicio";
import { ABAS_PREPARO, type AbaPreparo } from "../estudo/preparo/abas";
import { TelaBloqueio } from "../tela-bloqueio";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vestibular · Yoka" };

export default async function Page({ searchParams }: { searchParams: Promise<{ c?: string; s?: string }> }) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  const diario = await diarioAtual();
  if (!diario.pessoaExistente(userId)) redirect("/entrar");
  const bloqueio = diario.bloqueioDe(userId);
  if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;

  const { c, s } = await searchParams;
  const aberto = typeof c === "string" ? diario.ler(userId, c) : null;
  if (aberto && !aberto.vestibular) redirect(`/?c=${encodeURIComponent(aberto.id)}`);
  const secao = typeof s === "string" && (ABAS_PREPARO as string[]).includes(s) ? (s as AbaPreparo) : null;
  const manutencao = diario.manutencaoAtual();

  return (
    <Estudio
      modo="vestibular"
      inicio={montarInicio(diario, userId, sessao)}
      chatInicial={aberto ? paraCliente(aberto) : null}
      preparoInicial={secao ?? (aberto ? null : "hoje")}
      manutencao={manutencao.ligada ? { texto: manutencao.texto, ate: manutencao.ate } : null}
      liberacao={marcaDeLiberacao()}
    />
  );
}
