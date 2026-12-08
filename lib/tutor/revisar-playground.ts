import { Script } from "node:vm";

const FUNCOES_DO_KIT = new Set(["plano", "controle", "leitura", "botao", "passos", "num", "polinomio", "layout"]);

function scriptsDe(html: string): string[] {
  return [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((achado) => achado[1] ?? "");
}

function idsCriados(html: string, codigo: string): Set<string> {
  const ids = new Set<string>();
  for (const achado of html.matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>"']+))/gi)) ids.add((achado[1] ?? achado[2] ?? achado[3])!);
  for (const achado of codigo.matchAll(/\.id\s*=\s*["'`]([\w-]+)["'`]/g)) ids.add(achado[1]!);
  for (const achado of codigo.matchAll(/setAttribute\(\s*["']id["']\s*,\s*["'`]([\w-]+)["'`]/g)) ids.add(achado[1]!);
  return ids;
}

function idsUsados(codigo: string): Set<string> {
  const ids = new Set<string>();
  for (const achado of codigo.matchAll(/getElementById\(\s*["'`]([\w-]+)["'`]\s*\)/g)) ids.add(achado[1]!);
  for (const achado of codigo.matchAll(/querySelector(?:All)?\(\s*["'`]#([\w-]+)["'`]\s*\)/g)) ids.add(achado[1]!);
  for (const achado of codigo.matchAll(/Yoka\.\w+\(\s*["'`]#([\w-]+)["'`]/g)) ids.add(achado[1]!);
  return ids;
}

export function revisarPlayground(html: string): string[] {
  const problemas: string[] = [];
  const scripts = scriptsDe(html);
  const codigo = scripts.join("\n;\n");
  scripts.forEach((trecho, i) => {
    try {
      new Script(trecho, { filename: `playground-${i + 1}.js` });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : "erro de sintaxe";
      problemas.push(`Script ${i + 1} não compila: ${mensagem.slice(0, 140)}`);
    }
  });
  const existem = idsCriados(html, codigo);
  for (const id of idsUsados(codigo)) {
    if (!existem.has(id)) problemas.push(`O script usa #${id}, mas nenhum elemento tem id="${id}".`);
  }
  for (const achado of codigo.matchAll(/\bYoka\.(\w+)/g)) {
    const nome = achado[1]!;
    if (!FUNCOES_DO_KIT.has(nome)) {
      const aviso = `Yoka.${nome} não existe. O kit tem: ${[...FUNCOES_DO_KIT].join(", ")}.`;
      if (!problemas.includes(aviso)) problemas.push(aviso);
    }
  }
  return problemas.slice(0, 6);
}
