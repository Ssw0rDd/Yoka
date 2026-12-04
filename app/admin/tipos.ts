import type { Manutencao } from "@/lib/admin/manutencao";
import type { ResultadoLote } from "@/lib/admin/lote";
import type { NotaInterna } from "@/lib/admin/nota";
import type { TipoLog } from "@/lib/admin/log";
import type { DiaAtividade, EntradaLinha, TipoLinha } from "@/lib/admin/linha";
import type { Anuncio, Auditoria, Pagamento, Pessoa } from "@/lib/planos/pessoa";
import type { IdPlano } from "@/lib/planos/planos";
import type { AtividadeVisual, MensagensEspera } from "@/lib/tutor/presenca";

// Forma de GET /api/admin/pessoas (itens).
export type PessoaAdmin = Pessoa & { planoAtual: IdPlano; usadasHoje: number; tetoHoje: number };

export type PrecoAdmin = {
  id: "estudo" | "foco" | "tutor";
  nome: string;
  precoCentavos: number;
  percentual: number;
  ate: string | null;
  precoFinal: number;
};

export type UsoHoje = Record<IdPlano, { perguntas: number; pessoas: number }>;

export type VisaoAdmin = {
  pessoas: number;
  porPlano: Record<IdPlano, number>;
  perguntasHoje: number;
  bloqueadas: number;
  receitaCentavos: number;
  pagos: number;
  usoHoje: UsoHoje;
};

// Forma de GET /api/admin (app/api/admin/route.ts): só o resumo.
// Pessoas, registros e auditoria completos vêm das rotas paginadas.
export type EstadoAdmin = {
  pagamentos: Pagamento[];
  auditoria: Auditoria[];
  // Nome legível dos IDs que aparecem em pagamentos e auditoria.
  nomes: Record<string, string>;
  anuncio: Anuncio | null;
  visao: VisaoAdmin;
  precos: PrecoAdmin[];
  mensagensEspera: MensagensEspera;
  atividadeVisual: AtividadeVisual;
  manutencao: Manutencao;
  // Eventos dos últimos 7 dias por tipo.
  registrosPorTipo: Partial<Record<TipoLog, number>>;
  // O que o servidor consegue fazer agora (ex.: mandar e-mail de redefinição).
  servicos?: { emailReset: boolean };
};

// Forma de GET /api/admin/pessoas/:id.
export type FichaPessoa = {
  pessoa: PessoaAdmin | null;
  nota: NotaInterna | null;
  extrasHoje: number;
  temSenha: boolean;
  resetDisponivel: boolean;
  nomes: Record<string, string>;
};

// Forma de POST /api/admin/pessoas/lote.
export type RespostaLote = { resultados: ResultadoLote[]; ok: number; puladas: number; erros: number };

// Forma de GET /api/admin/modelos (contrato da camada de modelos).
export type IdModeloAdmin = "yoka-leve" | "yoka-agil" | "yoka-pro" | "yoka-max";
export type UsoPorModelo = { modelo: string; chamadas: number; falhas: number; msMedio: number };
export type ModeloAdmin = {
  id: IdModeloAdmin;
  nome: string;
  planoMinimo: string;
  ligado: boolean;
  cadeia: string[];
  uso: { chamadas: number; falhas: number; msMedio: number; porModelo: UsoPorModelo[] };
};
export type RespostaModelos = { modelos: ModeloAdmin[] };

export type Pagina<T> = { itens: T[]; pagina: number; tamanho: number; total: number; paginas: number };

export type PaginaComNomes<T> = Pagina<T> & { nomes?: Record<string, string> };

// Forma de GET /api/admin/pessoas/:id/registros.
export type LinhaDoTempo = Pagina<EntradaLinha> & {
  porTipo: Partial<Record<TipoLinha, number>>;
  atividade: DiaAtividade[];
  nomes: Record<string, string>;
};
