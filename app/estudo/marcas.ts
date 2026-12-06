export type Marca = { mensagemId: string; texto: string };

const CHAVE = (chatId: string) => `yoka-marcas:${chatId}`;
const TETO = 200;

export function lerMarcas(chatId: string): Marca[] {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(CHAVE(chatId)) ?? "[]") as unknown;
    if (!Array.isArray(bruto)) return [];
    return bruto
      .filter((item): item is Marca => typeof item?.mensagemId === "string" && typeof item?.texto === "string" && item.texto.length > 0)
      .slice(0, TETO);
  } catch {
    return [];
  }
}

export function gravarMarcas(chatId: string, marcas: Marca[]) {
  try {
    window.localStorage.setItem(CHAVE(chatId), JSON.stringify(marcas.slice(-TETO)));
  } catch {
  }
}

export function normalizarTrecho(texto: string): string {
  return texto.replace(/\s+/g, " ").trim().slice(0, 600);
}

export function intervaloDoTexto(raiz: Element, procurado: string): Range | null {
  const alvo = normalizarTrecho(procurado);
  if (!alvo) return null;
  const nos: Text[] = [];
  const andar = raiz.ownerDocument.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let no = andar.nextNode(); no; no = andar.nextNode()) nos.push(no as Text);
  let corrido = "";
  const origem: { no: Text; pos: number }[] = [];
  let espacoAntes = true;
  for (const no of nos) {
    const dado = no.data;
    for (let pos = 0; pos < dado.length; pos++) {
      const letra = dado[pos]!;
      if (/\s/.test(letra)) {
        if (espacoAntes) continue;
        corrido += " ";
        origem.push({ no, pos });
        espacoAntes = true;
      } else {
        corrido += letra;
        origem.push({ no, pos });
        espacoAntes = false;
      }
    }
  }
  const inicio = corrido.indexOf(alvo);
  if (inicio < 0) return null;
  const primeiro = origem[inicio]!;
  const ultimo = origem[inicio + alvo.length - 1]!;
  const intervalo = raiz.ownerDocument.createRange();
  intervalo.setStart(primeiro.no, primeiro.pos);
  intervalo.setEnd(ultimo.no, ultimo.pos + 1);
  return intervalo;
}
