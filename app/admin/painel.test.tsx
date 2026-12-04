// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { registroDe } from "@/lib/admin/log";
import { calcularMetricas } from "@/lib/admin/metricas";
import { AvisosProvider } from "@/app/ui/avisos";
import { BuscaGlobal } from "./busca-global";
import { AbaPessoas } from "./pessoas";
import type { EstadoAdmin, ModeloAdmin, PessoaAdmin } from "./tipos";
import { AbaVisao, PainelMetricas } from "./visao";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };

const FICHA = {
  pessoa: null, nota: null, extrasHoje: 0, temSenha: true, resetDisponivel: false, nomes: {},
};

function pessoa(parcial: Partial<PessoaAdmin>): PessoaAdmin {
  return {
    id: "p1", email: "ana@example.test", nome: "Ana", origem: "conta", plano: "estudo", planoAte: "2027-01-01T00:00:00.000Z",
    bloqueada: false, motivoBloqueio: null, bloqueadaAte: null, planoAtual: "estudo", usadasHoje: 4, tetoHoje: 30,
    ...parcial,
  };
}

const PESSOAS: PessoaAdmin[] = [pessoa({}), pessoa({ id: "adm", nome: "Equipe", plano: "livre", planoAtual: "livre", planoAte: null, usadasHoje: 0, tetoHoje: 3 })];

const ESTADO: EstadoAdmin = {
  pagamentos: [{ id: "pg1", userId: "p1", plano: "estudo", valorCentavos: 1900, em: "2026-12-04T13:00:00.000Z" }],
  auditoria: [],
  nomes: { p1: "Ana" },
  anuncio: null,
  visao: {
    pessoas: 2, porPlano: { livre: 1, estudo: 1, foco: 0, tutor: 0 }, perguntasHoje: 4, bloqueadas: 0, receitaCentavos: 1900, pagos: 1,
    usoHoje: { livre: { perguntas: 0, pessoas: 0 }, estudo: { perguntas: 4, pessoas: 1 }, foco: { perguntas: 0, pessoas: 0 }, tutor: { perguntas: 0, pessoas: 0 } },
  },
  precos: [],
  mensagensEspera: {},
  atividadeVisual: { indicador: "barras", movimento: "padrao" },
  manutencao: { ligada: false, texto: "", ate: null },
  registrosPorTipo: { gateway: 1 },
};

const LINHA = {
  itens: [
    { id: "l2", em: "2026-12-04T14:00:00.000Z", origem: "registro", tipo: "turno", detalhe: "pergunta 4 de 30" },
    { id: "l1", em: "2026-12-04T13:00:00.000Z", origem: "auditoria", tipo: "auditoria", acao: "plano", detalhe: "estudo", adminId: "adm" },
  ],
  pagina: 1, tamanho: 25, total: 3, paginas: 2,
  porTipo: { turno: 2, auditoria: 1 },
  atividade: Array.from({ length: 14 }, (_, i) => ({ dia: `2026-11-${String(21 + i).padStart(2, "0")}`, total: i === 13 ? 3 : 0, estudo: i === 13 ? 2 : 0, alertas: 0 })),
  nomes: { adm: "Equipe" },
};

const LINHA_2 = { ...LINHA, pagina: 2, itens: [{ id: "l0", em: "2026-12-04T12:00:00.000Z", origem: "registro", tipo: "login", detalhe: "entrou com Google" }] };

const AGORA = Date.parse("2026-12-04T15:00:00.000Z");
const METRICAS = calcularMetricas({
  registros: [
    registroDe("turno", "pergunta 1 de 3", Date.parse("2026-11-25T12:00:00.000Z"), "p1"),
    registroDe("cadastro", "conta Google", Date.parse("2026-12-02T12:00:00.000Z"), "p1"),
    registroDe("turno", "pergunta 1 de 30", Date.parse("2026-12-04T13:00:00.000Z"), "p1"),
    registroDe("turno", "pergunta 2 de 30", Date.parse("2026-12-04T13:10:00.000Z"), "p1"),
    registroDe("tutor-falha", "chat:timeout", Date.parse("2026-12-04T13:11:00.000Z"), "p1"),
  ],
  pagamentos: [{ userId: "p1", valorCentavos: 1900, em: "2026-12-03T13:00:00.000Z" }],
  pessoas: [{ planoAtual: "estudo" }, { planoAtual: "livre" }],
  historicoDesde: 0,
}, 7, AGORA);

