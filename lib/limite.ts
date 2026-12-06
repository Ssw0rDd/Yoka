type Janela = { tentativas: number[]; expiraEm: number };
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

export function permitir(usuario: string, limite = 20, janelaMs = 60_000) {
  const agora = Date.now();
  limparExpiradas(agora);
  const anteriores = marcas.get(usuario)?.tentativas ?? [];
  const recentes = anteriores.filter((marca) => agora - marca < janelaMs);
  marcas.delete(usuario);
  if (marcas.size >= MAX_CHAVES) marcas.delete(marcas.keys().next().value!);
  if (recentes.length >= limite) {
    marcas.set(usuario, { tentativas: recentes, expiraEm: recentes.at(-1)! + janelaMs });
    return false;
  }
  recentes.push(agora);
  marcas.set(usuario, { tentativas: recentes, expiraEm: agora + janelaMs });
  return true;
}

export function estourou(usuario: string, limite = 20, janelaMs = 60_000) {
  const agora = Date.now();
  const recentes = (marcas.get(usuario)?.tentativas ?? []).filter((marca) => agora - marca < janelaMs);
  return recentes.length >= limite;
}

export function esquecerLimite(usuario?: string) {
  if (usuario) marcas.delete(usuario);
  else marcas.clear();
}
