import path from "node:path";
import { describe, expect, it } from "vitest";
import { caminhoDoCaderno } from "./arquivo";

describe("caminho do caderno", () => {
  it("usa data/study.json no cwd, ou YOKA_CADERNO se vier", () => {
    const anterior = process.env.YOKA_CADERNO;
    delete process.env.YOKA_CADERNO;
    try {
      expect(caminhoDoCaderno("/app")).toBe(path.join("/app", "data", "study.json"));
      expect(caminhoDoCaderno("/app", "  ")).toBe(path.join("/app", "data", "study.json"));
      expect(caminhoDoCaderno("/app", "tmp/prova.json")).toBe(path.join("/app", "tmp", "prova.json"));
      expect(caminhoDoCaderno("/app", path.join("/abs", "caderno.json"))).toBe(path.join("/abs", "caderno.json"));
    } finally {
      if (anterior === undefined) delete process.env.YOKA_CADERNO;
      else process.env.YOKA_CADERNO = anterior;
    }
  });
});
