import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ iniciarAgendador: vi.fn() }));
vi.mock("./lib/rotina/agendador", () => ({ iniciarAgendador: mocks.iniciarAgendador }));

import { register } from "./instrumentation";

describe("inicialização do agendador", () => {
  beforeEach(() => {
    mocks.iniciarAgendador.mockClear();
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("YOKA_ROTINA_AGENDADOR", "1");
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("npm_lifecycle_event", "start");
  });

  afterEach(() => vi.unstubAllEnvs());

  it("arma somente em um servidor Node persistente com opt-in explícito", async () => {
    await register();
    expect(mocks.iniciarAgendador).toHaveBeenCalledOnce();
  });

  it.each([
    ["NEXT_RUNTIME", "edge"],
    ["NODE_ENV", "development"],
    ["YOKA_ROTINA_AGENDADOR", "0"],
    ["NEXT_PHASE", "phase-production-build"],
    ["npm_lifecycle_event", "build"],
  ])("não arma quando %s é %s", async (variavel, valor) => {
    vi.stubEnv(variavel, valor);
    await register();
    expect(mocks.iniciarAgendador).not.toHaveBeenCalled();
  });
});
