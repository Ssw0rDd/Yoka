import { auth } from "@/auth";
import { redirect } from "next/navigation";
import { TelaEntrar } from "./tela";

export const dynamic = "force-dynamic";

export default async function Entrar() {
  const sessao = await auth();
  if (sessao?.user?.id) redirect("/");
  // O botão do Google só aparece com as credenciais configuradas no servidor.
  const google = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
  return <TelaEntrar google={google} />;
}
