import { describe, expect, it } from "vitest";
import {
  apagarPerguntaDaPausa,
  avisoAoRecuperarPergunta,
  avisoDaFalha,
  avisoDaParada,
  campoAoTrocarChat,
  consumirAvisoDaPausa,
  copiaAoEditarPergunta,
  destinoDoAvisoRecuperado,
  gravarPerguntaDaPausa,
  guardarTextoAoVoltarCampo,
  guardarTextoNaPausa,
  interpretarPerguntaDaPausa,
  lerPerguntaDaPausa,
  limparNotaAoEditar,
  textoAoEditarPergunta,
  textoDaPerguntaNaPausa,
  textoQueVoltaAoCampo,
} from "./pergunta-pausa";

function memoria() {
  const itens = new Map<string, string>();
  return {
    getItem: (chave: string) => itens.get(chave) ?? null,
    setItem: (chave: string, valor: string) => itens.set(chave, valor),
    removeItem: (chave: string) => itens.delete(chave),
  };
}

describe("pergunta devolvida na pausa", () => {
  it("guarda o texto do bloqueio e devolve só no chat da pergunta", () => {
    expect(guardarTextoNaPausa("BLOQUEIO", "fala")).toBe(true);
    expect(guardarTextoNaPausa("BLOQUEIO", "voz")).toBe(false);
    expect(guardarTextoNaPausa("CANCELADO", "fala")).toBe(false);
    expect(guardarTextoAoVoltarCampo("fala")).toBe(true);
    expect(guardarTextoAoVoltarCampo("voz")).toBe(false);
    expect(textoQueVoltaAoCampo("", "O que foi a Bastilha?")).toBe("O que foi a Bastilha?");
    expect(textoQueVoltaAoCampo("  ", "O que foi a Bastilha?")).toBe("O que foi a Bastilha?");
    expect(textoQueVoltaAoCampo("já digitei", "O que foi a Bastilha?")).toBe("já digitei");
    const guardada = { chatId: "chat-1", texto: "O que foi a Bastilha?" };
    expect(textoDaPerguntaNaPausa("", "chat-1", guardada)).toBe("O que foi a Bastilha?");
    expect(textoDaPerguntaNaPausa("já digitei", "chat-1", guardada)).toBe("já digitei");
    expect(textoDaPerguntaNaPausa("", "chat-2", guardada)).toBe("");
    expect(textoDaPerguntaNaPausa("", null, guardada)).toBe("");
    expect(textoAoEditarPergunta(guardada, "chat-1", "O que foi a Bastilha?")).toBe("manter");
    expect(textoAoEditarPergunta(guardada, "chat-1", "O que foi a Bastilha, em 1789?")).toBe("gravar");
    expect(textoAoEditarPergunta(guardada, "chat-1", "  ")).toBe("apagar");
    expect(textoAoEditarPergunta(guardada, "chat-2", "")).toBe("manter");
    const parada = { ...guardada, aviso: "Parei. Essa pergunta não entrou na conta de hoje.", tom: "parada" as const };
    expect(copiaAoEditarPergunta(parada, "chat-1", "O que foi a Bastilha, em 1789?")).toEqual({ aviso: null, tom: null });
    expect(copiaAoEditarPergunta(parada, "chat-1", "O que foi a Bastilha?")).toEqual({ aviso: parada.aviso, tom: "parada" });
    expect(copiaAoEditarPergunta({ ...guardada, aviso: "Sem conexão com o servidor." }, "chat-1", "outra frase")).toEqual({ aviso: "Sem conexão com o servidor.", tom: null });
    expect(limparNotaAoEditar(parada.aviso, true, parada.aviso)).toBe(true);
    expect(limparNotaAoEditar(parada.aviso, false, parada.aviso)).toBe(false);
    expect(limparNotaAoEditar("", true, parada.aviso)).toBe(false);
    expect(campoAoTrocarChat(guardada.texto, "chat-1", "chat-2", parada)).toBe("limpar");
    expect(campoAoTrocarChat("escrevi à mão", "chat-1", "chat-2", parada)).toBe("manter");
    expect(campoAoTrocarChat("", "chat-1", "chat-2", parada)).toBe("manter");
    expect(campoAoTrocarChat(guardada.texto, "chat-2", "chat-1", parada)).toBe("manter");
    expect(campoAoTrocarChat(guardada.texto, "chat-2", "chat-3", parada)).toBe("manter");
    expect(campoAoTrocarChat(guardada.texto, null, "chat-2", parada)).toBe("limpar");

    expect(avisoDaFalha("REDE", "Sem conexão com o servidor. Confira a internet e tente de novo.")).toBe("Sem conexão com o servidor. Confira a internet e tente de novo.");
    expect(avisoDaFalha("BLOQUEIO", "A equipe bloqueou sua conta.")).toBeNull();
    expect(avisoDaFalha("CANCELADO", "Parei.")).toBeNull();
    expect(avisoDaParada("CANCELADO", "Parei. Essa pergunta não entrou na conta de hoje.")).toBe("Parei. Essa pergunta não entrou na conta de hoje.");
    expect(avisoDaParada("BLOQUEIO", "Parei. Essa pergunta não entrou na conta de hoje.")).toBeNull();
    expect(avisoDaParada("REDE", "Parei. Essa pergunta não entrou na conta de hoje.")).toBeNull();
    expect(destinoDoAvisoRecuperado("Sem conexão com o servidor.", null)).toBe("erro");
    expect(destinoDoAvisoRecuperado("Parei. Essa pergunta não entrou na conta de hoje.", "parada")).toBe("nota");
    expect(destinoDoAvisoRecuperado(null, "parada")).toBe("nenhum");
    expect(avisoAoRecuperarPergunta("", "chat-1", { ...guardada, aviso: "Sem conexão com o servidor." })).toBe("Sem conexão com o servidor.");
    expect(avisoAoRecuperarPergunta("já digitei", "chat-1", { ...guardada, aviso: "Sem conexão com o servidor." })).toBeNull();
    expect(avisoAoRecuperarPergunta("", "chat-1", guardada)).toBeNull();
    const storage = memoria();
    gravarPerguntaDaPausa(storage, "chat-1", "O que foi a Bastilha?", "Sem conexão com o servidor.");
    expect(lerPerguntaDaPausa(storage)).toEqual({ ...guardada, aviso: "Sem conexão com o servidor." });
    consumirAvisoDaPausa(storage);
    expect(lerPerguntaDaPausa(storage)).toEqual(guardada);
    gravarPerguntaDaPausa(storage, "chat-1", "O que foi a Bastilha?", "Parei. Essa pergunta não entrou na conta de hoje.", "parada");
    expect(lerPerguntaDaPausa(storage)).toEqual({ ...guardada, aviso: "Parei. Essa pergunta não entrou na conta de hoje.", tom: "parada" });
    consumirAvisoDaPausa(storage);
    expect(lerPerguntaDaPausa(storage)).toEqual(guardada);
    gravarPerguntaDaPausa(storage, "chat-1", "O que foi a Bastilha?");
    expect(lerPerguntaDaPausa(storage)).toEqual(guardada);
    gravarPerguntaDaPausa(storage, "", "texto");
    expect(lerPerguntaDaPausa(storage)).toEqual(guardada);
    apagarPerguntaDaPausa(storage);
    expect(lerPerguntaDaPausa(storage)).toBeNull();
    expect(interpretarPerguntaDaPausa("{")).toBeNull();
    expect(interpretarPerguntaDaPausa(JSON.stringify({ chatId: "chat-1", texto: "  " }))).toBeNull();
  });
});
