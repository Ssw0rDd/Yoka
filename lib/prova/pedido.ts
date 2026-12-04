// IP vindo do proxy. Só serve de chave para limite de tentativas, nunca para autorizar.
export function ipDoPedido(req: Request): string {
  const encaminhado = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (encaminhado) return encaminhado.slice(0, 64);
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  return "local";
}

export function origemDoPedido(req: Request): string {
  try {
    return new URL(req.url).origin;
  } catch {
    return "";
  }
}
