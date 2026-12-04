import { nivelDe, textoDoAnuncio, type Nivel } from "./nivel";

// Ações em lote do painel de pessoas. A validação acontece toda antes de qualquer gravação.
export const LIMITE_LOTE = 100;
export const ACOES_LOTE = ["plano", "estender", "pausar", "retomar", "recado", "zerar"] as const;
export type AcaoLote = (typeof ACOES_LOTE)[number];

const PLANOS_PAGOS = new Set(["estudo", "foco", "tutor"]);
const DIA_MS = 86_400_000;

export type PedidoLote =
  | { acao: "plano"; ids: string[]; plano: "estudo" | "foco" | "tutor"; dias: number }
  | { acao: "estender"; ids: string[]; dias: number }
  | { acao: "pausar"; ids: string[]; motivo: string; horas: number | null }
  | { acao: "retomar"; ids: string[] }
  | { acao: "recado"; ids: string[]; texto: string; horas: number; nivel: Nivel }
  | { acao: "zerar"; ids: string[] };

export type ResultadoLote = { id: string; status: "ok" | "pulada" | "erro"; mensagem?: string };

function inteiroEntre(bruto: unknown, minimo: number, maximo: number): number | null {
  if (bruto === null || bruto === undefined || bruto === "") return null;
  const n = Number(bruto);
  return Number.isInteger(n) && n >= minimo && n <= maximo ? n : null;
}

// Devolve o pedido limpo ou a mensagem de erro para a pessoa ler.
export function lerLote(bruto: unknown): PedidoLote | string {
  if (!bruto || typeof bruto !== "object") return "Pedido incompleto.";
  const corpo = bruto as Record<string, unknown>;
  const acao = corpo.acao;
  if (typeof acao !== "string" || !(ACOES_LOTE as readonly string[]).includes(acao)) return "Ação desconhecida.";
  if (!Array.isArray(corpo.ids) || corpo.ids.length === 0) return "Escolha ao menos uma pessoa.";
  if (corpo.ids.length > LIMITE_LOTE) return `Escolha no máximo ${LIMITE_LOTE} pessoas por vez.`;
  if (!corpo.ids.every((id) => typeof id === "string" && id.length > 0 && id.length <= 80)) return "Lista de pessoas inválida.";
  // Tira repetidos para a mesma pessoa não receber a ação (e a auditoria) duas vezes.
  const ids = [...new Set(corpo.ids as string[])];

  switch (acao as AcaoLote) {
    case "plano": {
      if (typeof corpo.plano !== "string" || !PLANOS_PAGOS.has(corpo.plano)) return "Escolha Estudo, Foco ou Tutor.";
      const dias = inteiroEntre(corpo.dias, 1, 365);
      if (dias === null) return "O plano vale de 1 a 365 dias.";
      return { acao: "plano", ids, plano: corpo.plano as "estudo" | "foco" | "tutor", dias };
    }
    case "estender": {
      const dias = inteiroEntre(corpo.dias, 1, 365);
      if (dias === null) return "A extensão fica entre 1 e 365 dias.";
      return { acao: "estender", ids, dias };
    }
    case "pausar": {
      const pediuHoras = corpo.horas !== undefined && corpo.horas !== null && corpo.horas !== "";
      const horas = inteiroEntre(corpo.horas, 1, 8760);
      if (pediuHoras && horas === null) return "O prazo fica entre 1 hora e um ano, ou em branco.";
      if (corpo.motivo !== undefined && typeof corpo.motivo !== "string") return "Motivo inválido.";
      return { acao: "pausar", ids, motivo: typeof corpo.motivo === "string" ? corpo.motivo.slice(0, 400) : "", horas };
    }
    case "retomar":
      return { acao: "retomar", ids };
    case "recado": {
      const texto = textoDoAnuncio(corpo.texto);
      if (!texto) return "Escreva o recado (4 a 140 letras).";
      const horas = corpo.horas === undefined ? 24 : inteiroEntre(corpo.horas, 1, 168);
      if (horas === null) return "O recado fica de 1 a 168 horas.";
      return { acao: "recado", ids, texto, horas, nivel: nivelDe(corpo.nivel) };
    }
    case "zerar":
      return { acao: "zerar", ids };
  }
}

// Só o pedaço do DiarioArquivo que o lote usa.
export type DiarioLote = {
  pessoaExistente: (id: string) => { bloqueada: boolean } | null;
  planoDe: (id: string, agora?: number) => { id: string };
  definirPlano: (id: string, plano: "estudo" | "foco" | "tutor", ate: string | null, adminId: string) => void;
  estender: (id: string, dias: number, adminId: string, agora?: number) => string | null;
  bloquear: (id: string, bloqueada: boolean, adminId: string, extra?: { motivo?: string; horas?: number | null; agora?: number }) => void;
  bloqueioDe: (id: string, agora?: number) => unknown;
  publicarRecado: (id: string, texto: string, horas: number, nivel: unknown, adminId: string) => unknown;
  zerarCota: (id: string, adminId: string) => void;
};

// Aplica o lote item a item. Cada pessoa alterada ganha a própria linha de auditoria
// (os métodos do caderno anotam); quem não muda fica como "pulada", sem auditoria.
export function aplicarLote(diario: DiarioLote, pedido: PedidoLote, adminId: string, agora = Date.now()): ResultadoLote[] {
  return pedido.ids.map((id): ResultadoLote => {
    const pessoa = diario.pessoaExistente(id);
    if (!pessoa) return { id, status: "erro", mensagem: "Pessoa não encontrada." };
    switch (pedido.acao) {
      case "plano":
        // Validade conta a partir de agora, não soma com o que a pessoa já tinha; para somar existe "estender".
        diario.definirPlano(id, pedido.plano, new Date(agora + pedido.dias * DIA_MS).toISOString(), adminId);
        return { id, status: "ok" };
      case "estender": {
        if (diario.planoDe(id, agora).id === "livre") return { id, status: "pulada", mensagem: "O plano Livre não tem data para estender." };
        const erro = diario.estender(id, pedido.dias, adminId, agora);
        return erro ? { id, status: "erro", mensagem: erro } : { id, status: "ok" };
      }
      case "pausar":
        if (id === adminId) return { id, status: "pulada", mensagem: "Você não pode pausar a própria conta." };
        diario.bloquear(id, true, adminId, { motivo: pedido.motivo, horas: pedido.horas, agora });
        return { id, status: "ok" };
      case "retomar":
        // bloqueioDe solta sozinho a pausa que já venceu.
        if (!diario.bloqueioDe(id, agora)) return { id, status: "pulada", mensagem: "A conta não estava pausada." };
        diario.bloquear(id, false, adminId);
        return { id, status: "ok" };
      case "recado":
        return diario.publicarRecado(id, pedido.texto, pedido.horas, pedido.nivel, adminId)
          ? { id, status: "ok" }
          : { id, status: "erro", mensagem: "Não deu para publicar o recado." };
      case "zerar":
        diario.zerarCota(id, adminId);
        return { id, status: "ok" };
    }
  });
}