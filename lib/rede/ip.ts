export function ipDoCliente(req: { headers: { get(nome: string): string | null } }): string | null {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 64);
  const ultimo = req.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim();
  return ultimo ? ultimo.slice(0, 64) : null;
}
