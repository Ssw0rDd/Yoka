import type { ChatPublico, ResumoChat } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import type { Nivel } from "@/lib/admin/nivel";
import type { IdPlano } from "@/lib/planos/planos";
import type { AtividadeVisual, MensagensEspera } from "@/lib/tutor/presenca";
import type { Entrada } from "@/lib/tutor/types";
import type { IdModelo, ModeloPublico } from "@/lib/tutor/modelos";
import type { Ferramenta } from "@/app/ui/ferramentas";

// Forma de GET /api/inicio (app/api/inicio/route.ts).
// teto: perguntas do dia = cota do plano + extras que o admin deu hoje.
export type PlanoInicio = { id: IdPlano; nome: string; restantes: number; teto: number; voz: boolean; emailSemanal: boolean };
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
  // Níveis de modelo, com liberado (o plano cobre) e ligado (o admin não desligou).
  modelos: ModeloPublico[];
  // O nível que vale agora: a escolha do perfil se o plano libera e está ligado; senão o melhor disponível.
  modelo: IdModelo;
};

// O que o estúdio entrega ao painel lateral de estudo.
export type PainelProps = {
  chat: ChatPublico;
  perfil: Perfil;
  plano: PlanoInicio;
  atividade: AtividadeVisual;
  // Um turno do tutor está em andamento (botões que gastam pergunta ficam travados).
  ocupado: boolean;
  // Roda um turno pelo estúdio: mostra o "pensando" no chat, trata cota, pausa e erro.
  // Resolve true quando o servidor gravou o turno.
  executar: (input: Entrada) => Promise<boolean>;
  // Aplica o chat confirmado depois de uma mutação direta (cartão, nó, desafio, revisão).
  aplicarChat: (chat: ChatPublico) => void;
  // Escreve e envia uma pergunta no chat, como se a pessoa tivesse digitado.
  perguntar: (texto: string) => void;
  aba: Ferramenta;
  mudarAba: (aba: Ferramenta) => void;
  fechar: () => void;
};

// O que o estúdio entrega à janela de preferências.
export type ConfiguracaoProps = {
  aberta: boolean;
  fechar: () => void;
  perfil: Perfil;
  plano: PlanoInicio;
  usuario: Inicio["usuario"];
  smtpConfigurado: boolean;
  // Recebe o perfil confirmado pelo servidor.
  aoSalvar: (perfil: Perfil) => void;
};
