type Janela = { instantes: number[]; pesos: number[]; expiraEm: number };
const marcas = new Map<string, Janela>();
const MAX_CHAVES = 50_000;
let ultimaLimpeza = 0;

function limparExpiradas(agora: number) {
  if (agora - ultimaLimpeza < 60_000) return;
  ultimaLimpeza = agora;
  for (const [chave, janela] of marcas) {
    if (janela.expiraEm <= agora) marcas.delete(chave);
  }
}

function recentes(usuario: string, agora: number, janelaMs: number) {
  const janela = marcas.get(usuario);
  const instantes: number[] = [];
  const pesos: number[] = [];
  let soma = 0;
  janela?.instantes.forEach((instante, indice) => {
    if (agora - instante >= janelaMs) return;
    const peso = janela.pesos[indice]!;
    instantes.push(instante);
    pesos.push(peso);
    soma += peso;
  });
  return { instantes, pesos, soma };
}

export function permitir(usuario: string, limite = 20, janelaMs = 60_000, peso = 1) {
  if (!Number.isFinite(peso) || peso < 0) return false;
  const agora = Date.now();
  limparExpiradas(agora);
  const { instantes, pesos, soma } = recentes(usuario, agora, janelaMs);
  marcas.delete(usuario);
  if (marcas.size >= MAX_CHAVES) marcas.delete(marcas.keys().next().value!);
  if (soma >= limite) {
    marcas.set(usuario, { instantes, pesos, expiraEm: instantes.at(-1)! + janelaMs });
    return false;
  }
  instantes.push(agora);
  pesos.push(peso);
  marcas.set(usuario, { instantes, pesos, expiraEm: agora + janelaMs });
  return true;
}

export function estourou(usuario: string, limite = 20, janelaMs = 60_000) {
  return recentes(usuario, Date.now(), janelaMs).soma >= limite;
}

export function esquecerLimite(usuario?: string) {
  if (usuario) marcas.delete(usuario);
  else marcas.clear();
}
