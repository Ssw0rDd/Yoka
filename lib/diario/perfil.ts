// Preferências de cada pessoa, guardadas no caderno em perfis[userId].
import { limparDias, type Dia } from "@/lib/rotina/dias";
import { limparTextoRotina } from "@/lib/rotina/texto";
import { tomValido, type Tom } from "@/lib/tutor/tom";
import { ehIdModelo, type IdModelo } from "@/lib/tutor/modelos";

export type Tema = "escuro" | "claro";
export type Letra = "p" | "m" | "g";

export type Perfil = {
  nome: string;
  tom: Tom;
  tema: Tema;
  jeito: string;
  temFoto: boolean;
  letra: Letra;
  exemplos: boolean;
  figuras: boolean;
  vozAuto: boolean;
  interromperAoFalar: boolean;
  rotinaTexto: string;
  rotinaDias: Dia[];
  rotinaEmail: boolean;
  rotinaEmailEm: number | null;
  rotinaEmailTentativaEm: number | null;
  // Nível de modelo escolhido. Ausente: o melhor que o plano libera. O servidor confere o plano a cada turno.
  modelo?: IdModelo;
};

export function perfilVazio(): Perfil {
  return {
    nome: "", tom: "padrao", tema: "escuro", jeito: "", temFoto: false, letra: "m",
    exemplos: true, figuras: true, vozAuto: false, interromperAoFalar: false,
    rotinaTexto: "", rotinaDias: [], rotinaEmail: false, rotinaEmailEm: null, rotinaEmailTentativaEm: null,
  };
}

function letraDe(valor: unknown): Letra {
  return valor === "p" || valor === "g" ? valor : "m";
}

// Aceita perfil antigo ou incompleto: campo ausente volta ao padrão, texto é cortado no limite.
export function normalizarPerfil(bruto: Partial<Perfil> | undefined): Perfil {
  const base = perfilVazio();
  if (!bruto) return base;
  return {
    nome: (bruto.nome ?? "").replace(/\s+/g, " ").trim().slice(0, 80),
    tom: tomValido(bruto.tom),
    tema: bruto.tema === "claro" ? "claro" : "escuro",
    jeito: (bruto.jeito ?? "").replace(/\s+/g, " ").trim().slice(0, 200),
    temFoto: Boolean(bruto.temFoto),
    letra: letraDe(bruto.letra),
    exemplos: bruto.exemplos === undefined ? base.exemplos : Boolean(bruto.exemplos),
    figuras: bruto.figuras === undefined ? base.figuras : Boolean(bruto.figuras),
    vozAuto: bruto.vozAuto === undefined ? base.vozAuto : Boolean(bruto.vozAuto),
    interromperAoFalar: bruto.interromperAoFalar === undefined ? base.interromperAoFalar : Boolean(bruto.interromperAoFalar),
    rotinaTexto: limparTextoRotina(bruto.rotinaTexto ?? base.rotinaTexto),
    rotinaDias: limparDias(bruto.rotinaDias ?? base.rotinaDias),
    rotinaEmail: Boolean(bruto.rotinaEmail),
    rotinaEmailEm: marcaDe(bruto.rotinaEmailEm),
    rotinaEmailTentativaEm: marcaDe(bruto.rotinaEmailTentativaEm),
    ...(ehIdModelo(bruto.modelo) ? { modelo: bruto.modelo } : {}),
  };
}

function marcaDe(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : null;
}