const MODELO: ModeloAdmin = {
  id: "yoka-pro", nome: "Yoka Pro", planoMinimo: "foco", ligado: false, cadeia: ["kafox/a", "kafox/b"],
  uso: { chamadas: 10, falhas: 1, msMedio: 900, porModelo: [{ modelo: "kafox/a", chamadas: 10, falhas: 1, msMedio: 900 }] },
};

describe("visão geral", () => {
  it("mostra os sete números com comparação e os gráficos do período", () => {
    const html = renderToStaticMarkup(<AvisosProvider><PainelMetricas metricas={METRICAS} /></AvisosProvider>);
    for (const texto of ["Pessoas ativas", "Novos cadastros", "Perguntas", "Erro do tutor", "Receita no período", "Assinantes ativos", "Conversão"]) expect(html).toContain(texto);
    for (const titulo of ["Cadastros", "Receita", "Uso por hora do dia", "Distribuição de planos", "Erros mais frequentes"]) expect(html).toContain(titulo);
    // Perguntas: 2 contra 1 no período anterior. Erro do tutor sobe, e isso é ruim.
    expect(html).toContain("Subiu 100% em relação a os 7 dias anteriores.");
    expect(html).toMatch(/data-tom="ruim"[^>]*><span aria-hidden="true">▲ 50 p\.p\./);
    expect(html).toContain("Estudo 1 · Foco 0 · Tutor 0");
    expect(html).not.toMatch(/gradient/i);
  });
});

describe("visão geral com servidor", () => {
  let raiz: Root;
  let caixa: HTMLDivElement;
  let pedidos: { url: string; init?: RequestInit }[];
  let modelos: (() => Response) | null;
  let patch: () => Response;

  beforeEach(() => {
    pedidos = [];
    modelos = null;
    patch = () => Response.json({ ...MODELO, ligado: true });
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init });
      if (url.startsWith("/api/admin/metricas")) return Response.json(METRICAS);
      if (url === "/api/admin/modelos") {
        if (init?.method === "PATCH") return patch();
        return modelos ? modelos() : Response.json({ error: { code: "NAO_ENCONTRADO", message: "Não encontrei essa página." } }, { status: 404 });
      }
      return Response.json({});
    }));
    caixa = document.createElement("div");
    document.body.appendChild(caixa);
    raiz = createRoot(caixa);
  });

  afterEach(() => {
    act(() => raiz.unmount());
    caixa.remove();
    vi.unstubAllGlobals();
  });

  async function montar() {
    await act(async () => {
      raiz.render(<AvisosProvider><AbaVisao estado={ESTADO} agora={AGORA} /></AvisosProvider>);
    });
    await act(async () => {});
  }

  it("busca 30 dias, troca o período no servidor e mostra vazio quando os modelos não existem", async () => {
    await montar();
    expect(pedidos.some((pedido) => pedido.url === "/api/admin/metricas?dias=30")).toBe(true);
    expect(caixa.textContent).toContain("Painel de modelos ainda não disponível");
    const sete = Array.from(caixa.querySelectorAll("button")).find((botao) => botao.textContent === "7 dias")!;
    await act(async () => sete.click());
    await act(async () => {});
    expect(pedidos.some((pedido) => pedido.url === "/api/admin/metricas?dias=7")).toBe(true);
    expect(caixa.textContent).toContain("Pessoas ativas");
  });

  it("liga um modelo na hora e volta atrás se o servidor recusa", async () => {
    modelos = () => Response.json({ modelos: [MODELO] });
    let soltar!: () => void;
    const espera = new Promise<void>((resolver) => { soltar = resolver; });
    vi.mocked(fetch).mockImplementation(async (entrada, init) => {
      const url = String(entrada);
      pedidos.push({ url, init });
      if (url.startsWith("/api/admin/metricas")) return Response.json(METRICAS);
      if (init?.method === "PATCH") {
        await espera;
        return Response.json({ error: { code: "INTERNO", message: "Sem chave para esse modelo." } }, { status: 503 });
      }
      return Response.json({ modelos: [MODELO] });
    });
    await montar();
    const chave = () => caixa.querySelector<HTMLInputElement>("input[role=switch]")!;
    expect(chave().checked).toBe(false);
    await act(async () => chave().click());
    // Otimista: já aparece ligado enquanto o servidor responde.
    expect(chave().checked).toBe(true);
    const pedido = pedidos.find((item) => item.init?.method === "PATCH")!;
    expect(JSON.parse(String(pedido.init!.body))).toEqual({ id: "yoka-pro", ligado: true });
    await act(async () => soltar());
    await act(async () => {});
    expect(chave().checked).toBe(false);
    expect(document.body.textContent).toContain("Sem chave para esse modelo.");
  });
});

