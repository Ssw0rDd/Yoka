import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { diarioAtual } from "@/lib/diario/arquivo";
import { ID_ACERVO } from "@/lib/livraria/tipos";
import { TelaBloqueio } from "../../tela-bloqueio";
import { Leitor } from "./leitor";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Livraria" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ p?: string }> }) {
  const sessao = await auth();
  const userId = sessao?.user?.id;
  if (!userId) redirect("/entrar");
  const diario = await diarioAtual();
  if (!diario.pessoaExistente(userId)) redirect("/entrar");
  const bloqueio = diario.bloqueioDe(userId);
  if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;
  const { id } = await params;
  if (!ID_ACERVO.test(id)) notFound();
  const { p } = await searchParams;
  const pagina = Number(p);
  return <Leitor key={id} id={id} paginaInicial={Number.isInteger(pagina) && pagina >= 1 && pagina <= 400 ? pagina : 1} />;
}
