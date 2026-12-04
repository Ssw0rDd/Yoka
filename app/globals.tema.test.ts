import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const raiz = fileURLToPath(new URL(".", import.meta.url));
const ler = (relativo: string) => readFileSync(join(raiz, relativo), "utf8");
const css = ler("globals.css");
const estudio = ler("estudo/estudio.module.css");

function todosOsCss(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return todosOsCss(caminho);
    return nome.endsWith(".css") ? [caminho] : [];
  });
}

describe("tema e movimento", () => {
  it("nenhum CSS do site usa degradê", () => {
    const arquivos = todosOsCss(raiz);
    expect(arquivos.length).toBeGreaterThan(5);
    for (const arquivo of arquivos) {
      expect(readFileSync(arquivo, "utf8"), arquivo).not.toMatch(/(?:linear|radial|conic)-gradient/);
    }
  });

  it("identidade: preto, roxo e rosa sólidos", () => {
    expect(css).toContain("--preto: #000000");
    expect(css).toContain("--roxo: #7c3aed");
    expect(css).toContain("--rosa: #ec4899");
  });

  it("claro é branco soft e rosa", () => {
    expect(css).toContain('html[data-tema="claro"]');
    expect(css).toContain("--preto: #faf7f8");
    expect(css).toContain("--s1: #fff9fb");
    expect(css).toContain("--linha: #f0d4e2");
  });

  it("movimento reduzido desliga animação e a virada do cartão", () => {
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*animation-duration:\s*1ms !important/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*\.cartao-face\s*\{\s*transition:\s*none/);
  });

  it("no celular a lista vira gaveta e o painel cobre a tela", () => {
    expect(estudio).toMatch(/@media \(max-width: 860px\)[\s\S]*\.lateral\[data-estreita="true"\] \{\s*position:\s*fixed/);
    expect(estudio).toMatch(/@media \(max-width: 1180px\)[\s\S]*\.painel\[data-sobreposto="true"\] \{\s*position:\s*fixed/);
  });

  it("anúncio urgente usa a borda rosa", () => {
    expect(estudio).toContain('.faixa[data-nivel="urgente"] { border-color: var(--rosa);');
  });

  it("imprimir some chrome e não pinta gabarito", () => {
    const impressao = css.slice(css.indexOf("@media print"));
    expect(impressao).toContain(".lateral");
    expect(impressao).toContain(".topo");
    expect(impressao).toContain("display: none !important");
    expect(impressao).not.toMatch(/gabarito/i);
    expect(impressao).toContain(".alternativa.certa");
    expect(impressao).toContain("background: transparent");
  });
});
