// Registros do sistema que o painel lista: tipos aceitos, rótulos e a limpeza do detalhe antes de gravar.
// Tipo fora desta lista é descartado na leitura do disco.
export const TIPOS_LOG = [
  "gateway",
  "tutor-falha",
  "email-falha",
  "login",
  "login-recusado",
  "cadastro",
  "reset",
  "turno",
  "cota",
  "voz",
  "checkout",
  "pagamento",
  "webhook-recusado",
  "manutencao",
  "link-prova",
  "modelo",
] as const;

export type TipoLog = (typeof TIPOS_LOG)[number];

export const ROTULO_LOG: Record<TipoLog, string> = {
  gateway: "Falha de modelo",
  "tutor-falha": "Falha do tutor",
  "email-falha": "Falha de e-mail",
  login: "Entrada",
  "login-recusado": "Login recusado",
  cadastro: "Cadastro",
  reset: "Troca de senha",
  turno: "Pergunta",
  cota: "Cota esgotada",
  voz: "Voz",
  checkout: "Checkout",
  pagamento: "Pagamento",
  "webhook-recusado": "Webhook recusado",
  manutencao: "Manutenção",
  "link-prova": "Link de prova",
  modelo: "Uso de modelo",
};

// Ações da auditoria (lib/diario/arquivo.ts, anotar).
export const ROTULO_ACAO: Record<string, string> = {
  anuncio: "Anúncio",
  "atividade-visual": "Indicador de atividade",
  bloquear: "Pausou conta",
  desbloquear: "Soltou conta",
  cota: "Zerou cota",
  desconto: "Desconto",
  estender: "Estendeu validade",
  manutencao: "Manutenção",
  modelo: "Ligou/desligou modelo",
  "mensagens-espera": "Frases de espera",
  plano: "Trocou plano",
  recado: "Recado individual",
  sessao: "Encerrou sessões",
  extras: "Deu perguntas extras",
  nota: "Nota interna",
  "reset-senha": "Enviou redefinição de senha",
  exportar: "Exportou CSV",
};

// `userId` existe quando o evento pertence a uma pessoa; falhas globais ficam sem dono.
export type Registro = { id: string; em: string; tipo: TipoLog; detalhe: string; userId?: string };

// Pega "chave: valor" ou "chave=valor" de coisas sensíveis e qualquer "Bearer xxx" solto.
const SEGREDO =
  /(?:senha|password|authorization|data_key|api[_-]?key|cookie|prompt|token)\s*[:=]\s*(?:bearer\s+)?\S+|bearer\s+\S+/gi;

// Corta segredo, junta espaços e limita a 200 letras. Roda na gravação e de novo na leitura do disco.
export function detalheDoLog(bruto: string) {
  return bruto.replace(SEGREDO, "[omitido]").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function tipoDoLog(bruto: unknown): TipoLog | null {
  return (TIPOS_LOG as readonly string[]).includes(String(bruto)) ? (bruto as TipoLog) : null;
}

function donoValido(userId: unknown): userId is string {
  return typeof userId === "string" && userId.length > 0 && userId.length <= 80;
}

export function registroDe(tipo: TipoLog, detalhe: string, agora = Date.now(), userId?: string): Registro {
  const registro: Registro = {
    id: crypto.randomUUID(),
    em: new Date(agora).toISOString(),
    tipo,
    detalhe: detalheDoLog(detalhe),
  };
  if (donoValido(userId)) registro.userId = userId;
  return registro;
}

// Lê um registro vindo do disco. Descarta o que não tem forma conhecida.
export function registroLido(bruto: unknown): Registro | null {
  if (!bruto || typeof bruto !== "object") return null;
  const item = bruto as Partial<Registro>;
  const tipo = tipoDoLog(item.tipo);
  if (!tipo || typeof item.id !== "string" || !item.id || typeof item.em !== "string" || !Number.isFinite(Date.parse(item.em))) return null;
  const registro: Registro = { id: item.id, em: item.em, tipo, detalhe: typeof item.detalhe === "string" ? detalheDoLog(item.detalhe) : "" };
  if (donoValido(item.userId)) registro.userId = item.userId;
  return registro;
}

// Registro de uso de modelo (tipo "modelo"): uma linha por tentativa do gateway, ok ou falha.
// detalhe = `${funcao}|${modeloKafox}|${ms}|${"ok" | "falha"}|${nivel ou "-"}`. O nível só aparece
// nas funções que usam a cadeia do nível escolhido (escrita, prova, correção...); bastidor leva "-".
// Nunca leva texto do pedido ou da resposta.
export type UsoDoRegistro = { funcao: string; modelo: string; ms: number; ok: boolean; nivel: string | null };

export function detalheDeUso(uso: UsoDoRegistro): string {
  // "|" é o separador; dentro de um campo vira "/" para não quebrar a leitura.
  const limpo = (texto: string) => texto.replaceAll("|", "/").trim();
  return [
    limpo(uso.funcao),
    limpo(uso.modelo),
    String(Math.max(0, Math.round(uso.ms))),
    uso.ok ? "ok" : "falha",
    uso.nivel ? limpo(uso.nivel) : "-",
  ].join("|");
}

export function lerDetalheDeUso(detalhe: string): UsoDoRegistro | null {
  const partes = detalhe.split("|");
  if (partes.length !== 5) return null;
  const [funcao, modelo, ms, resultado, nivel] = partes as [string, string, string, string, string];
  if (!funcao || !modelo || !/^\d{1,9}$/.test(ms) || (resultado !== "ok" && resultado !== "falha")) return null;
  return { funcao, modelo, ms: Number(ms), ok: resultado === "ok", nivel: nivel && nivel !== "-" ? nivel : null };
}
