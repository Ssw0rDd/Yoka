import { describe, expect, it } from "vitest";
import { exclusaoConfirmada, PALAVRA_EXCLUSAO } from "./exclusao";

describe("exclusão da conta", () => {
  it("só confirma com EXCLUIR exato", () => {
    expect(PALAVRA_EXCLUSAO).toBe("EXCLUIR");
    expect(exclusaoConfirmada("EXCLUIR")).toBe(true);
    expect(exclusaoConfirmada("excluir")).toBe(false);
    expect(exclusaoConfirmada(" EXCLUIR ")).toBe(false);
    expect(exclusaoConfirmada("")).toBe(false);
  });
});
