import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cliente/api", () => ({ api: {}, mensagemDe: () => "" }));

import { FolhaPublica } from "./folha";

const items = [{ id: "q1", kind: "multipla" as const, stem: "Quanto é 2+2?", choices: [{ key: "A", label: "4" }] }];

describe("prova pelo link", () => {
  it("fechada avisa e não traz gabarito", () => {
    const html = renderToStaticMarkup(
      <FolhaPublica token="tok" titulo="Frações" createdAt="2026-10-20T12:00:00.000Z" items={items} aberta={false} />,
    );
    expect(html).toContain("Esta prova já fechou.");
    expect(html.toLowerCase()).not.toContain("gabarito");
    expect(html).not.toContain('"answer"');
  });
});
