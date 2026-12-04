// Sugere o domínio certo quando o e-mail tem um erro de digitação comum ("gmial.com", "hotmal.com").
// Só sugere; quem decide trocar é a pessoa.
const DOMINIOS = ["gmail.com", "hotmail.com", "outlook.com", "yahoo.com", "icloud.com", "live.com", "uol.com.br", "bol.com.br", "yahoo.com.br", "hotmail.com.br", "outlook.com.br"];

// Distância de Levenshtein com uma linha só da matriz.
function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, indice) => indice);
  for (let i = 1; i <= a.length; i++) {
    let anterior = linha[0]!;
    linha[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j]!;
      linha[j] = Math.min(linha[j]! + 1, linha[j - 1]! + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = guardado;
    }
  }
  return linha[b.length]!;
}

export function sugestaoDeEmail(email: string): string | null {
  const limpo = email.trim().toLowerCase();
  const arroba = limpo.lastIndexOf("@");
  if (arroba < 1 || arroba === limpo.length - 1) return null;
  const usuario = limpo.slice(0, arroba);
  const dominio = limpo.slice(arroba + 1);
  if (DOMINIOS.includes(dominio)) return null;
  let melhor: string | null = null;
  let menor = Infinity;
  for (const candidato of DOMINIOS) {
    const d = distancia(dominio, candidato);
    if (d < menor) {
      menor = d;
      melhor = candidato;
    }
  }
  // Até dois erros, e o domínio precisa ser parecido no tamanho: "empresa.com" não vira "gmail.com".
  if (!melhor || menor === 0 || menor > 2 || Math.abs(melhor.length - dominio.length) > 2) return null;
  return `${usuario}@${melhor}`;
}
