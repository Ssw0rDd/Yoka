// CSV do painel (RFC 4180, separador vírgula, UTF-8 com BOM para o Excel reconhecer acentos).
// Células que começam com = + - @ (ou tab/CR) ganham um apóstrofo na frente: planilhas
// tratariam o texto como fórmula (injeção de CSV).

export const RECURSOS_CSV = ["pessoas", "pagamentos", "registros"] as const;
export type RecursoCsv = (typeof RECURSOS_CSV)[number];

export function recursoCsv(bruto: string | null): RecursoCsv | null {
  return (RECURSOS_CSV as readonly string[]).includes(String(bruto)) ? (bruto as RecursoCsv) : null;
}

export function celulaCsv(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  let texto = typeof valor === "string" ? valor : String(valor);
  if (/^\s*[=+\-@]|^[\t\r]/.test(texto)) texto = `'${texto}`;
  if (/[",\r\n]/.test(texto) || texto !== texto.trim()) return `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

export function linhasCsv(cabecalho: readonly string[], linhas: Iterable<readonly unknown[]>): string {
  let saida = `\uFEFF${cabecalho.map(celulaCsv).join(",")}\r\n`;
  for (const linha of linhas) saida += `${linha.map(celulaCsv).join(",")}\r\n`;
  return saida;
}

export function respostaCsv(nome: string, corpo: string): Response {
  const seguro = nome.replace(/[^a-z0-9._-]/gi, "-");
  return new Response(corpo, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${seguro}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}