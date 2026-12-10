import { readFile } from "node:fs/promises";
import path from "node:path";

const PASTAS = new Set(["wasm", "standard_fonts", "cmaps", "iccs"]);
const TIPOS: Record<string, string> = {
  ".wasm": "application/wasm",
  ".js": "text/javascript; charset=utf-8",
  ".bcmap": "application/octet-stream",
  ".pfb": "application/octet-stream",
  ".ttf": "font/ttf",
  ".icc": "application/vnd.iccprofile",
};
const NOME = /^[A-Za-z0-9][A-Za-z0-9_-]*(\.[A-Za-z0-9_-]+)*$/;
const VERSAO = /^\d+(\.\d+){0,3}$/;
const RAIZ = path.join(process.cwd(), "node_modules", "pdfjs-dist");

const naoAchou = () => new Response("não encontrado", { status: 404 });

export async function GET(_pedido: Request, { params }: { params: Promise<{ versao: string; pasta: string; arquivo: string }> }) {
  const { versao, pasta, arquivo } = await params;
  const tipo = TIPOS[path.extname(arquivo).toLowerCase()];
  if (!VERSAO.test(versao) || !PASTAS.has(pasta) || arquivo.length > 80 || !NOME.test(arquivo) || !tipo) return naoAchou();
  try {
    const bytes = await readFile(path.join(RAIZ, pasta, arquivo));
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": tipo, "Cache-Control": "private, max-age=31536000, immutable" },
    });
  } catch {
    return naoAchou();
  }
}
