"use client";

import { GraduationCap, PenLine } from "lucide-react";
import { useEffect, useState } from "react";
import { apiPreparo, type DataProva } from "@/lib/cliente/preparo";
import type { VestibularChat } from "@/lib/diario/diario";
import { MATERIAS, exameDe } from "@/lib/vestibular/catalogo";
import { Contagem } from "./comum";
import css from "./preparo.module.css";

let datasEmCache: Promise<Record<string, DataProva>> | null = null;
function datasDasProvas() {
  datasEmCache ??= apiPreparo.datas().then((resposta) => resposta.datas).catch(() => {
    datasEmCache = null;
    return {};
  });
  return datasEmCache;
}

function diasAteLivre(data: string | undefined): number | null {
  if (!data) return null;
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  return Math.round((Date.parse(`${data}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000);
}

export function FaixaVestibular({
  vestibular,
  perguntar,
  ocupado,
  abrirRedacao,
}: {
  vestibular: VestibularChat;
  perguntar: (texto: string) => void;
  ocupado: boolean;
  abrirRedacao?: () => void;
}) {
  const [datas, setDatas] = useState<Record<string, DataProva>>({});
  useEffect(() => {
    let vivo = true;
    void datasDasProvas().then((valor) => vivo && setDatas(valor));
    return () => {
      vivo = false;
    };
  }, []);
  const exame = exameDe(vestibular.exame);
  const materia = MATERIAS[vestibular.materia];
  if (!exame || !materia) return null;
  const sigla = exame.id === "outro" ? vestibular.nomeLivre ?? "Concurso" : exame.sigla;
  const dias = exame.id === "outro" ? diasAteLivre(vestibular.dataLivre) : datas[exame.id]?.dias ?? null;
  const atalhos = [
    { rotulo: "O que mais cai", texto: `O que mais cai de ${materia.nome} no ${sigla}? Me mostra os temas por ordem de importância e por onde começar.` },
    { rotulo: "Questão no estilo", texto: `Me passa uma questão de ${materia.nome} no estilo do ${sigla}, sem a resposta, para eu tentar.` },
    { rotulo: "Revisão rápida", texto: `Faz uma revisão rápida dos temas de ${materia.nome} que mais caem no ${sigla}, em tópicos curtos.` },
  ];
  return (
    <div className={css.faixa} role="region" aria-label="Preparatório deste chat">
      <strong><GraduationCap size={15} aria-hidden="true" /> {sigla} · {materia.nome}</strong>
      {dias !== null || exame.id !== "outro" ? <Contagem dias={dias} /> : null}
      <div className={css.faixaAtalhos}>
        {atalhos.map((atalho) => (
          <button key={atalho.rotulo} type="button" className="y-btn y-btn--fantasma y-btn--sm" disabled={ocupado} onClick={() => perguntar(atalho.texto)}>
            {atalho.rotulo}
          </button>
        ))}
        {abrirRedacao ? (
          <button type="button" className="y-btn y-btn--fantasma y-btn--sm" disabled={ocupado} onClick={abrirRedacao}>
            <PenLine size={14} aria-hidden="true" /> Redação
          </button>
        ) : null}
      </div>
    </div>
  );
}
