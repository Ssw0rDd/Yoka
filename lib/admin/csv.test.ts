import { describe, expect, it } from "vitest";
import { celulaCsv, linhasCsv, recursoCsv, respostaCsv } from "./csv";

describe("CSV do painel", () => {
  it("neutraliza células que a planilha leria como fórmula", () => {
    expect(celulaCsv("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(celulaCsv("+55 11")).toBe("'+55 11");
    expect(celulaCsv("-2")).toBe("'-2");
    expect(celulaCsv("@SOMA(A1)")).toBe("'@SOMA(A1)");
    expect(celulaCsv("  =1+1")).toBe("'  =1+1");
    expect(celulaCsv("\tx")).toBe("'\tx");
    expect(celulaCsv(" Ana ")).toBe("\" Ana \"");
    expect(celulaCsv("Ana")).toBe("Ana");
  });

  it("escapa vírgula, aspas e quebra de linha; vazio para null", () => {
    expect(celulaCsv("a,b")).toBe("\"a,b\"");
    expect(celulaCsv("diz \"oi\"")).toBe("\"diz \"\"oi\"\"\"");
    expect(celulaCsv("linha 1\nlinha 2")).toBe("\"linha 1\nlinha 2\"");
    expect(celulaCsv(null)).toBe("");
    expect(celulaCsv(1900)).toBe("1900");
  });

  it("monta o arquivo com BOM e CRLF", () => {
    expect(linhasCsv(["id", "nome"], [["u1", "Ana"], ["u2", "=1"]])).toBe("\uFEFFid,nome\r\nu1,Ana\r\nu2,'=1\r\n");
  });

  it("aceita só os recursos conhecidos e responde como anexo sem cache", () => {
    expect(recursoCsv("pessoas")).toBe("pessoas");
    expect(recursoCsv("contas")).toBeNull();
    const resposta = respostaCsv("yoka-pessoas-2026-12-04.csv", "a\r\n");
    expect(resposta.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(resposta.headers.get("content-disposition")).toBe("attachment; filename=\"yoka-pessoas-2026-12-04.csv\"");
    expect(resposta.headers.get("cache-control")).toBe("private, no-store");
    expect(respostaCsv("a\"b;c.csv", "").headers.get("content-disposition")).toBe("attachment; filename=\"a-b-c.csv\"");
  });
});