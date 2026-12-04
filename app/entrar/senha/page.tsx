import { tokenResetValido } from "@/lib/identidade/reset-formato";
import { smtpPronto } from "@/lib/rotina/smtp";
import { Marca } from "../../componentes/marca";
import { PedidoSenha, SemEmail, TrocaSenha } from "./formulario";
import estilo from "../entrar.module.css";

export const dynamic = "force-dynamic";

export default async function PaginaSenha({
  searchParams,
}: {
  searchParams: Promise<{ t?: string }>;
}) {
  // Com ?t= válido (link do e-mail), troca a senha; sem ele, pede o link. Formato errado cai no pedido.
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
