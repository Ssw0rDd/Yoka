import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { diarioAtual } from "@/lib/diario/arquivo";
import { itensPublicos } from "@/lib/prova/corrigir";
import { linkVigente } from "@/lib/prova/link";
import { hashDoToken, tokenLimpo } from "@/lib/prova/token";
import { FolhaPublica } from "./folha";

export const dynamic = "force-dynamic";

const acharProva = cache(async (bruto: string) => {
  const token = tokenLimpo(bruto);
  if (!token) return null;
  const diario = await diarioAtual();
  const achado = diario.acharLinkProva(hashDoToken(token));
  if (!achado || !linkVigente(achado.link)) return null;
  return { token, ...achado };
});

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const achado = await acharProva((await params).token);
  const titulo = achado?.chat.memory.subject ? `Prova de ${achado.chat.memory.subject}` : "Prova compartilhada";
  const descricao = achado
    ? `${achado.link.gabarito.length} ${achado.link.gabarito.length === 1 ? "questão" : "questões"} para resolver sem criar conta. A correção sai na hora.`
    : "Prova compartilhada pela Yoka.";
  return {
    title: titulo,
    description: descricao,
    openGraph: {
      title: `${titulo} · Yoka`,
      description: descricao,
      siteName: "Yoka",
      images: [{ url: "/yoka-logo.png", width: 512, height: 512, alt: "Logo do Yoka" }],
    },
    robots: { index: false, follow: false },
  };
}

export default async function PaginaProva({ params }: { params: Promise<{ token: string }> }) {
  const achado = await acharProva((await params).token);
  if (!achado) notFound();
  const { chat, link, token } = achado;
  const prova = chat.provas.find((item) => item.id === link.provaId);
  return (
    <FolhaPublica
      token={token}
      provaId={link.provaId}
      titulo={chat.memory.subject}
      createdAt={prova?.createdAt ?? link.criadoEm}
      items={itensPublicos(link.gabarito)}
      aberta={link.tentativas.length < link.teto}
    />
  );
}
