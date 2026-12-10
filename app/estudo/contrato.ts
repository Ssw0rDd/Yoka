import type { ChatPublico, ResumoChat } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import type { Nivel } from "@/lib/admin/nivel";
import type { IdPlano } from "@/lib/planos/planos";
import type { AtividadeVisual, MensagensEspera } from "@/lib/tutor/presenca";
import type { Entrada } from "@/lib/tutor/types";
import type { IdModelo, ModeloPublico } from "@/lib/tutor/modelos";
import type { Ferramenta } from "@/app/ui/ferramentas";
import type { OfensivaCurta } from "@/lib/preparo/ofensiva-curta";

export type PlanoInicio = { id: IdPlano; nome: string; restantes: number; teto: number; voz: boolean; emailSemanal: boolean; liberado?: boolean };
export type AvisoInicio = { id: string; texto: string; nivel: Nivel };
export type Inicio = {
  usuario: { id: string; nome: string; email: string; admin: boolean };
  chats: ResumoChat[];
  perfil: Perfil;
  plano: PlanoInicio;
  smtpConfigurado: boolean;
  anuncio: AvisoInicio | null;
  recado: AvisoInicio | null;
  mensagensEspera: MensagensEspera;
  atividadeVisual: AtividadeVisual;
  modelos: ModeloPublico[];
  modelo: IdModelo;
  ofensiva: OfensivaCurta;
};

export type PainelProps = {
  chat: ChatPublico;
  perfil: Perfil;
  plano: PlanoInicio;
  atividade: AtividadeVisual;
  ocupado: boolean;
  executar: (input: Entrada) => Promise<boolean>;
  aplicarChat: (chat: ChatPublico) => void;
  perguntar: (texto: string) => void;
  aba: Ferramenta;
  mudarAba: (aba: Ferramenta) => void;
  fechar: () => void;
};

export type ConfiguracaoProps = {
  aberta: boolean;
  fechar: () => void;
  perfil: Perfil;
  plano: PlanoInicio;
  usuario: Inicio["usuario"];
  smtpConfigurado: boolean;
  aoSalvar: (perfil: Perfil) => void;
};
