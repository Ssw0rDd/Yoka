const INICIO = /^\s*\{\s*"explanation"\s*:\s*"/u;
const TETO_BRUTO = 40_000;
const TETO_VISIVEL = 16_000;

export function explicacaoParcial(bruto: string): string | null {
  const inicio = INICIO.exec(bruto);
  if (!inicio) return null;
  const limite = Math.min(bruto.length, TETO_BRUTO);
  let fim = limite;
  let escapado = false;
  for (let i = inicio[0].length; i < limite; i += 1) {
    const caractere = bruto[i];
    if (escapado) {
      escapado = false;
    } else if (caractere === "\\") {
      escapado = true;
    } else if (caractere === '"') {
      fim = i;
      break;
    }
  }
  try {
    const texto = JSON.parse(`"${bruto.slice(inicio[0].length, fim)}"`);
    return typeof texto === "string" ? texto.slice(0, TETO_VISIVEL) : null;
  } catch {
    return null;
  }
}
