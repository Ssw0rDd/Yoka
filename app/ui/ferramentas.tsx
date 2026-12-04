import { ClipboardList, Layers, Library, ScrollText, TrendingUp, Trophy, Waypoints, type LucideIcon } from "lucide-react";
import { IconeEstudo } from "./icones-estudo";

export type Ferramenta = "resumo" | "fontes" | "mapa" | "prova" | "cartoes" | "progresso" | "desafio";

// A ordem aqui é a ordem das abas no painel de estudo (e das setas do teclado).
export const FERRAMENTAS: { id: Ferramenta; nome: string; descricao: string; Icone: LucideIcon; cor: string }[] = [
  { id: "resumo", nome: "Resumo", descricao: "O essencial do que vocês viram", Icone: ScrollText, cor: "var(--c-resumo)" },
  { id: "fontes", nome: "Fontes", descricao: "De onde vieram as informações", Icone: Library, cor: "var(--c-fontes)" },
  { id: "mapa", nome: "Mapa", descricao: "Como as ideias se ligam", Icone: Waypoints, cor: "var(--c-mapa)" },
  { id: "prova", nome: "Prova", descricao: "Teste o que você aprendeu", Icone: ClipboardList, cor: "var(--c-prova)" },
  { id: "cartoes", nome: "Cartões", descricao: "Revise na hora certa de lembrar", Icone: Layers, cor: "var(--c-cartoes)" },
  { id: "progresso", nome: "Progresso", descricao: "Como você está evoluindo", Icone: TrendingUp, cor: "var(--c-progresso)" },
  { id: "desafio", nome: "Desafio", descricao: "Um desafio rápido para fixar", Icone: Trophy, cor: "var(--c-desafio)" },
];

export function Ladrilho({ ferramenta, tamanho = 32 }: { ferramenta: Ferramenta; tamanho?: number }) {
  return (
    <span className="y-ladrilho" data-ferramenta={ferramenta} style={{ width: tamanho, height: tamanho }} aria-hidden="true">
      <IconeEstudo ferramenta={ferramenta} tamanho={Math.round(tamanho * 0.55)} ativo />
    </span>
  );
}
