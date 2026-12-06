import { falha } from "@/lib/api/http";
export { adminAutorizado, emailReservadoParaAdmin, emailsAdmin } from "./politica";

export function semAdmin(): Response {
  return falha(404, "NAO_ENCONTRADO", "Não encontrei essa página.");
}
