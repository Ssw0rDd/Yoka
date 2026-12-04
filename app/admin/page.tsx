import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@/auth";
import { adminAutorizado } from "@/lib/admin/acesso";
import { diarioAtual } from "@/lib/diario/arquivo";
import { TelaBloqueio } from "../tela-bloqueio";
import { PainelAdmin } from "./painel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Admin · Yoka", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const sessao = await auth();
  // Quem não é admin vê 404, não uma tela de acesso negado.
  if (!sessao?.user?.id || !adminAutorizado(sessao.user.email, sessao.user.id)) notFound();
  const diario = await diarioAtual();
  const bloqueio = diario.bloqueioDe(sessao.user.id);
  if (bloqueio) return <TelaBloqueio motivo={bloqueio.motivo} ate={bloqueio.ate} />;
  return <PainelAdmin adminId={sessao.user.id} adminNome={sessao.user.name ?? "Equipe"} />;
}
