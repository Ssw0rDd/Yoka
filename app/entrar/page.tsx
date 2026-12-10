import type { Metadata } from "next";
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { PLANOS } from "@/lib/planos/planos";
import { smtpPronto } from "@/lib/rotina/smtp";
import { CartaoDiscord } from "../componentes/cartao-discord";
import { TelaEntrar } from "./tela";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Entrar" };

const reais = (centavos: number) =>
  (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: centavos % 100 ? 2 : 0 });

export default async function Entrar({ searchParams }: { searchParams: Promise<{ modo?: string | string[] }> }) {
  const sessao = await auth();
  if (sessao?.user?.id) redirect("/");
  const { modo } = await searchParams;
  const googleBloqueado = process.env.YOKA_GOOGLE_BLOQUEADO === "1";
  const google = !googleBloqueado && Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  const gratis = PLANOS.find((plano) => plano.precoCentavos === 0);
  const menorPreco = Math.min(...PLANOS.filter((plano) => plano.precoCentavos > 0).map((plano) => plano.precoCentavos));
  return (
    <>
      <CartaoDiscord />
      <TelaEntrar
        google={google}
        googleBloqueado={googleBloqueado}
        modoInicial={modo === "criar" ? "criar" : "entrar"}
        recuperacao={smtpPronto()}
        oferta={{ perguntasDia: gratis?.perguntasDia ?? 0, aPartirDe: reais(menorPreco) }}
      />
    </>
  );
}