describe("busca global", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("busca pelo servidor, anda com as setas e abre a pessoa com Enter", async () => {
    const pedidos: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      pedidos.push(url);
      return Response.json({ itens: PESSOAS, pagina: 1, tamanho: 8, total: 2, paginas: 1 });
    }));
    const caixa = document.createElement("div");
    document.body.appendChild(caixa);
    const raiz = createRoot(caixa);
    const escolher = vi.fn();
    await act(async () => raiz.render(<BuscaGlobal fechar={() => {}} escolher={escolher} />));
    const campo = document.querySelector<HTMLInputElement>("input[role=combobox]")!;
    expect(document.activeElement).toBe(campo);
    await act(async () => {
      const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      definir.call(campo, "an");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => new Promise((resolver) => setTimeout(resolver, 260)));
    await act(async () => {});
    expect(pedidos).toEqual(["/api/admin/pessoas?pagina=1&tamanho=8&q=an"]);
    expect(document.querySelectorAll("[role=option]")).toHaveLength(2);
    await act(async () => campo.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })));
    expect(campo.getAttribute("aria-activedescendant")).toMatch(/-1$/);
    await act(async () => campo.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(escolher).toHaveBeenCalledWith(expect.objectContaining({ id: "adm" }));
    act(() => raiz.unmount());
    caixa.remove();
  });
});

