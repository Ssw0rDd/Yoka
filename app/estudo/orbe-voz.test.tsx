// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FERRAMENTAS } from "../ui/ferramentas";
import { IconeEstudo } from "../ui/icones-estudo";
import { OrbeLiquida } from "./orbe-liquida";
import { forcaDaVoz, OrbeVoz } from "./orbe-voz";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let raiz: Root;
let caixa: HTMLDivElement;
beforeEach(() => {
  caixa = document.createElement("div");
  document.body.append(caixa);
  raiz = createRoot(caixa);
});
afterEach(() => {
  act(() => raiz.unmount());
  caixa.remove();
});

describe("esfera da voz", () => {
  it("a força cresce com o volume, ignora ruído e fica entre 0 e 1", () => {
    expect(forcaDaVoz(0)).toBe(0);
    expect(forcaDaVoz(0.01)).toBe(0);
    expect(forcaDaVoz(Number.NaN)).toBe(0);
    expect(forcaDaVoz(0.08)).toBeGreaterThan(forcaDaVoz(0.04));
    expect(forcaDaVoz(3)).toBe(1);
  });

  it("reage à voz, mas fica quieta com o microfone mudo ou movimento desligado", () => {
    act(() => raiz.render(<OrbeVoz fase="ouvindo" nivel={0.1} parado={false} mudo={false} />));
    const orbe = caixa.firstElementChild as HTMLElement;
    expect(orbe.dataset.fase).toBe("ouvindo");
    expect(Number(orbe.style.getPropertyValue("--forca"))).toBeGreaterThan(0.4);
    act(() => raiz.render(<OrbeVoz fase="ouvindo" nivel={0.1} parado={false} mudo />));
    expect(orbe.dataset.mudo).toBe("true");
    expect(orbe.style.getPropertyValue("--forca")).toBe("0.000");
    act(() => raiz.render(<OrbeVoz fase="falando" nivel={0.1} parado mudo={false} />));
    expect(orbe.style.getPropertyValue("--forca")).toBe("0.000");
  });
});

describe("esfera líquida", () => {
  it("sem WebGL cai na esfera em CSS", async () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext;
    act(() => raiz.render(<OrbeLiquida fase="ouvindo" nivel={0} parado={false} mudo={false} />));
    expect(caixa.querySelector("canvas")).not.toBeNull();
    await act(async () => {
      await new Promise((resolver) => window.requestAnimationFrame(() => resolver(null)));
    });
    expect(caixa.querySelector("canvas")).toBeNull();
    expect((caixa.firstElementChild as HTMLElement).dataset.fase).toBe("ouvindo");
  });

  it("com movimento desligado nem tenta o WebGL", () => {
    act(() => raiz.render(<OrbeLiquida fase="falando" nivel={0.2} parado mudo={false} />));
    expect(caixa.querySelector("canvas")).toBeNull();
  });
});

describe("ícones animados de estudo", () => {
  it("toda ferramenta tem ícone próprio, sem texto e escondido do leitor de tela", () => {
    act(() => raiz.render(<>{FERRAMENTAS.map((item) => <IconeEstudo key={item.id} ferramenta={item.id} ativo />)}</>));
    const icones = [...caixa.querySelectorAll("svg.ie")];
    expect(icones).toHaveLength(FERRAMENTAS.length);
    for (const icone of icones) {
      expect(icone.getAttribute("aria-hidden")).toBe("true");
      expect(icone.childElementCount).toBeGreaterThan(1);
      expect(icone.getAttribute("data-ativo")).toBe("true");
    }
  });
});
