// IP de quem fez o pedido, só para chave de limite (nunca para autorizar).
// O primeiro valor do x-forwarded-for vem do cliente e pode ser inventado; o proxy acrescenta o real no fim.
// Por isso: x-real-ip (o nginx preenche com o endereço da conexão) e, sem ele, o último do x-forwarded-for.
export function ipDoCliente(req: { headers: { get(nome: string): string | null } }): string | null {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const ultimo = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return ultimo ? ultimo.slice(0, 64) : null;
}
