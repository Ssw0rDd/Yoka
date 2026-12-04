import { falha } from "@/lib/api/http";
export { adminAutorizado, emailReservadoParaAdmin, emailsAdmin } from "./politica";

// 404 de propósito: para quem não é admin, o painel não existe.
export function semAdmin(): Response {
  return falha(404, "NAO_ENCONTRADO", "Não encontrei essa página.");
}
