// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatPublico } from "@/lib/diario/diario";
import { perfilVazio } from "@/lib/diario/perfil";
import { memoriaVazia, type Cartao, type NoMapa } from "@/lib/tutor/types";
import type { Ferramenta } from "@/app/ui/ferramentas";
import type { PainelProps } from "../contrato";

const respostaCartao = vi.fn();
const adicionarNo = vi.fn();
vi.mock("@/lib/cliente/api", async (original) => {
  const real = await original<typeof import("@/lib/cliente/api")>();
  return {
    ...real,
    api: {
      ...real.api,
      responderCartao: (...args: unknown[]) => respostaCartao(...args),
      adicionarNo: (...args: unknown[]) => adicionarNo(...args),
    },
  };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {} }) }));

import { AbaCartoes } from "./cartoes";
import { AbaMapa } from "./mapa";
import { PainelEstudo, contadoresDoPainel } from "./painel";
import { fontesDoChat } from "./fontes";
import { ultimoResumo } from "./resumo";

function chatBase(extra: Partial<ChatPublico> = {}): ChatPublico {
  return {
    id: "c1",
    title: "Fotossíntese",
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    memory: memoriaVazia(),
    mindMap: [],
    messages: [],
    provas: [],
    desafios: [],
    cartoes: [],
    desenhos: {},
    salasDesafio: [],
    ...extra,
  };
}

const plano = { id: "tutor" as const, nome: "Tutor", restantes: 10, voz: true, emailSemanal: true };
const atividade = { indicador: "barras" as const, movimento: "sem" as const };

function props(chat: ChatPublico, extra: Partial<PainelProps> = {}): PainelProps {
  return {
    chat,
    perfil: perfilVazio(),
    plano,
    atividade,
    ocupado: false,
    executar: async () => true,
    aplicarChat: () => {},
    perguntar: () => {},
    aba: "resumo",
    mudarAba: () => {},
    fechar: () => {},
    ...extra,
  };
}

const ontem = new Date(Date.now() - 86_400_000).toISOString();
const cartao = (id: string, extra: Partial<Cartao> = {}): Cartao => ({ id, frente: `Frente ${id}`, verso: `Verso ${id}`, caixa: 1, proxima: ontem, ...extra });

describe("painel de estudo", () => {
  let raiz: Root;
  let recipiente: HTMLDivElement;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("ResizeObserver", class {
      constructor(private chamar: (entradas: { contentRect: { width: number; height: number } }[]) => void) {}
      observe() { this.chamar([{ contentRect: { width: 420, height: 360 } }]); }
      disconnect() {}
    });
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
    recipiente = document.createElement("div");
    document.body.append(recipiente);
    raiz = createRoot(recipiente);
    respostaCartao.mockReset();
    adicionarNo.mockReset();
  });

  afterEach(async () => {
    await act(async () => raiz.unmount());
    recipiente.remove();
    vi.unstubAllGlobals();
  });

  it("troca de aba por clique e por setas, mantendo um só tab focável", async () => {
    const chat = chatBase({ cartoes: [cartao("k1"), cartao("k2")] });
    function Teste() {
      const [aba, setAba] = useState<Ferramenta>("resumo");
      return <PainelEstudo {...props(chat, { aba, mudarAba: setAba })} />;
    }
    await act(async () => raiz.render(<Teste />));
    const tab = (id: string) => recipiente.querySelector<HTMLButtonElement>(`#aba-${id}`)!;
    expect(tab("resumo").getAttribute("aria-selected")).toBe("true");
    expect(recipiente.querySelectorAll('[role="tab"][tabindex="0"]')).toHaveLength(1);
    expect(tab("cartoes").textContent).toContain("2");

    await act(async () => tab("fontes").click());
    expect(tab("fontes").getAttribute("aria-selected")).toBe("true");
    expect(recipiente.querySelector('[role="tabpanel"]')?.getAttribute("aria-labelledby")).toBe("aba-fontes");
    expect(recipiente.textContent).toContain("Nenhuma fonte ainda");

    tab("fontes").focus();
    await act(async () => tab("fontes").dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    expect(tab("mapa").getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tab("mapa"));
    await act(async () => tab("mapa").dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })));
    expect(tab("desafio").getAttribute("aria-selected")).toBe("true");
  });

  it("Esc fecha o painel", async () => {
    const fechar = vi.fn();
    await act(async () => raiz.render(<PainelEstudo {...props(chatBase(), { fechar })} />));
    const tab = recipiente.querySelector<HTMLButtonElement>("#aba-resumo")!;
    await act(async () => tab.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(fechar).toHaveBeenCalledTimes(1);
  });

  it("cartão vira com Espaço e responde com 2", async () => {
    const aplicarChat = vi.fn();
    const chat = chatBase({ cartoes: [cartao("k1")] });
    const depois = chatBase({ cartoes: [cartao("k1", { caixa: 2, proxima: new Date(Date.now() + 86_400_000).toISOString() })] });
    respostaCartao.mockResolvedValue({ chat: depois });
    await act(async () => raiz.render(<AbaCartoes {...props(chat, { aplicarChat })} />));
    const botao = recipiente.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
    expect(botao.getAttribute("aria-pressed")).toBe("false");
    expect(recipiente.textContent).toContain("Frente k1");

    await act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "2", bubbles: true })));
    expect(respostaCartao).not.toHaveBeenCalled();

    await act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })));
    expect(botao.getAttribute("aria-pressed")).toBe("true");

    await act(async () => document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "2", bubbles: true })));
    expect(respostaCartao).toHaveBeenCalledWith("c1", "k1", "acertei");
    expect(aplicarChat).toHaveBeenCalledWith(depois);
  });

  it("atalhos dos cartões não roubam teclas de campos de texto", async () => {
    await act(async () => raiz.render(<AbaCartoes {...props(chatBase({ cartoes: [cartao("k1")] }))} />));
    const campo = document.createElement("input");
    document.body.append(campo);
    await act(async () => campo.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })));
    expect(recipiente.querySelector("button[aria-pressed]")?.getAttribute("aria-pressed")).toBe("false");
    campo.remove();
  });

  it("sem cartão vencido mostra a festa e quando volta", async () => {
    const amanha = new Date(Date.now() + 86_400_000 + 3_600_000).toISOString();
    await act(async () => raiz.render(<AbaCartoes {...props(chatBase({ cartoes: [cartao("k1", { proxima: amanha, caixa: 3 })] }))} />));
    expect(recipiente.textContent).toContain("Tudo limpo por hoje!");
    expect(recipiente.textContent).toContain("amanhã");
  });

  it("nó do mapa abre ações; remover só aparece em ramo manual", async () => {
    const perguntar = vi.fn();
    const nos: NoMapa[] = [
      { id: "raiz", title: "Fotossíntese", parentId: null, mastery: "novo" },
      { id: "luz", title: "Luz", parentId: "raiz", mastery: "estudando" },
      { id: "meu", title: "Minha dúvida", parentId: "raiz", mastery: "novo", manual: true },
    ];
    await act(async () => raiz.render(<AbaMapa {...props(chatBase({ mindMap: nos }), { perguntar })} />));
    const no = (id: string) => recipiente.querySelector<SVGGElement>(`[data-no="${id}"]`)!;

    no("luz").focus();
    await act(async () => no("luz").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    const balao = recipiente.querySelector('[role="dialog"]')!;
    expect(balao.getAttribute("aria-label")).toBe("Ações para Luz");
    expect(balao.textContent).toContain("Estudando");
    expect(balao.textContent).not.toContain("Remover ramo");

    const explicar = [...balao.querySelectorAll("button")].find((botao) => botao.textContent?.includes("Explicar no chat"))!;
    await act(async () => explicar.click());
    expect(perguntar).toHaveBeenCalledWith("Explique melhor este ponto: Luz");
    expect(recipiente.querySelector('[role="dialog"]')).toBeNull();

    no("meu").focus();
    await act(async () => no("meu").dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })));
    expect(recipiente.querySelector('[role="dialog"]')?.textContent).toContain("Remover ramo");
  });

  it("adiciona subtópico pelo balão", async () => {
    const aplicarChat = vi.fn();
    const nos: NoMapa[] = [{ id: "raiz", title: "Fotossíntese", parentId: null, mastery: "novo" }];
    adicionarNo.mockResolvedValue({ chat: chatBase({ mindMap: nos }) });
    await act(async () => raiz.render(<AbaMapa {...props(chatBase({ mindMap: nos }), { aplicarChat })} />));
    const no = recipiente.querySelector<SVGGElement>('[data-no="raiz"]')!;
    await act(async () => no.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })));
    const campo = recipiente.querySelector<HTMLInputElement>('[role="dialog"] input')!;
    const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => {
      definir.call(campo, "Clorofila");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => campo.form!.requestSubmit());
    expect(adicionarNo).toHaveBeenCalledWith("c1", "Clorofila", "raiz");
    expect(aplicarChat).toHaveBeenCalled();
  });
});

