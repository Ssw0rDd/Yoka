"use client";

import { BookOpen, Check, Eraser, Gauge, PencilLine, Sparkles, Target } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { TextoRico } from "@/app/componentes/texto-rico";
import { useAvisos } from "@/app/ui/avisos";
import { Modal } from "@/app/ui/modal";
import { api, mensagemDe } from "@/lib/cliente/api";
import type { ChatPublico } from "@/lib/diario/diario";
import type { PainelProps } from "../contrato";
import { Secao, Vazio, useGerar } from "./comum";
import estilo from "./painel.module.css";

const PEDIDO_RESUMO = /^resum/i;

export function ultimoResumo(chat: ChatPublico): string {
  for (let i = chat.messages.length - 1; i > 0; i -= 1) {
    const mensagem = chat.messages[i]!;
    const anterior = chat.messages[i - 1]!;
    if (mensagem.role === "tutor" && mensagem.turn?.mode === "explicar" && anterior.role === "aluno" && PEDIDO_RESUMO.test(anterior.text.trim())) {
      return mensagem.turn.explanation;
    }
  }
  return "";
}

export function avisoDoEsquecer(chat: Pick<ChatPublico, "cartoes" | "mindMap">): string {
  const cartoes = chat.cartoes.length;
  const ramos = chat.mindMap.length;
  const partes = [
    cartoes ? `${cartoes} ${cartoes === 1 ? "cartão" : "cartões"} de revisão, com o progresso` : "",
    ramos ? `${ramos} ${ramos === 1 ? "ramo" : "ramos"} do mapa` : "",
  ].filter(Boolean);
  return partes.length ? `Também apaga ${partes.join(", e ")}. Não dá para desfazer.` : "Não dá para desfazer.";
}

export function AbaResumo({ chat, ocupado, executar, aplicarChat }: Pick<PainelProps, "chat" | "ocupado" | "executar" | "aplicarChat">) {
  const avisar = useAvisos();
  const { gerando, gerar } = useGerar(executar);
  const [confirmar, setConfirmar] = useState(false);
  const [esquecendo, setEsquecendo] = useState(false);
  const memoria = chat.memory;
  const resumo = ultimoResumo(chat);
  const temMemoria = Boolean(memoria.subject || memoria.summary || memoria.strengths.length || memoria.gaps.length);
  const semConversa = chat.messages.length === 0;

  async function esquecer() {
    setEsquecendo(true);
    try {
      const { chat: novo } = await api.esquecerMemoria(chat.id);
      aplicarChat(novo);
      setConfirmar(false);
      avisar("Memória, cartões e mapa apagados. As mensagens continuam no chat.", "ok");
    } catch (erro) {
      avisar(mensagemDe(erro, "Não deu para esquecer a memória."), "erro");
    } finally {
      setEsquecendo(false);
    }
  }

  const botaoGerar = (
    <button
      type="button"
      className="y-btn y-btn--primario"
      onClick={() => void gerar({ type: "resumo" })}
      disabled={ocupado || semConversa}
      data-carregando={gerando === "resumo"}
    >
      <Sparkles size={16} aria-hidden="true" /> {resumo ? "Resumir de novo" : "Gerar resumo"}
    </button>
  );

  if (!temMemoria && !resumo) {
    return (
      <Vazio ferramenta="resumo" titulo="Ainda sem resumo" acao={botaoGerar}>
        {semConversa
          ? "Comece uma conversa no chat. O resumo junta o fio do que foi explicado."
          : "Junte em poucas linhas o que este chat já explicou."}
      </Vazio>
    );
  }

  const etiquetas = [
    { Icone: BookOpen, rotulo: "Matéria", valor: memoria.subject },
    { Icone: Gauge, rotulo: "Nível", valor: memoria.level },
    { Icone: Target, rotulo: "Objetivo", valor: memoria.goal },
  ].filter((item) => item.valor);

  return (
    <div className={estilo.pilha}>
      {etiquetas.length ? (
        <div className={estilo.etiquetas}>
          {etiquetas.map(({ Icone, rotulo, valor }, indice) => (
            <span key={rotulo} className={`${estilo.etiqueta} y-entra-escala`} style={{ "--i": indice } as CSSProperties}>
              <Icone size={14} aria-hidden="true" />
              <span className={estilo.etiquetaRotulo}>{rotulo}</span>
              <strong>{valor}</strong>
            </span>
          ))}
        </div>
      ) : null}

      {resumo ? (
        <Secao titulo="Último resumo" i={1}>
          <div className={estilo.cartaoLeitura}>
            <TextoRico texto={resumo} />
          </div>
        </Secao>
      ) : memoria.summary ? (
        <Secao titulo="O fio até aqui" i={1}>
          <div className={estilo.cartaoLeitura}>
            <TextoRico texto={memoria.summary} />
          </div>
        </Secao>
      ) : null}

      {memoria.strengths.length ? (
        <Secao titulo="O que você já mostrou" i={2}>
          <ul className={estilo.pontos} data-tipo="firme">
            {memoria.strengths.map((item, indice) => (
              <li key={item} className="y-entra-lado" style={{ "--i": indice } as CSSProperties}>
                <Check size={15} aria-hidden="true" /> <span>{item}</span>
              </li>
            ))}
          </ul>
        </Secao>
      ) : null}

      {memoria.gaps.length ? (
        <Secao titulo="O que vale rever" i={3}>
          <ul className={estilo.pontos} data-tipo="lacuna">
            {memoria.gaps.map((item, indice) => (
              <li key={item} className="y-entra-lado" style={{ "--i": indice } as CSSProperties}>
                <PencilLine size={15} aria-hidden="true" /> <span>{item}</span>
              </li>
            ))}
          </ul>
        </Secao>
      ) : null}

      <div className={estilo.acoes}>
        {botaoGerar}
        {temMemoria ? (
          <button type="button" className="y-btn y-btn--perigo" onClick={() => setConfirmar(true)} disabled={ocupado}>
            <Eraser size={16} aria-hidden="true" /> Esquecer memória
          </button>
        ) : null}
      </div>

      <Modal
        aberto={confirmar}
        fechar={() => setConfirmar(false)}
        titulo="Esquecer a memória deste chat?"
        rodape={
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={() => setConfirmar(false)}>Cancelar</button>
            <button type="button" className="y-btn y-btn--rosa" onClick={() => void esquecer()} data-carregando={esquecendo}>
              <Eraser size={16} aria-hidden="true" /> Esquecer
            </button>
          </>
        }
      >
        <p className={estilo.textoModal}>
          O tutor deixa de lembrar assunto, nível, resumo, pontos fortes e lacunas. As mensagens continuam visíveis; só param de entrar no contexto das próximas respostas.
        </p>
        <p className={estilo.textoModal}>{avisoDoEsquecer(chat)}</p>
      </Modal>
    </div>
  );
}
