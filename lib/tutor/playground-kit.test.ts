import { JSDOM } from "jsdom";
import { afterEach, describe, expect, it } from "vitest";
import { limparPlayground } from "./artefato";
import { encaixarPlayground, KIT_PLAYGROUND } from "./playground-document";
import { PROMPT_ESCRITA } from "./prompts";

// Roda o documento inteiro do quadro num navegador de mentira, como o iframe faria.
const abertos: JSDOM[] = [];
function abrir(html: string, antes?: (janela: Window) => void) {
  const dom = new JSDOM(encaixarPlayground(html), {
    runScripts: "dangerously",
    pretendToBeVisual: true,
    beforeParse: antes ? (janela) => antes(janela as unknown as Window) : undefined,
  });
  abertos.push(dom);
  return dom.window;
}

afterEach(() => {
  while (abertos.length) abertos.pop()!.window.close();
});

describe("kit do playground (window.Yoka)", () => {
  it("é pequeno e não usa innerHTML, eval nem Function", () => {
    expect(KIT_PLAYGROUND.length).toBeLessThan(10_000);
    expect(KIT_PLAYGROUND).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\b|new Function|Function\(/);
    expect(KIT_PLAYGROUND).not.toMatch(/gradient|shadow/i);
  });

  it("vem antes do HTML do modelo, dentro do mesmo documento com CSP", () => {
    const pagina = encaixarPlayground("<p id=m>Modelo</p>");
    expect(pagina.indexOf("Content-Security-Policy")).toBeLessThan(pagina.indexOf("window.Yoka"));
    expect(pagina.indexOf("window.Yoka")).toBeLessThan(pagina.indexOf("<p id=m>"));
  });

  it("plano desenha quadriculado, eixos com seta, números e rótulos", () => {
    const w = abrir(
      "<div id=g></div><script>window.p=Yoka.plano('#g',{xmin:-5,xmax:5,ymin:-4,ymax:6,rotuloX:'t (s)',rotuloY:'v (m/s)'});</script>",
    );
    const svg = w.document.querySelector("#g svg.yoka-plano")!;
    expect(svg).toBeTruthy();
    expect(svg.getAttribute("viewBox")).toMatch(/^0 0 480 \d+$/);
    expect(svg.getAttribute("role")).toBe("img");
    const textos = [...svg.querySelectorAll("text")].map((t) => t.textContent);
    for (const n of ["1", "2", "3", "4", "5", "−1", "−5", "6", "−4", "0", "t (s)", "v (m/s)"]) expect(textos).toContain(n);
    // Quadriculado: 11 verticais (-5..5) + 11 horizontais (-4..6).
    const grade = svg.querySelector("g")!;
    expect(grade.querySelectorAll("line").length).toBe(22);
    // Duas setas nos eixos.
    expect(svg.querySelectorAll("path").length).toBe(2);
    expect(svg.innerHTML).not.toContain("script");
  });

  it("cada quadrado tem o mesmo tamanho na tela, mesmo com passos diferentes nos eixos", () => {
    const w = abrir("<div id=g></div><script>window.p=Yoka.plano('#g',{xmin:0,xmax:10,ymin:0,ymax:100});</script>");
    const p = (w as unknown as { p: { xPara(x: number): number; yPara(y: number): number } }).p;
    const textos = [...w.document.querySelectorAll("text")].map((t) => t.textContent);
    expect(textos).toContain("10");
    expect(textos).toContain("100");
    const largura = p.xPara(1) - p.xPara(0);
    const passoY = 10;
    expect(Math.abs(p.yPara(0) - p.yPara(passoY))).toBeCloseTo(largura, 5);
  });

  it("curva desenha um caminho, ponto mostra coordenadas, limpar mantém a grade", () => {
    const w = abrir(
      "<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-2,xmax:6,ymin:-2,ymax:6});" +
        "p.curva(function(x){return x*x-4*x+3},{rotulo:'y = '+Yoka.polinomio([1,-4,3])});" +
        "p.curva(function(x){return x},{rotulo:'y = x'});p.ponto(2,-1,{rotulo:'V'});p.linha(0,0,2,2,{tracejada:true});p.texto(4,5,'nota');window.p=p;</script>",
    );
    const svg = w.document.querySelector("svg.yoka-plano")!;
    const caminhos = [...svg.querySelectorAll("g[clip-path] path")];
    expect(caminhos).toHaveLength(2);
    expect(caminhos[0]!.getAttribute("d")).toMatch(/^M[\d.]+ -?[\d.]+(L[\d.]+ -?[\d.]+){100,}$/);
    expect(caminhos[0]!.getAttribute("stroke")).toBe("#ec4899");
    const textos = [...svg.querySelectorAll("text")].map((t) => t.textContent);
    expect(textos).toContain("V (2; −1)");
    expect(textos).toContain("y = x² − 4x + 3");
    expect(textos).toContain("y = x");
    expect(textos).toContain("nota");
    const linhasAntes = svg.querySelectorAll("line").length;
    (w as unknown as { p: { limpar(): void } }).p.limpar();
    expect(svg.querySelectorAll("g[clip-path] path")).toHaveLength(0);
    expect([...svg.querySelectorAll("text")].map((t) => t.textContent)).not.toContain("V (2; −1)");
    expect(svg.querySelectorAll("line").length).toBeLessThan(linhasAntes);
    expect([...svg.querySelectorAll("text")].map((t) => t.textContent)).toContain("5");
  });

  it("controle mostra nome, valor, unidade e faixa, e avisa a mudança", () => {
    const w = abrir(
      "<div id=c></div><script>window.vistos=[];window.c=Yoka.controle('#c',{nome:'Temperatura',min:0,max:100,passo:0.5,valor:20,unidade:'°C',aoMudar:function(v){vistos.push(v)}});</script>",
    );
    const doc = w.document;
    const entrada = doc.querySelector<HTMLInputElement>("input[type=range]")!;
    const rotulo = doc.querySelector("label")!;
    expect(rotulo.getAttribute("for")).toBe(entrada.id);
    expect(rotulo.textContent).toBe("Temperatura: 20 °C");
    expect(doc.querySelector(".yoka-faixa")!.textContent).toBe("0 °C100 °C");
    entrada.value = "37.5";
    entrada.dispatchEvent(new w.Event("input", { bubbles: true }));
    expect(rotulo.textContent).toBe("Temperatura: 37,5 °C");
    expect(entrada.getAttribute("aria-valuetext")).toBe("37,5 °C");
    const estado = w as unknown as { vistos: number[]; c: { valor(): number; definir(v: number): void } };
    expect(estado.vistos).toEqual([37.5]);
    estado.c.definir(10);
    expect(estado.c.valor()).toBe(10);
    expect(rotulo.textContent).toBe("Temperatura: 10 °C");
    expect(estado.vistos).toEqual([37.5, 10]);
  });

  it("leitura é aria-live e botão é botão de verdade", () => {
    const w = abrir(
      "<p id=f></p><div id=b></div><script>var l=Yoka.leitura('#f');Yoka.botao('#b','Recomeçar',function(){l.dizer('Voltou ao começo.')});l.dizer('Com a = 1, abre para cima.');</script>",
    );
    const frase = w.document.getElementById("f")!;
    expect(frase.getAttribute("aria-live")).toBe("polite");
    expect(frase.textContent).toBe("Com a = 1, abre para cima.");
    const botao = w.document.querySelector("button")!;
    expect(botao.type).toBe("button");
    expect(botao.textContent).toBe("Recomeçar");
    botao.click();
    expect(frase.textContent).toBe("Voltou ao começo.");
  });

  it("texto com marca vira texto, nunca HTML", () => {
    const w = abrir(
      "<div id=g></div><p id=f></p><script>var p=Yoka.plano('#g',{xmin:0,xmax:4,ymin:0,ymax:4});p.texto(1,1,'<img src=x onerror=alert(1)>');Yoka.leitura('#f').dizer('<b>oi</b>');</script>",
    );
    expect(w.document.querySelector("img")).toBeNull();
    expect(w.document.querySelector("b")).toBeNull();
    expect(w.document.getElementById("f")!.textContent).toBe("<b>oi</b>");
  });

  it("o exemplo de parábola do prompt roda com o kit: curva, vértice, raízes, Δ e recomeçar", () => {
    const linha = PROMPT_ESCRITA.split("\n").find((texto) => texto.startsWith('{"title":"Parábola'))!;
    const exemplo = limparPlayground(JSON.parse(linha) as { title: string; html: string })!;
    expect(exemplo).toBeTruthy();
    const w = abrir(exemplo.html);
    const doc = w.document;
    const textos = () => [...doc.querySelectorAll("svg text")].map((t) => t.textContent);
    // y = x² − 2x − 3: vértice (1; −4), raízes −1 e 3, corte em y (0; −3).
    expect(textos()).toContain("y = x² − 2x − 3");
    expect(textos()).toContain("V (1; −4)");
    expect(textos()).toContain("x₁ (−1; 0)");
    expect(textos()).toContain("x₂ (3; 0)");
    expect(textos()).toContain("corte no eixo y (0; −3)");
    for (const n of ["1", "2", "3", "−6", "8", "0", "x", "y"]) expect(textos()).toContain(n);
    const frase = doc.getElementById("f")!;
    expect(frase.getAttribute("aria-live")).toBe("polite");
    expect(frase.textContent).toContain("Δ = b² − 4ac = 4 − (−12) = 16.");
    expect(frase.textContent).toContain("duas raízes reais");
    const controles = [...doc.querySelectorAll<HTMLInputElement>("input[type=range]")];
    expect(controles).toHaveLength(3);
    expect(doc.querySelector("label")!.textContent).toBe("a (multiplica x²): 1");
    // c = 1: Δ = 4 − 4 = 0, uma raiz só.
    controles[2]!.value = "1";
    controles[2]!.dispatchEvent(new w.Event("input", { bubbles: true }));
    expect(frase.textContent).toContain("Δ = 0: uma raiz só");
    expect(textos()).not.toContain("x₂ (3; 0)");
    // O roteiro anda quando a pessoa faz o passo: Δ = 0 conclui o primeiro.
    const roteiro = [...doc.querySelectorAll("ol.yoka-passos li")];
    expect(roteiro.map((li) => li.className)).toEqual(["feito", "agora"]);
    controles[0]!.value = "-1";
    controles[0]!.dispatchEvent(new w.Event("input", { bubbles: true }));
    expect(roteiro.map((li) => li.className)).toEqual(["feito", "feito"]);
    doc.querySelector("button")!.click();
    expect(controles.map((c) => c.value)).toEqual(["1", "-2", "-3"]);
    expect(frase.textContent).toContain("= 16.");
  });

  it("controle deslizante próprio: trilho, parte cheia, valor em chip que pula ao mudar", async () => {
    const w = abrir("<div id=c></div><script>window.c=Yoka.controle('#c',{nome:'Massa',min:0,max:10,passo:1,valor:5,unidade:'kg'});</script>");
    const doc = w.document;
    const trilho = doc.querySelector(".yoka-controle .yoka-trilho")!;
    expect(trilho).toBeTruthy();
    const cheio = trilho.querySelector<HTMLElement>(".yoka-cheio")!;
    const entrada = trilho.querySelector<HTMLInputElement>("input[type=range]")!;
    expect(cheio.nextElementSibling).toBe(entrada);
    const largura = () => cheio.getAttribute("style") ?? "";
    const antes = largura();
    expect(antes).toContain("calc(");
    const chip = doc.querySelector("label output")!;
    expect(chip.classList.contains("yoka-pulo")).toBe(false);
    entrada.value = "10";
    entrada.dispatchEvent(new w.Event("input", { bubbles: true }));
    expect(largura()).not.toBe(antes);
    expect(largura()).toContain("100%");
    expect(chip.textContent).toBe("10 kg");
    expect(chip.classList.contains("yoka-pulo")).toBe(true);
    await new Promise((resolver) => setTimeout(resolver, 260));
    expect(chip.classList.contains("yoka-pulo")).toBe(false);
    // O estilo do trilho vem do kit, sem degradê e sem sombra.
    const pagina = encaixarPlayground("");
    for (const trecho of ["::-webkit-slider-thumb", "::-moz-range-thumb", ".yoka-cheio{", ":focus-visible::-webkit-slider-thumb{outline:2px solid"]) {
      expect(pagina).toContain(trecho);
    }
    expect(pagina).not.toMatch(/gradient\(|box-shadow:(?!none)/i);
  });

  it("passos mostra o roteiro numerado e marca o passo atual", () => {
    const w = abrir("<div id=r></div><script>window.g=Yoka.passos('#r',['Aumente a massa.','Observe a aceleração.','Compare com a força.'],{botao:true});</script>");
    const doc = w.document;
    const itens = [...doc.querySelectorAll("ol.yoka-passos li")];
    expect(itens.map((li) => li.textContent)).toEqual(["Aumente a massa.", "Observe a aceleração.", "Compare com a força."]);
    const atual = () => itens.findIndex((li) => li.getAttribute("aria-current") === "step");
    expect(atual()).toBe(0);
    expect(itens[0]!.className).toBe("agora");
    const g = (w as unknown as { g: { ir(i: number): number; proximo(): number; atual(): number } }).g;
    expect(g.proximo()).toBe(1);
    expect(itens.map((li) => li.className)).toEqual(["feito", "agora", ""]);
    // Depois do último passo, todos ficam feitos e nenhum é o atual.
    expect(g.ir(99)).toBe(3);
    expect(itens.map((li) => li.className)).toEqual(["feito", "feito", "feito"]);
    expect(atual()).toBe(-1);
    expect(g.ir(-3)).toBe(0);
    const botao = doc.querySelector<HTMLButtonElement>("#r button")!;
    expect(botao.textContent).toBe("Próximo passo");
    expect(botao.className).toBe("secundario");
    botao.click();
    expect(g.atual()).toBe(1);
    expect(atual()).toBe(1);
    const texto = abrir("<div id=r></div><script>Yoka.passos('#r',['<b>x</b>']);</script>").document;
    expect(texto.querySelector("li b")).toBeNull();
  });

  it("curva e ponto deslizam do desenho anterior ao novo e terminam no lugar certo", async () => {
    const w = abrir(
      "<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-4,xmax:4,ymin:-4,ymax:4});window.a=1;" +
        "window.ver=function(){p.limpar();p.curva(function(x){return a*x});p.ponto(1,a,{rotulo:'P'});};ver();window.p=p;</script>",
    );
    const doc = w.document;
    const caminho = () => doc.querySelector("g[clip-path] path")!.getAttribute("d")!;
    const inicial = caminho();
    const estado = w as unknown as { a: number; ver(): void; p: { yPara(y: number): number } };
    estado.a = 2;
    estado.ver();
    // Logo depois da mudança, o traço ainda está no desenho anterior (t = 0).
    expect(caminho()).toBe(inicial);
    const marca = () => doc.querySelector("svg.yoka-plano circle")!.parentElement!;
    expect(marca().getAttribute("transform")).toMatch(/^translate\(0 [\d.]+\)$/);
    await new Promise((resolver) => setTimeout(resolver, 450));
    const final = abrir("<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-4,xmax:4,ymin:-4,ymax:4});p.curva(function(x){return 2*x});</script>")
      .document.querySelector("g[clip-path] path")!.getAttribute("d");
    expect(caminho()).toBe(final);
    expect(marca().getAttribute("transform")).toBe("translate(0 0)");
    expect(doc.querySelector("circle")!.getAttribute("cy")).toBe(String(estado.p.yPara(2)));
  });

  it("com prefers-reduced-motion, a troca é imediata", () => {
    const w = abrir(
      "<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-4,xmax:4,ymin:-4,ymax:4});window.a=1;" +
        "window.ver=function(){p.limpar();p.curva(function(x){return a*x});p.ponto(1,a,{rotulo:'P'});};ver();</script>",
      (janela) => {
        (janela as unknown as { matchMedia: (q: string) => { matches: boolean } }).matchMedia = (consulta) => ({ matches: consulta.includes("reduce") });
      },
    );
    const doc = w.document;
    const final = abrir("<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-4,xmax:4,ymin:-4,ymax:4});p.curva(function(x){return 3*x});</script>")
      .document.querySelector("g[clip-path] path")!.getAttribute("d");
    const estado = w as unknown as { a: number; ver(): void };
    estado.a = 3;
    estado.ver();
    expect(doc.querySelector("g[clip-path] path")!.getAttribute("d")).toBe(final);
    expect(doc.querySelector("svg.yoka-plano circle")!.parentElement!.getAttribute("transform")).toBe("translate(0 0)");
  });

  it("a primeira curva se desenha com o traço quando o navegador mede o caminho", async () => {
    const w = abrir(
      "<div id=g></div><script>var p=Yoka.plano('#g',{xmin:-4,xmax:4,ymin:-4,ymax:4});window.e=p.curva(function(x){return x});window.t=p.curva(function(x){return -x},{tracejada:true});</script>",
      (janela) => {
        const prototipo = (janela as unknown as { SVGElement: { prototype: Record<string, unknown> } }).SVGElement.prototype;
        prototipo.getTotalLength = () => 300;
      },
    );
    const estado = w as unknown as { e: SVGPathElement; t: SVGPathElement };
    expect(estado.e.style.strokeDasharray).toBe("301");
    expect(Number(estado.e.style.strokeDashoffset)).toBeGreaterThan(290);
    expect(estado.t.style.strokeDasharray).toBe("");
    await new Promise((resolver) => setTimeout(resolver, 900));
    expect(Number(estado.e.style.strokeDashoffset)).toBe(0);
  });

  it("num e polinomio escrevem em pt-BR", () => {
    const w = abrir("<script>window.r=[Yoka.num(2.5),Yoka.num(-0.333333),Yoka.num(-0),Yoka.polinomio([1,-7,10]),Yoka.polinomio([-1,0,4]),Yoka.polinomio([0,2,-1]),Yoka.polinomio([0,0,0])];</script>");
    expect((w as unknown as { r: string[] }).r).toEqual(["2,5", "−0,33", "0", "x² − 7x + 10", "−x² + 4", "2x − 1", "0"]);
  });
  it("rótulos de pontos próximos não se sobrepõem", () => {
    const w = abrir(
      '<div id="g"></div><script>var p=Yoka.plano("#g",{xmin:-6,xmax:6,ymin:-6,ymax:8});p.curva(function(x){return x*x-2*x-3;});p.ponto(-1,0,{rotulo:"x₁"});p.ponto(3,0,{rotulo:"x₂"});p.ponto(0,-3,{rotulo:"corte"});p.ponto(1,-4,{rotulo:"V"});</script>',
    ) as unknown as Window & typeof globalThis;
    const textos = [...w.document.querySelectorAll("svg.yoka-plano text")].filter((t) => (t.textContent ?? "").includes("("));
    expect(textos).toHaveLength(4);
    // Caixa aproximada de cada rótulo, como o kit calcula.
    const caixas = textos.map((t) => {
      const x = Number(t.getAttribute("x"));
      const y = Number(t.getAttribute("y"));
      const largura = (t.textContent ?? "").length * 7.2 + 4;
      const esquerda = t.getAttribute("text-anchor") === "end" ? x - largura : x;
      return { l: esquerda, r: esquerda + largura, t: y - 12, b: y + 3 };
    });
    for (let a = 0; a < caixas.length; a++) {
      for (let b = a + 1; b < caixas.length; b++) {
        const A = caixas[a]!;
        const B = caixas[b]!;
        expect(A.l < B.r && A.r > B.l && A.t < B.b && A.b > B.t, `${textos[a]!.textContent} x ${textos[b]!.textContent}`).toBe(false);
      }
    }
  });
});
