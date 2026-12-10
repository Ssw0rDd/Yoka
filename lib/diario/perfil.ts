import { limparDias, type Dia } from "@/lib/rotina/dias";
import { limparTextoRotina } from "@/lib/rotina/texto";
import { tomValido, type Tom } from "@/lib/tutor/tom";
import { ehIdModelo, type IdModelo } from "@/lib/tutor/modelos";
import { lerCategorias, type CategoriaVestibular } from "@/lib/vestibular/categorias";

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
  interromperEscolhido?: boolean;
  rotinaTexto: string;
  rotinaDias: Dia[];
  rotinaEmail: boolean;
  rotinaEmailEm: number | null;
  rotinaEmailTentativaEm: number | null;
  modelo?: IdModelo;
  consenteResumoGeral: boolean;
  vestibulares: CategoriaVestibular[];
  vestibularVisto: boolean;
};

export function perfilVazio(): Perfil {
  return {
    nome: "", tom: "padrao", tema: "escuro", jeito: "", temFoto: false, letra: "m",
    exemplos: true, figuras: true, vozAuto: false, interromperAoFalar: true,
    rotinaTexto: "", rotinaDias: [], rotinaEmail: false, rotinaEmailEm: null, rotinaEmailTentativaEm: null,
    consenteResumoGeral: false,
    vestibulares: [],
    vestibularVisto: false,
  };
}

function letraDe(valor: unknown): Letra {
  return valor === "p" || valor === "g" ? valor : "m";
}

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
    interromperAoFalar: bruto.interromperEscolhido === true && bruto.interromperAoFalar !== undefined ? Boolean(bruto.interromperAoFalar) : base.interromperAoFalar,
    ...(bruto.interromperEscolhido === true ? { interromperEscolhido: true } : {}),
    rotinaTexto: limparTextoRotina(bruto.rotinaTexto ?? base.rotinaTexto),
    rotinaDias: limparDias(bruto.rotinaDias ?? base.rotinaDias),
    rotinaEmail: Boolean(bruto.rotinaEmail),
    rotinaEmailEm: marcaDe(bruto.rotinaEmailEm),
    rotinaEmailTentativaEm: marcaDe(bruto.rotinaEmailTentativaEm),
    consenteResumoGeral: bruto.consenteResumoGeral === true,
    vestibulares: lerCategorias(bruto.vestibulares),
    vestibularVisto: bruto.vestibularVisto === true,
    ...(ehIdModelo(bruto.modelo) ? { modelo: bruto.modelo } : {}),
  };
}

function marcaDe(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? valor : null;
}
