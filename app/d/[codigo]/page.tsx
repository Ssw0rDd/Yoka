import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { diarioAtual } from "@/lib/diario/arquivo";
import { codigoLimpo, hashDoCodigo } from "@/lib/desafio/sala";
import { anotarCodigoErrado, varrendoCodigos } from "@/lib/desafio/varredura";
import { ipDoCliente } from "@/lib/rede/ip";
import { FolhaDesafio } from "./folha";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ codigo: string }> }): Promise<Metadata> {
  const codigo = codigoLimpo((await params).codigo);
  const titulo = codigo ? `Desafio ao vivo · Sala ${codigo}` : "Desafio ao vivo";
  const descricao = "Entre com o código e responda junto com a turma, sem criar conta.";
  return {
    title: titulo,
    description: descricao,
    openGraph: {
      title: titulo,
      description: descricao,
      siteName: "Yoka",
      images: [{ url: "/yoka-logo.png", width: 512, height: 512, alt: "Logo do Yoka" }],
    },
    robots: { index: false, follow: false },
  };
}

export default async function PaginaDesafio({ params }: { params: Promise<{ codigo: string }> }) {
  const codigo = codigoLimpo((await params).codigo);
  if (!codigo) notFound();
  const ip = ipDoCliente({ headers: await headers() }) ?? "local";
  if (varrendoCodigos(ip)) notFound();
  const diario = await diarioAtual();
  const achado = diario.acharSalaDesafio(hashDoCodigo(codigo));
  if (!achado) {
    anotarCodigoErrado(ip);
    notFound();
  }
  return <FolhaDesafio codigo={codigo} />;
}
