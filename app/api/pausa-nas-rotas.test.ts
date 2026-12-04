import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const LIVRES = new Set([
  "app/api/auth/[...nextauth]/route.ts",
  "app/api/conta/route.ts",
  "app/api/conta/cadastro/route.ts",
  "app/api/senha/pedido/route.ts",
  "app/api/senha/troca/route.ts",
  "app/api/zpay/webhook/route.ts",
  "app/api/provas/links/[token]/route.ts",
  "app/api/desafios/salas/[codigo]/route.ts",
]);

function rotas(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = path.join(dir, nome);
    if (statSync(caminho).isDirectory()) return rotas(caminho);
    return nome === "route.ts" ? [caminho] : [];
  });
}

describe("pausa nas rotas", () => {
  it("toda rota de estudo ou de admin passa pela pausa", () => {
    const raiz = process.cwd();
    const faltando = rotas(path.join(raiz, "app", "api"))
      .map((arquivo) => path.relative(raiz, arquivo).split(path.sep).join("/"))
      .filter((arquivo) => !LIVRES.has(arquivo))
      .filter((arquivo) => !/freioBloqueio|abrirChat|exigirAdmin/.test(readFileSync(path.join(raiz, arquivo), "utf8")));
    expect(faltando).toEqual([]);
  });
});
