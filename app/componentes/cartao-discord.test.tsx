import { renderToStaticMarkup } from "react-dom/server";
import { toComponentEmbed } from "discord-component-embed";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CartaoDiscord, CartaoYoka } from "./cartao-discord";

describe("card do Discord", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("passa nas regras do Discord, com logo, nome e os dois botões", () => {
    const json = JSON.stringify(toComponentEmbed(<CartaoYoka base="https://yoka.exemplo" />));
    expect(json).toContain("https://yoka.exemplo/yoka-logo.png");
    expect(json).toContain("# Yoka");
    expect(json).toContain("https://yoka.exemplo/entrar");
    expect(json).toContain("Abrir chat");
  });

  it("sai no HTML como o script que o Discord lê", () => {
    vi.stubEnv("AUTH_URL", "https://yoka.exemplo/");
    const html = renderToStaticMarkup(<CartaoDiscord />);
    expect(html).toContain('id="discord:component-embed"');
    expect(html).toContain('type="application/vnd.discord.component-embed+json"');
    expect(html).toContain("https://yoka.exemplo/entrar");
  });

  it("sem AUTH_URL válida, não sai nada (fica o preview comum)", () => {
    vi.stubEnv("AUTH_URL", "não é url");
    vi.stubEnv("NEXTAUTH_URL", "");
    expect(renderToStaticMarkup(<CartaoDiscord />)).toBe("");
  });
});