describe("dados do painel", () => {
  it("conta cartões vencidos e provas sem entrega", () => {
    const chat = chatBase({
      cartoes: [cartao("a"), cartao("b", { proxima: new Date(Date.now() + 9e8).toISOString() })],
      provas: [
        { id: "p1", createdAt: ontem, items: [], respostas: null, resultados: null, score: null, praise: "", critique: "" },
        { id: "p2", createdAt: ontem, items: [], respostas: [], resultados: [], score: 1, praise: "", critique: "" },
      ],
    });
    expect(contadoresDoPainel(chat, Date.now())).toEqual({ cartoes: 1, prova: 1 });
  });

  it("junta fontes únicas, a mais recente primeiro", () => {
    const turno = (urls: string[]) => ({
      mode: "explicar" as const, question: "", options: [], explanation: "x", speechText: "", images: [], playground: null, figura: null,
      praise: "", critique: "", mindMap: [], exam: null, shownAnswers: [], error: "",
      sources: urls.map((url, i) => ({ id: `s${i}`, url, title: url, snippet: "" })),
    });
    const chat = chatBase({
      messages: [
        { id: "m1", role: "tutor", text: "", turn: turno(["https://a.org/1", "https://b.org/2"]) },
        { id: "m2", role: "tutor", text: "", turn: turno(["https://a.org/1"]) },
      ],
    });
    expect(fontesDoChat(chat).map((c) => c.fonte.url)).toEqual(["https://a.org/1", "https://b.org/2"]);
  });

  it("acha o último resumo pelo pedido do aluno", () => {
    const turno = { mode: "explicar" as const, question: "", options: [], explanation: "Resumo final", speechText: "", sources: [], images: [], playground: null, figura: null, praise: "", critique: "", mindMap: [], exam: null, shownAnswers: [], error: "" };
    const chat = chatBase({
      messages: [
        { id: "a", role: "aluno", text: "Resumir o chat" },
        { id: "b", role: "tutor", text: "Resumo final", turn: turno },
        { id: "c", role: "aluno", text: "E a luz?" },
        { id: "d", role: "tutor", text: "Outra aula", turn: { ...turno, explanation: "Outra aula" } },
      ],
    });
    expect(ultimoResumo(chat)).toBe("Resumo final");
  });
});
