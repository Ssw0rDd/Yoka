import type { Manutencao } from "@/lib/admin/manutencao";
import type { ResultadoLote } from "@/lib/admin/lote";
import type { NotaInterna } from "@/lib/admin/nota";
import type { TipoLog } from "@/lib/admin/log";
import type { DiaAtividade, EntradaLinha, TipoLinha } from "@/lib/admin/linha";
import type { Anuncio, Auditoria, Pagamento, Pessoa } from "@/lib/planos/pessoa";
import type { IdPlano } from "@/lib/planos/planos";
import type { AtividadeVisual, MensagensEspera } from "@/lib/tutor/presenca";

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

export type EstadoAdmin = {
  pagamentos: Pagamento[];
  auditoria: Auditoria[];
  nomes: Record<string, string>;
  anuncio: Anuncio | null;
  visao: VisaoAdmin;
  precos: PrecoAdmin[];
  mensagensEspera: MensagensEspera;
  atividadeVisual: AtividadeVisual;
  manutencao: Manutencao;
  liberacao?: { tutorParaTodos: boolean; em: string | null; por: string | null };
  registrosPorTipo: Partial<Record<TipoLog, number>>;
  servicos?: { emailReset: boolean };
};

export type FichaPessoa = {
  pessoa: PessoaAdmin | null;
  nota: NotaInterna | null;
  extrasHoje: number;
  temSenha: boolean;
  resetDisponivel: boolean;
  nomes: Record<string, string>;
};

export type RespostaLote = { resultados: ResultadoLote[]; ok: number; puladas: number; erros: number };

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
export type ContaKafoxAdmin = {
  conta: number;
  chave: number;
  chavesNaConta: number;
  enviosUltimaHora: number;
  carga: number;
  descansandoAte: number | null;
  modelosDescansando: { modelo: string; ate: number }[];
  semCota: { modelo: string; ate: number }[];
  semCotaDoDiaAte: number | null;
  reserva: boolean;
};
export type SaudeModeloAdmin = {
  modelo: string;
  tentativas: number;
  falhas: number;
  porCategoria: Record<string, number>;
  latenciaMs: Record<string, number>;
  falhando: boolean;
  quarentenaAte: number | null;
};
export type RespostaModelos = { modelos: ModeloAdmin[]; contas?: ContaKafoxAdmin[]; saude?: SaudeModeloAdmin[] };

export type Pagina<T> = { itens: T[]; pagina: number; tamanho: number; total: number; paginas: number };

export type PaginaComNomes<T> = Pagina<T> & { nomes?: Record<string, string> };

export type LinhaDoTempo = Pagina<EntradaLinha> & {
  porTipo: Partial<Record<TipoLinha, number>>;
  atividade: DiaAtividade[];
  nomes: Record<string, string>;
};
