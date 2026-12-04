import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { CartaoDiscord } from "../componentes/cartao-discord";
import { TelaEntrar } from "./tela";

export const dynamic = "force-dynamic";

export default async function Entrar() {
  const sessao = await auth();
  if (sessao?.user?.id) redirect("/");
  // Bloqueado: o botão aparece desligado e o provedor nem é registrado (auth.ts).
  const googleBloqueado = process.env.YOKA_GOOGLE_BLOQUEADO === "1";
  const google = !googleBloqueado && Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  return (
    <>
      <CartaoDiscord />
      <TelaEntrar google={google} googleBloqueado={googleBloqueado} />
    </>
  );
}
