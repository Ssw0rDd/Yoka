// Paginação e busca comuns às listas do painel (pessoas, registros, auditoria, exportação).
export type ConsultaAdmin = { pagina: number; tamanho: number; termo: string };

// null quando a query foge do formato; a rota responde 400 em vez de corrigir calada.
// O termo já sai sem acento e em minúsculas, para a busca casar "joao" com "João".
export function lerConsultaAdmin(req: Request): ConsultaAdmin | null {
  const busca = new URL(req.url).searchParams;
  const paginaBruta = busca.get("pagina") ?? "1";
  const tamanhoBruto = busca.get("tamanho") ?? "20";
  const termo = (busca.get("q") ?? "").trim();
  if (!/^[1-9]\d{0,4}$/.test(paginaBruta) || !/^[1-9]\d{0,2}$/.test(tamanhoBruto) || termo.length > 100) return null;
  const tamanho = Number(tamanhoBruto);
  if (tamanho > 100) return null;
  return { pagina: Number(paginaBruta), tamanho, termo: termo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR") };
}

export function coincide(consulta: ConsultaAdmin, ...campos: string[]) {
  return !consulta.termo || campos.some((campo) => campo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").includes(consulta.termo));
}

export function paginaDe<T>(itens: T[], consulta: ConsultaAdmin) {
  const total = itens.length;
  const inicio = (consulta.pagina - 1) * consulta.tamanho;
  return { itens: itens.slice(inicio, inicio + consulta.tamanho), pagina: consulta.pagina, tamanho: consulta.tamanho, total, paginas: Math.ceil(total / consulta.tamanho) };
}
