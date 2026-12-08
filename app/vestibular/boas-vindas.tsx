"use client";

import { GraduationCap } from "lucide-react";
import { useState } from "react";
import { Modal } from "../ui/modal";
import v from "./vestibular.module.css";

export function BoasVindas({ decidir }: { decidir: (aceita: boolean) => Promise<void> }) {
  const [enviando, setEnviando] = useState<"sim" | "nao" | null>(null);

  const escolher = async (aceita: boolean) => {
    if (enviando) return;
    setEnviando(aceita ? "sim" : "nao");
    try {
      await decidir(aceita);
    } finally {
      setEnviando(null);
    }
  };

  return (
    <Modal
      aberto
      fechar={() => void escolher(false)}
      icone={<GraduationCap size={18} aria-hidden="true" />}
      titulo="Boas-vindas à área Vestibular"
      rodape={
        <>
          <button type="button" className="y-btn y-btn--fantasma" disabled={enviando !== null} data-carregando={enviando === "nao"} onClick={() => void escolher(false)}>
            Agora não
          </button>
          <button type="button" className="y-btn y-btn--primario" disabled={enviando !== null} data-carregando={enviando === "sim"} onClick={() => void escolher(true)}>
            Quero contribuir
          </button>
        </>
      }
    >
      <div className={v.consentimento}>
        <p>
          O simulado do dia é o mesmo para todo mundo e nasce do que a turma está estudando. Você topa que os
          <strong> temas</strong> dos seus estudos entrem nessa pesquisa?
        </p>
        <ul>
          <li>Entram só os assuntos (ex.: “Era Vargas”, “funções do 2º grau”) dos últimos 14 dias.</li>
          <li>Não entram seu nome, seu e-mail nem o texto das suas conversas.</li>
          <li>Um tema só é usado quando pelo menos 3 pessoas estudam ele.</li>
        </ul>
        <p className={v.nota}>Dá para mudar quando quiser em Preferências › Privacidade ou no painel desta área.</p>
      </div>
    </Modal>
  );
}
