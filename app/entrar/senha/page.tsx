import type { Metadata } from "next";
import { tokenResetValido } from "@/lib/identidade/reset-formato";
import { smtpPronto } from "@/lib/rotina/smtp";
import { Marca } from "../../componentes/marca";
import { PedidoSenha, SemEmail, TrocaSenha } from "./formulario";
import estilo from "../entrar.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Trocar senha", robots: { index: false } };

export default async function PaginaSenha({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  const { t } = await searchParams;
  const token = t && tokenResetValido(t) ? t : "";
  return (
    <main className={estilo.senhaTela}>
      <section className={`${estilo.cartao} y-entra`} aria-labelledby="senha-titulo">
        <Marca tamanho={30} />
        {token ? <TrocaSenha token={token} /> : smtpPronto() ? <PedidoSenha /> : <SemEmail />}
      </section>
    </main>
  );
}
