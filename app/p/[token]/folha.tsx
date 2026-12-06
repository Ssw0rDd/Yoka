"use client";

import { Lock } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { FolhaProva } from "@/app/componentes/folha-prova";
import { Marca } from "@/app/componentes/marca";
import { api, mensagemDe } from "@/lib/cliente/api";
import type { ItemProva, ProvaPublica, Resposta } from "@/lib/tutor/types";
import estilo from "./publica.module.css";

export function FolhaPublica({
  token,
  titulo,
  createdAt,
  items,
  aberta,
}: {
  token: string;
  titulo: string;
  createdAt: string;
  items: ItemProva[];
  aberta: boolean;
}) {
  const [prova, setProva] = useState<ProvaPublica>({
    id: "publica",
    createdAt,
    items,
    respostas: null,
    resultados: null,
    score: null,
    praise: "",
    critique: "",
  });
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function entregar(respostas: Resposta[]) {
    setOcupado(true);
    setErro("");
    try {
      const saida = await api.entregarProvaPublica(token, respostas);
      setProva((atual) => ({
        ...atual,
        respostas,
        resultados: saida.resultados,
        score: saida.score,
      }));
    } catch (falha) {
      setErro(mensagemDe(falha, "Não deu para entregar. Tente de novo."));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <main className={`prova-publica ${estilo.pagina}`}>
      <header className={`${estilo.barra} y-entra`}>
        <Marca tamanho={26} />
        <span className={estilo.etiqueta}>Prova compartilhada</span>
      </header>
      <section className={`${estilo.abertura} y-entra`} style={{ "--i": 1 } as CSSProperties}>
        <p className="y-kicker">{titulo ? `Prova de ${titulo}` : "Prova"}</p>
        <h1>{items.length} {items.length === 1 ? "questão" : "questões"} para você resolver.</h1>
        <p>Responda com calma. A correção aparece assim que você entregar.</p>
      </section>
      {aberta || prova.resultados ? null : (
        <p className={`prova-aviso ${estilo.fechada}`} role="status">
          <Lock size={16} aria-hidden="true" /> Esta prova já fechou.
        </p>
      )}
      <div className={`${estilo.folha} y-entra`} style={{ "--i": 2 } as CSSProperties}>
        <FolhaProva
          chatId=""
          prova={prova}
          desenhos={{}}
          materia={titulo}
          ocupado={ocupado}
          corrigindo={ocupado}
          erro={erro}
          onEntregar={(respostas) => void entregar(respostas)}
          onNovaProva={() => {}}
          publica
        />
      </div>
    </main>
  );
}
