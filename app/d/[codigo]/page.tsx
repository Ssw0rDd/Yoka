import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { diarioAtual } from "@/lib/diario/arquivo";
import { codigoLimpo, hashDoCodigo } from "@/lib/desafio/sala";
import { anotarCodigoErrado, varrendoCodigos } from "@/lib/desafio/varredura";
import { ipDoCliente } from "@/lib/rede/ip";
import { FolhaDesafio } from "./folha";

export const dynamic = "force-dynamic";

export default async function PaginaDesafio({ params }: { params: Promise<{ codigo: string }> }) {
  const codigo = codigoLimpo((await params).codigo);
  if (!codigo) notFound();
  const ip = ipDoCliente({ headers: await headers() }) ?? "local";
  if (varrendoCodigos(ip)) notFound();
  const diario = await diarioAtual();
  // O código da sala também só existe gravado como hash.
  const achado = diario.acharSalaDesafio(hashDoCodigo(codigo));
  if (!achado) {
    anotarCodigoErrado(ip);
    notFound();
  }
  return <FolhaDesafio codigo={codigo} />;
}
