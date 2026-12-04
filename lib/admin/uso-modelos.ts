import { lerDetalheDeUso, type Registro } from "./log";
import { MODELOS, MODELO_BASE, type IdModelo } from "@/lib/tutor/modelos";
import type { IdPlano } from "@/lib/planos/planos";

export const JANELA_USO_MS = 7 * 86_400_000;

export type UsoDeModelo = { modelo: string; chamadas: number; falhas: number; msMedio: number };
export type UsoDoNivel = { chamadas: number; falhas: number; msMedio: number; porModelo: UsoDeModelo[] };
export type NivelNoPainel = {
  id: IdModelo;
  nome: string;
  planoMinimo: IdPlano;
  ligado: boolean;
  cadeia: string[];
  uso: UsoDoNivel;
};

type Soma = { chamadas: number; falhas: number; ms: number };

const media = (soma: Soma) => (soma.chamadas ? Math.round(soma.ms / soma.chamadas) : 0);

// Junta os registros "modelo" (uma linha por tentativa) por nível e, dentro dele, por modelo da Kafox.
// Tentativas de bastidor (nível "-") não entram em nenhum nível.
export function usoPorNivel(registros: readonly Registro[]): Record<IdModelo, UsoDoNivel> {
  const niveis = new Map<string, { total: Soma; porModelo: Map<string, Soma> }>();
  for (const registro of registros) {
    if (registro.tipo !== "modelo") continue;
    const uso = lerDetalheDeUso(registro.detalhe);
    if (!uso?.nivel) continue;
    let nivel = niveis.get(uso.nivel);
    if (!nivel) {
      nivel = { total: { chamadas: 0, falhas: 0, ms: 0 }, porModelo: new Map() };
      niveis.set(uso.nivel, nivel);
    }
    let porModelo = nivel.porModelo.get(uso.modelo);
    if (!porModelo) {
      porModelo = { chamadas: 0, falhas: 0, ms: 0 };
      nivel.porModelo.set(uso.modelo, porModelo);
    }
    for (const soma of [nivel.total, porModelo]) {
      soma.chamadas += 1;
      if (!uso.ok) soma.falhas += 1;
      soma.ms += uso.ms;
    }
  }
  const saida = {} as Record<IdModelo, UsoDoNivel>;
  for (const { id } of MODELOS) {
    const nivel = niveis.get(id);
    saida[id] = nivel
      ? {
        chamadas: nivel.total.chamadas,
        falhas: nivel.total.falhas,
        msMedio: media(nivel.total),
        porModelo: [...nivel.porModelo.entries()]
          .map(([modelo, soma]) => ({ modelo, chamadas: soma.chamadas, falhas: soma.falhas, msMedio: media(soma) }))
          .sort((a, b) => b.chamadas - a.chamadas || a.modelo.localeCompare(b.modelo)),
      }
      : { chamadas: 0, falhas: 0, msMedio: 0, porModelo: [] };
  }
  return saida;
}

// O modelo base fica sempre ligado, mesmo que apareça na lista de desligados.
export function painelDeModelos(desligados: readonly IdModelo[], registros: readonly Registro[]): NivelNoPainel[] {
  const uso = usoPorNivel(registros);
  return MODELOS.map((modelo) => ({
    id: modelo.id,
    nome: modelo.nome,
    planoMinimo: modelo.planoMinimo,
    ligado: modelo.id === MODELO_BASE || !desligados.includes(modelo.id),
    cadeia: [...modelo.cadeia],
    uso: uso[modelo.id],
  }));
}
