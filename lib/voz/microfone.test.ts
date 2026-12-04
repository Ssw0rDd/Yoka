import { describe, expect, it } from "vitest";
import { acaoDoMicrofone, calarNaPausa, calarVozNasPreferencias, classeDoMicrofone, cortarTurnoAoCalar, deveSoltarGravador, fecharVozAoTrocarChat, focarFecharDaVoz, reabrirVozAoFecharPreferencias, rotuloDoMicrofone, soltarMicrofoneAoTrocarChat, transcreverDepoisDeSoltar } from "./microfone";

describe("microfone do chat", () => {
  it("grava, corta a transcrição ou começa de acordo com o estado", () => {
    expect(acaoDoMicrofone(true, false)).toBe("parar");
    expect(acaoDoMicrofone(false, true)).toBe("cancelar");
    expect(acaoDoMicrofone(false, false)).toBe("comecar");
    expect(rotuloDoMicrofone("cancelar")).toBe("Parar a transcrição");
    expect(rotuloDoMicrofone("comecar")).toBe("Falar");
    expect(calarNaPausa("BLOQUEIO")).toBe(true);
    expect(calarNaPausa("CANCELADO")).toBe(true);
    expect(calarNaPausa("VOZ_INDISPONIVEL")).toBe(false);
    expect(deveSoltarGravador("recording")).toBe(true);
    expect(deveSoltarGravador("paused")).toBe(true);
    expect(deveSoltarGravador("inactive")).toBe(false);
    expect(deveSoltarGravador(undefined)).toBe(false);
    expect(transcreverDepoisDeSoltar(true)).toBe(false);
    expect(transcreverDepoisDeSoltar(false)).toBe(true);
    expect(calarVozNasPreferencias(true)).toBe(true);
    expect(calarVozNasPreferencias(false)).toBe(false);
    expect(cortarTurnoAoCalar("pausa")).toBe(false);
    expect(cortarTurnoAoCalar("preferencias")).toBe(true);
    expect(reabrirVozAoFecharPreferencias(true, false)).toBe(true);
    expect(reabrirVozAoFecharPreferencias(true, true)).toBe(false);
    expect(reabrirVozAoFecharPreferencias(false, false)).toBe(false);
    expect(focarFecharDaVoz(true)).toBe(true);
    expect(focarFecharDaVoz(false)).toBe(false);
    expect(fecharVozAoTrocarChat(true, "chat-1", "chat-2")).toBe(true);
    expect(fecharVozAoTrocarChat(false, "chat-1", "chat-2")).toBe(false);
    expect(fecharVozAoTrocarChat(true, "chat-1", "chat-1")).toBe(false);
    expect(fecharVozAoTrocarChat(true, null, "chat-1")).toBe(true);
    expect(soltarMicrofoneAoTrocarChat("chat-1", "chat-2")).toBe(true);
    expect(soltarMicrofoneAoTrocarChat("chat-1", "chat-1")).toBe(false);
    expect(soltarMicrofoneAoTrocarChat("chat-1", null)).toBe(true);
    expect(classeDoMicrofone(true, "sem")).toBe("redondo microfone gravando movimento-sem");
    expect(classeDoMicrofone(false, "suave")).toBe("redondo microfone movimento-suave");
  });
});
