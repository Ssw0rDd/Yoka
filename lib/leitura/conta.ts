// Calculadora da página: lê a conta à mão, sem eval nem Function.
// Gramática (do mais fraco ao mais forte):
//   soma      := produto (("+" | "-") produto)*
//   produto   := sinal (("*" | "/") sinal | sinal colado: 2(3), 2pi, 3sqrt(4))*
//   sinal     := ("+" | "-") sinal | potencia
//   potencia  := posfixo ("^" sinal)?          (à direita: 2^3^2 = 2^9)
//   posfixo   := primario "%"*
//   primario  := número | constante | função argumento | "√" argumento | "(" soma ")"

export type ResultadoConta = { ok: true; valor: number } | { ok: false; erro: string };

const TETO_ENTRADA = 200;
const TETO_PROFUNDIDADE = 32;

type Token =
  | { t: "num"; v: number }
  | { t: "const"; v: number }
  | { t: "fn"; v: string }
  | { t: "op"; v: "+" | "-" | "*" | "/" | "^" }
  | { t: "(" }
  | { t: ")" }
  | { t: "%" }
  | { t: "raiz" };

const FUNCOES: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  raiz: Math.sqrt,
  sin: Math.sin,
  sen: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  tg: Math.tan,
  log: Math.log10,
  ln: Math.log,
  abs: Math.abs,
  exp: Math.exp,
};
const CONSTANTES: Record<string, number> = { pi: Math.PI, e: Math.E };
// Do nome mais longo ao mais curto: "exp" não vira "e" vezes "xp".
const NOMES = [...Object.keys(FUNCOES), ...Object.keys(CONSTANTES)].sort((a, b) => b.length - a.length);

class ErroConta extends Error {}

function falha(mensagem: string): never {
  throw new ErroConta(mensagem);
}

// Aceita a escrita de caderno: ×, ÷, dois-pontos, vírgula decimal, π, ² e ³.
function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[×·∙⋅]/g, "*")
    .replace(/÷|:/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/π/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/,/g, ".");
}

function tokens(texto: string): Token[] {
  const saida: Token[] = [];
  let i = 0;
  while (i < texto.length) {
    const c = texto[i]!;
    if (/\s/.test(c)) {
      i += 1;
      continue;
    }
    if (/[\d.]/.test(c)) {
      const numero = /^\d*\.?\d*/.exec(texto.slice(i))![0];
      if (numero === "." || /\.\d*\./.test(texto.slice(i, i + numero.length + 1))) falha("Número mal escrito");
      saida.push({ t: "num", v: Number(numero) });
      i += numero.length;
      continue;
    }
    if (c === "+" || c === "-" || c === "*" || c === "/" || c === "^") {
      saida.push({ t: "op", v: c });
      i += 1;
      continue;
    }
    if (c === "(" || c === "[") {
      saida.push({ t: "(" });
      i += 1;
      continue;
    }
    if (c === ")" || c === "]") {
      saida.push({ t: ")" });
      i += 1;
      continue;
    }
    if (c === "%") {
      saida.push({ t: "%" });
      i += 1;
      continue;
    }
    if (c === "√") {
      saida.push({ t: "raiz" });
      i += 1;
      continue;
    }
    if (/[a-z]/.test(c)) {
      const resto = texto.slice(i);
      const nome = NOMES.find((n) => resto.startsWith(n));
      if (nome) {
        saida.push(nome in FUNCOES ? { t: "fn", v: nome } : { t: "const", v: CONSTANTES[nome]! });
        i += nome.length;
        continue;
      }
      // "2x3" é como muita gente escreve vezes.
      if (c === "x") {
        saida.push({ t: "op", v: "*" });
        i += 1;
        continue;
      }
      falha(`Nome desconhecido: ${/^[a-z]+/.exec(resto)![0].slice(0, 12)}`);
    }
    falha(`Símbolo desconhecido: ${c}`);
  }
  return saida;
}

class Leitor {
  private i = 0;
  private profundidade = 0;

  constructor(private readonly lista: Token[]) {}

  private olhar(): Token | undefined {
    return this.lista[this.i];
  }

  private andar(): Token | undefined {
    const token = this.lista[this.i];
    this.i += 1;
    return token;
  }

  private ehOp(token: Token | undefined, ...ops: string[]): boolean {
    return token?.t === "op" && ops.includes(token.v);
  }

  // Teto de aninhamento: "-----1" ou "((((((" não estoura a pilha da recursão.
  private entrar() {
    this.profundidade += 1;
    if (this.profundidade > TETO_PROFUNDIDADE) falha("Conta aninhada demais");
  }

  ler(): number {
    if (!this.lista.length) falha("Expressão vazia");
    const valor = this.soma();
    const sobra = this.olhar();
    if (sobra?.t === ")") falha("Parêntese sem abrir");
    if (sobra) falha("Expressão inválida");
    return valor;
  }

