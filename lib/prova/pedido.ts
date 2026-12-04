import { ipDoCliente } from "@/lib/rede/ip";
// IP vindo do proxy. Só serve de chave para limite de tentativas, nunca para autorizar.
export function ipDoPedido(req: Request): string {
  return ipDoCliente(req) ?? "local";
}

export function origemDoPedido(req: Request): string {
  try {
    return new URL(req.url).origin;
  } catch {
    return "";
  }
}
