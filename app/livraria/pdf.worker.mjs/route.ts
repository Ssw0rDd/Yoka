import { readFile } from "node:fs/promises";
import path from "node:path";

let guardado: Promise<Buffer> | null = null;

export async function GET() {
  guardado ??= readFile(path.join(process.cwd(), "node_modules", "pdfjs-dist", "legacy", "build", "pdf.worker.min.mjs")).catch((erro) => {
    guardado = null;
    throw erro;
  });
  try {
    const bytes = await guardado;
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "text/javascript; charset=utf-8",
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch {
    return new Response("worker do pdf.js não encontrado", { status: 500 });
  }
}
