import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TextoRico } from "./texto-rico";

describe("texto da aula", () => {
  it("não monta tag de script nem de img com evento", () => {
    const html = renderToStaticMarkup(
      <TextoRico texto={'Cuidado <script>alert(1)</script> e <img src=x onerror="alert(1)">'} />,
    );
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toMatch(/<script[\s>]/i);
    expect(html).not.toMatch(/<img /i);
  });
});
