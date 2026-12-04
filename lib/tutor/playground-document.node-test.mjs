import assert from "node:assert/strict";
import test from "node:test";
import { encaixarPlayground } from "./playground-document.ts";

test("CSP antecede script e cabeçalho enganoso do HTML gerado", () => {
  const html = '<!-- <head> --><script>fetch("https://example.org")</script><style>body{color:red}</style><p>Teste</p>';
  const pagina = encaixarPlayground(html);
  assert.ok(pagina.indexOf('http-equiv="Content-Security-Policy"') < pagina.indexOf("<!-- <head>"));
  assert.ok(pagina.includes(html));
  assert.ok(pagina.includes("connect-src 'none'"));
  assert.ok(pagina.includes('yoka:"altura"'));
});