describe("aba pessoas", () => {
  let raiz: Root;
  let caixa: HTMLDivElement;
  let pedidos: { url: string; init?: RequestInit }[];
  let respostaPatch: Response;

  beforeEach(() => {
    pedidos = [];
    respostaPatch = Response.json({ pessoas: [] });
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    HTMLDialogElement.prototype.close = function () { this.open = false; };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      pedidos.push({ url, init });
      if (init?.method === "PATCH") return respostaPatch;
      if (url === "/api/admin/pessoas/lote") {
        const ids = (JSON.parse(String(init?.body)) as { ids: string[] }).ids;
        return Response.json({ resultados: ids.map((id) => ({ id, status: "ok" })), ok: ids.length, puladas: 0, erros: 0 });
      }
      if (url === "/api/admin/pessoas/p1/nota") {
        return Response.json({ nota: { texto: "Ligar sexta", em: "2026-12-04T15:00:00.000Z", adminId: "adm" } });
      }
      if (url === "/api/admin/pessoas/p1") return Response.json({ ...FICHA, pessoa: PESSOAS[0] });
      if (url.includes("/registros")) return Response.json(url.includes("pagina=2") ? LINHA_2 : LINHA);
      return Response.json({ itens: PESSOAS, pagina: 1, tamanho: 12, total: 2, paginas: 1 });
    }));
    caixa = document.createElement("div");
    document.body.appendChild(caixa);
    raiz = createRoot(caixa);
  });

  afterEach(() => {
    act(() => raiz.unmount());
    caixa.remove();
    vi.unstubAllGlobals();
  });

  async function montar() {
    await act(async () => {
      raiz.render(<AvisosProvider><AbaPessoas adminId="adm" aoMudar={() => {}} /></AvisosProvider>);
    });
    await act(async () => {});
  }

  function botoes(texto: string) {
    return Array.from(caixa.querySelectorAll("button")).filter((botao) => botao.textContent?.includes(texto));
  }

  it("lista as pessoas e não deixa o admin pausar a si mesmo", async () => {
    await montar();
    expect(caixa.textContent).toContain("Ana");
    expect(caixa.textContent).toContain("você");
    const menus = caixa.querySelectorAll<HTMLButtonElement>("button[aria-haspopup=menu]");
    await act(async () => menus[1]!.click());
    const pausar = botoes("Pausar conta")[0]!;
    expect(pausar.disabled).toBe(true);
    // Livre não tem validade para estender.
    expect(botoes("+30 dias")[1]!.disabled).toBe(true);
  });

  it("+30 dias manda a validade esperada e avisa o conflito", async () => {
    await montar();
    respostaPatch = Response.json({ error: { code: "CONFLITO", message: "A validade do plano mudou em outra aba." } }, { status: 409 });
    await act(async () => botoes("+30 dias")[0]!.click());
    await act(async () => {});
    const patch = pedidos.find((pedido) => pedido.init?.method === "PATCH")!;
    expect(patch.url).toBe("/api/admin/pessoas/p1");
    expect(JSON.parse(String(patch.init!.body))).toEqual({ dias: 30, planoAteEsperado: "2027-01-01T00:00:00.000Z" });
    expect(document.body.textContent).toContain("A validade do plano mudou em outra aba.");
    // O conflito relê a lista.
    expect(pedidos.filter((pedido) => !pedido.init?.method || pedido.init.method === "GET").length).toBeGreaterThanOrEqual(2);
  });

  it("marca a página toda e manda o lote depois de confirmar a contagem", async () => {
    await montar();
    const todas = caixa.querySelector<HTMLInputElement>("input[aria-label='Marcar todas desta página']")!;
    await act(async () => todas.click());
    expect(caixa.textContent).toContain("2 selecionadas");
    await act(async () => botoes("Zerar cota…")[0]!.click());
    const dialogo = document.querySelector("dialog[open]")!;
    expect(dialogo.textContent).toContain("Zerar a cota de hoje · 2 pessoas");
    expect(pedidos.some((pedido) => pedido.url === "/api/admin/pessoas/lote")).toBe(false);
    await act(async () => document.querySelector<HTMLFormElement>("#form-lote")!.requestSubmit());
    await act(async () => {});
    const lote = pedidos.find((pedido) => pedido.url === "/api/admin/pessoas/lote")!;
    expect(JSON.parse(String(lote.init!.body))).toEqual({ acao: "zerar", ids: ["p1", "adm"] });
    expect(document.body.textContent).toContain("Zerar a cota de hoje: 2 alteradas.");
    expect(caixa.textContent).not.toContain("selecionadas");
  });

  it("a ficha da pessoa salva a nota interna", async () => {
    await montar();
    const abrir = caixa.querySelector<HTMLButtonElement>("button[aria-label^=\"Ver detalhes e registros de Ana\"]")!;
    await act(async () => abrir.click());
    await act(async () => {});
    expect(pedidos.some((pedido) => pedido.url === "/api/admin/pessoas/p1")).toBe(true);
    const campo = document.querySelector<HTMLTextAreaElement>("#nota-p1")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(campo, "Ligar sexta");
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => campo.form!.requestSubmit());
    await act(async () => {});
    const put = pedidos.find((pedido) => pedido.init?.method === "PUT")!;
    expect(put.url).toBe("/api/admin/pessoas/p1/nota");
    expect(JSON.parse(String(put.init!.body))).toEqual({ texto: "Ligar sexta" });
    expect(document.body.textContent).toContain("Nota interna salva.");
    // Sem SMTP, o botão de senha fica desligado e explica o motivo.
    const senha = Array.from(document.querySelectorAll("button")).find((botao) => botao.textContent?.includes("Enviar e-mail de redefinição"))!;
    expect(senha.disabled).toBe(true);
    expect(document.body.textContent).toContain("não tem e-mail (SMTP) configurado");
  });

  it("clicar no nome abre os registros da pessoa e carrega mais", async () => {
    await montar();
    const abrir = caixa.querySelector<HTMLButtonElement>("button[aria-label^=\"Ver detalhes e registros de Ana\"]")!;
    await act(async () => abrir.click());
    await act(async () => {});
    expect(pedidos.some((pedido) => pedido.url.startsWith("/api/admin/pessoas/p1/registros?tamanho=25") && pedido.url.endsWith("&pagina=1"))).toBe(true);
    const dialogo = document.querySelector("dialog")!;
    expect(dialogo.textContent).toContain("Atividade nos últimos 14 dias");
    expect(dialogo.textContent).toContain("Fez a pergunta 4 de 30 do dia");
    expect(dialogo.textContent).toContain("Equipe trocou o plano para Estudo · por Equipe");
    expect(dialogo.textContent).not.toMatch(/gradient/i);
    const mais = Array.from(dialogo.querySelectorAll("button")).find((botao) => botao.textContent?.includes("Carregar mais"))!;
    await act(async () => mais.click());
    await act(async () => {});
    expect(pedidos.some((pedido) => pedido.url.endsWith("&pagina=2"))).toBe(true);
    expect(dialogo.textContent).toContain("Entrou com Google");
    expect(dialogo.textContent).not.toContain("Carregar mais");
  });
});
