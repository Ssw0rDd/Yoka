// Limite de tentativas em memória, janela deslizante por chave. Vale só dentro deste processo:
// reiniciar zera tudo, e com mais de uma instância cada uma conta a sua parte.
type Janela = { tentativas: number[]; expiraEm: number };
const marcas = new Map<string, Janela>();
// Teto para uma enxurrada de chaves novas (IPs, e-mails inventados) não crescer a memória sem fim.
const MAX_CHAVES = 50_000;
let ultimaLimpeza = 0;

// Varre o mapa no máximo uma vez por minuto; varrer a cada chamada custaria caro com o mapa cheio.
function limparExpiradas(agora: number) {
  if (agora - ultimaLimpeza < 60_000) return;
  ultimaLimpeza = agora;
  for (const [chave, janela] of marcas) {
    if (janela.expiraEm <= agora) marcas.delete(chave);
  }
}

// usuario é qualquer chave: ID, e-mail, IP ou um prefixo de ação ("criar-conta").
// Tentativa recusada não entra na conta, então insistir não estica o bloqueio.
export function permitir(usuario: string, limite = 20, janelaMs = 60_000) {
  const agora = Date.now();
  limparExpiradas(agora);
  const anteriores = marcas.get(usuario)?.tentativas ?? [];
  const recentes = anteriores.filter((marca) => agora - marca < janelaMs);
  // Atualiza a ordem para descartar primeiro uma chave antiga se o mapa lotar.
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

// Só olha: diz se a chave já bateu no limite, sem gastar uma tentativa.
export function estourou(usuario: string, limite = 20, janelaMs = 60_000) {
  const agora = Date.now();
  const recentes = (marcas.get(usuario)?.tentativas ?? []).filter((marca) => agora - marca < janelaMs);
  return recentes.length >= limite;
}

export function esquecerLimite(usuario?: string) {
  if (usuario) marcas.delete(usuario);
  else marcas.clear();
}
