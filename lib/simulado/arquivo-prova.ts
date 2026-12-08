import { createHash } from "node:crypto";
import path from "node:path";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { caminhoDoCaderno } from "@/lib/diario/arquivo";
import { cifrar, decifrar } from "@/lib/diario/cifra";
import { lerQuestao, type QuestaoSimulado } from "@/lib/diario/preparo";
import type { Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import { ehMateria } from "@/lib/vestibular/catalogo";
import type { Vaga } from "./questoes";

export type ConteudoProva = {
  vagas: Vaga[];
  itens: (QuestaoSimulado | null)[];
  respostas?: Resposta[];
  resultados?: ResultadoQuestao[];
};

const ID = /^[a-z0-9-]{6,60}$/;

function pastaDe(userId: string) {
  const nome = createHash("sha256").update(userId).digest("hex");
  return path.join(path.dirname(caminhoDoCaderno()), "provas", nome);
}

function caminho(userId: string, id: string) {
  if (!ID.test(id)) throw new Error("id de prova inválido");
  return path.join(pastaDe(userId), `${id}.bin`);
}

export async function gravarConteudo(userId: string, id: string, conteudo: ConteudoProva): Promise<void> {
  const arquivo = caminho(userId, id);
  await mkdir(path.dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temporario, cifrar(JSON.stringify(conteudo)));
  await rename(temporario, arquivo);
}

export async function lerConteudo(userId: string, id: string): Promise<ConteudoProva | null> {
  if (!ID.test(id)) return null;
  try {
    const bruto = JSON.parse(decifrar(await readFile(caminho(userId, id)))) as Record<string, unknown>;
    const vagas = (Array.isArray(bruto.vagas) ? bruto.vagas : []).flatMap((item): Vaga[] => {
      const v = (item ?? {}) as Record<string, unknown>;
      if (!ehMateria(v.materia)) return [];
      return [{ materia: v.materia, estilo: typeof v.estilo === "string" ? v.estilo.slice(0, 20) : "", ...(typeof v.tema === "string" && v.tema ? { tema: v.tema.slice(0, 80) } : {}) }];
    });
    const itens = vagas.map((_, i) => (Array.isArray(bruto.itens) ? lerQuestao(bruto.itens[i]) : null));
    return {
      vagas,
      itens,
      ...(Array.isArray(bruto.respostas) ? { respostas: bruto.respostas as Resposta[] } : {}),
      ...(Array.isArray(bruto.resultados) ? { resultados: bruto.resultados as ResultadoQuestao[] } : {}),
    };
  } catch {
    return null;
  }
}

export async function apagarConteudo(userId: string, id: string): Promise<void> {
  if (!ID.test(id)) return;
  await rm(caminho(userId, id), { force: true }).catch(() => {});
}

export async function apagarProvasDoUsuario(userId: string): Promise<void> {
  await rm(pastaDe(userId), { recursive: true, force: true }).catch(() => {});
}