  private soma(): number {
    let valor = this.produto();
    while (this.ehOp(this.olhar(), "+", "-")) {
      const op = this.andar() as { v: string };
      const direita = this.produto();
      valor = op.v === "+" ? valor + direita : valor - direita;
    }
    return valor;
  }

  // Multiplicação colada: o que vem a seguir começa um fator novo.
  private colado(): boolean {
    const proximo = this.olhar();
    return proximo?.t === "(" || proximo?.t === "fn" || proximo?.t === "const" || proximo?.t === "raiz";
  }

  private produto(): number {
    let valor = this.sinal();
    for (;;) {
      const proximo = this.olhar();
      if (this.ehOp(proximo, "*", "/")) {
        this.andar();
        const direita = this.sinal();
        if ((proximo as { v: string }).v === "/") {
          if (direita === 0) falha("Divisão por zero");
          valor /= direita;
        } else {
          valor *= direita;
        }
      } else if (this.colado()) {
        valor *= this.potencia();
      } else if (proximo?.t === "num") {
        falha("Falta um sinal entre os números");
      } else {
        return valor;
      }
    }
  }

  private sinal(): number {
    const proximo = this.olhar();
    if (this.ehOp(proximo, "+", "-")) {
      this.andar();
      this.entrar();
      const valor = this.sinal();
      this.profundidade -= 1;
      return (proximo as { v: string }).v === "-" ? -valor : valor;
    }
    return this.potencia();
  }

  private potencia(): number {
    const base = this.posfixo();
    if (!this.ehOp(this.olhar(), "^")) return base;
    this.andar();
    this.entrar();
    const expoente = this.sinal();
    this.profundidade -= 1;
    return base ** expoente;
  }

  private posfixo(): number {
    let valor = this.primario();
    while (this.olhar()?.t === "%") {
      this.andar();
      valor /= 100;
    }
    return valor;
  }

  // Argumento de função sem parêntese: "√9", "sen 30", "√-4" (dá erro de raiz).
  private argumento(): number {
    const proximo = this.olhar();
    if (this.ehOp(proximo, "+", "-")) {
      this.andar();
      const valor = this.argumento();
      return (proximo as { v: string }).v === "-" ? -valor : valor;
    }
    return this.posfixo();
  }

  private primario(): number {
    const token = this.andar();
    if (!token) falha("Expressão incompleta");
    if (token.t === "num" || token.t === "const") return token.v;
    if (token.t === "(") {
      this.entrar();
      if (this.olhar()?.t === ")") falha("Parênteses vazios");
      const valor = this.soma();
      if (this.andar()?.t !== ")") falha("Parêntese sem fechar");
      this.profundidade -= 1;
      return valor;
    }
    if (token.t === "fn" || token.t === "raiz") {
      const nome = token.t === "raiz" ? "sqrt" : token.v;
      if (!this.olhar()) falha("Expressão incompleta");
      this.entrar();
      const x = this.argumento();
      this.profundidade -= 1;
      if ((nome === "sqrt" || nome === "raiz") && x < 0) falha("Raiz de número negativo");
      if ((nome === "log" || nome === "ln") && x <= 0) falha("Logaritmo só de número positivo");
      return FUNCOES[nome]!(x);
    }
    if (token.t === ")") falha("Parêntese sem abrir");
    if (token.t === "%") falha("% sem número antes");
    return falha("Expressão incompleta");
  }
}

export function avaliar(expressao: string): ResultadoConta {
  if (typeof expressao !== "string") return { ok: false, erro: "Expressão vazia" };
  if (expressao.length > TETO_ENTRADA) return { ok: false, erro: "Conta longa demais" };
  try {
    const valor = new Leitor(tokens(normalizar(expressao.trim()))).ler();
    if (Number.isNaN(valor)) return { ok: false, erro: "Resultado indefinido" };
    if (!Number.isFinite(valor)) return { ok: false, erro: "Número grande demais" };
    return { ok: true, valor: Object.is(valor, -0) ? 0 : valor };
  } catch (erro) {
    if (erro instanceof ErroConta) return { ok: false, erro: erro.message };
    return { ok: false, erro: "Expressão inválida" };
  }
}

// Número para a tela, em pt-BR: vírgula decimal, até 10 algarismos significativos,
// sem separador de milhar (para dar para copiar de volta na conta).
export function formatarNumero(valor: number): string {
  if (Number.isNaN(valor)) return "indefinido";
  if (!Number.isFinite(valor)) return valor > 0 ? "infinito" : "-infinito";
  if (valor === 0) return "0";
  const arredondado = Number(valor.toPrecision(10));
  const absoluto = Math.abs(arredondado);
  if (absoluto >= 1e15 || absoluto < 1e-9) {
    const [mantissa, expoente] = arredondado.toExponential(9).split("e");
    const limpa = mantissa!.replace(/\.?0+$/, "").replace(".", ",");
    return `${limpa} × 10^${Number(expoente)}`;
  }
  return arredondado.toLocaleString("pt-BR", { maximumSignificantDigits: 10, useGrouping: false });
}
