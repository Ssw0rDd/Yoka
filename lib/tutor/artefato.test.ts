import { describe, expect, it } from "vitest";
import {
  figuraComoImagem,
  limparFigura,
  limparPlayground,
  limparSvg,
  prepararPlayground,
  recusaDoPlayground,
  recusaDoSvg,
  svgComoImagem,
  tituloDoSvg,
  TETO_PLAYGROUND,
} from "./artefato";

describe("artefato da aula", () => {
  it("aceita um exemplo curto e descarta rede ou excesso", () => {
    expect(limparPlayground({ title: "Soma", html: "<p>2</p>" })).toEqual({ title: "Soma", html: "<p>2</p>" });
    expect(limparPlayground({ title: "", html: "<p>oi</p>" })?.title).toBe("Exemplo");
    expect(limparPlayground({ html: '<script src="https://cdn.example/x.js"></script>' })).toBeNull();
    expect(limparPlayground({ html: '<iframe src="https://evil.example"></iframe>' })).toBeNull();
    expect(limparPlayground({ html: '<a href="javascript:alert(1)">x</a>' })).toBeNull();
    expect(limparPlayground({ html: '<meta name="x" http-equiv="refresh" content="0;/api/conta">' })).toBeNull();
    expect(limparPlayground({ html: '<style>@import "/api/conta";</style>' })).toBeNull();
    expect(limparPlayground({ html: "x".repeat(TETO_PLAYGROUND + 1) })).toBeNull();
    expect(limparPlayground({ html: "<script>localStorage.setItem('k',1)</script>" })).toBeNull();
    expect(limparPlayground({ html: "<script>document.cookie='a=1'</script>" })).toBeNull();
    expect(limparPlayground({ html: "<script>window.top.location='x'</script>" })).toBeNull();
    expect(limparPlayground(null)).toBeNull();
    expect(recusaDoPlayground(null)).toBe("vazio");
    expect(recusaDoPlayground({ html: "x".repeat(TETO_PLAYGROUND + 1) })).toBe("teto");
    expect(recusaDoPlayground({ html: '<a href="https://x">x</a>' })).toBe("rede");
    // WebRTC escapa do connect-src: o endereço do STUN vaza dados na consulta DNS.
    expect(recusaDoPlayground({ html: '<script>new RTCPeerConnection({iceServers:[{urls:"stun:x.y"}]})</script>' })).toBe("rede");
    expect(recusaDoPlayground({ html: '<script>const s = "turn:" + dados;</script>' })).toBe("rede");
    expect(recusaDoPlayground({ html: "<p>Atordoado: a palavra stunning não é rede.</p>" })).toBeNull();
    expect(recusaDoPlayground({ html: "<p>ok</p>" })).toBeNull();
    expect(limparPlayground({
      title: "Gás",
      html: "<p id=n>4</p><input type=range min=0 max=8 value=4 id=r><script>document.getElementById('r').oninput=function(){document.getElementById('n').textContent=this.value}</script>",
    })).not.toBeNull();
  });

  it("o teto do playground cabe um exemplo bem acabado", () => {
    expect(TETO_PLAYGROUND).toBe(12_000);
    expect(limparPlayground({ html: `<p>${"a".repeat(11_000)}</p>` })).not.toBeNull();
  });

  it("aceita um svg e recusa script", () => {
    expect(limparFigura("<svg><circle r='4'/></svg>")).toBe("<svg><circle r='4'/></svg>");
    expect(limparFigura("<svg><script>alert(1)</script></svg>")).toBeNull();
    expect(limparFigura('<svg><rect onclick="alert(1)"/></svg>')).toBeNull();
    expect(limparFigura("<div></div>")).toBeNull();
  });

  it("desenho aceita forma, seta interna, texto e animação curta", () => {
    const seta = '<svg viewBox="0 0 200 80" xmlns="http://www.w3.org/2000/svg"><title>Seta da força</title><defs><marker id="p" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="#EC4899"/></marker></defs><line x1="10" y1="40" x2="180" y2="40" stroke="#7C3AED" stroke-width="3" marker-end="url(#p)"/><text x="10" y="70" fill="#a3a3a3">Data: 1789</text></svg>';
    expect(limparSvg(seta)).toBe(seta);
    const animado = '<svg viewBox="0 0 100 100"><style>.p{fill:#7C3AED}</style><circle class="p" cx="50" cy="50" r="10"><animate attributeName="r" values="10;20;10" dur="2s" repeatCount="3"/></circle><g><animateTransform attributeName="transform" type="rotate" from="0 50 50" to="360 50 50" dur="4s"/></g><use href="#x"/></svg>';
    expect(limparSvg(animado)).toBe(animado);
    expect(tituloDoSvg(seta)).toBe("Seta da força");
  });

  it("desenho recusa script, evento, endereço externo, foreignObject e entidade disfarçada", () => {
    expect(recusaDoSvg("<svg><script>alert(1)</script></svg>")).toBe("marca");
    expect(recusaDoSvg("<svg><foreignObject><div/></foreignObject></svg>")).toBe("marca");
    expect(recusaDoSvg('<svg><image href="x.png"/></svg>')).toBe("marca");
    expect(recusaDoSvg('<svg><circle onload="alert(1)"/></svg>')).toBe("evento");
    expect(recusaDoSvg('<svg><use href="https://evil.example/a.svg#x"/></svg>')).toBe("endereco");
    expect(recusaDoSvg('<svg><use xlink:href="data:image/svg+xml,abc"/></svg>')).toBe("endereco");
    expect(recusaDoSvg('<svg><rect fill="url(https://x/y)"/></svg>')).toBe("endereco");
    expect(recusaDoSvg('<svg><rect style="fill:url(/api/conta)"/></svg>')).toBe("endereco");
    expect(recusaDoSvg("<svg><style>@import 'x.css';</style></svg>")).toBe("estilo");
    expect(recusaDoSvg('<svg><a href="javascript:alert(1)"><text>x</text></a></svg>')).toBe("marca");
    expect(recusaDoSvg('<svg><use href="h&#116;tps://evil.example/a"/></svg>')).toBe("endereco");
    expect(recusaDoSvg('<svg><use href="&#x6a;avascript:alert(1)"/></svg>')).toBe("endereco");
    expect(recusaDoSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg></svg>')).toBe("forma");
    expect(recusaDoSvg('<svg><!ENTITY x "y"></svg>')).toBe("marca");
    expect(recusaDoSvg('<svg xmlns="http://evil.example/ns"></svg>')).toBe("endereco");
    expect(recusaDoSvg(`<svg>${"a".repeat(12_001)}</svg>`)).toBe("teto");
    expect(recusaDoSvg("")).toBe("vazio");
  });

  it("entrega HTML interativo só para um iframe opaco e sem acesso à rede", () => {
    const quadro = prepararPlayground({
      title: "Gás",
      html: "<input type=range><script>document.querySelector('input').oninput = () => {}</script>",
    });

    expect(quadro?.sandbox).toBe("allow-scripts");
    expect(quadro?.srcDoc).toContain("<script>document.querySelector('input').oninput");
    expect(quadro?.srcDoc).toContain("default-src 'none'");
    expect(quadro?.srcDoc).toContain("connect-src 'none'");
    expect(quadro?.srcDoc).toContain("form-action 'none'");
    expect(quadro?.srcDoc).not.toContain("allow-same-origin");
    expect(prepararPlayground({ title: "Risco", html: "<script>fetch('/api/chats')</script>" })).toBeNull();
  });

  it("entrega figura como imagem isolada, com namespace para o navegador desenhar", () => {
    // Num data: URL o SVG é XML: sem xmlns a imagem fica em branco. O namespace é acrescentado aqui.
    expect(figuraComoImagem("<svg><circle r='4'/></svg>")).toBe(
      `data:image/svg+xml;charset=utf-8,${encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\"><circle r='4'/></svg>")}`,
    );
    expect(svgComoImagem('<svg xmlns="http://www.w3.org/2000/svg"><use xlink:href="#a"/></svg>')).toContain(
      encodeURIComponent('xmlns:xlink="http://www.w3.org/1999/xlink"'),
    );
    expect(figuraComoImagem("<svg><script>alert(1)</script></svg>")).toBeNull();
  });
});
