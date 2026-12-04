import { auth } from "@/auth";

export async function usuarioId() {
  const sessao = await auth();
  return sessao?.user?.id ?? null;
}
