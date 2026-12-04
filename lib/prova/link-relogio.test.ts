import { afterEach, describe, expect, it, vi } from "vitest";
import { agendarVencimento } from "./link-relogio";

describe("relógio do link de prova", () => {
  afterEach(() => vi.useRealTimers());

  it("avisa no prazo exato e permite cancelar", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
    const venceu = vi.fn();
    const cancelar = agendarVencimento("2026-10-22T12:00:01.000Z", venceu);
    vi.advanceTimersByTime(999);
    expect(venceu).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(venceu).toHaveBeenCalledTimes(1);
    cancelar();

    const outro = vi.fn();
    const cancelarOutro = agendarVencimento("2026-10-22T12:00:02.000Z", outro);
    cancelarOutro();
    vi.advanceTimersByTime(1000);
    expect(outro).not.toHaveBeenCalled();
  });

  it("prazo já vencido avisa no próximo ciclo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-22T12:00:00.000Z"));
    const venceu = vi.fn();
    agendarVencimento("2026-10-21T12:00:00.000Z", venceu);
    vi.runAllTimers();
    expect(venceu).toHaveBeenCalledTimes(1);
  });
});
