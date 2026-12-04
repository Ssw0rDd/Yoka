"use client";

import { Check, PartyPopper, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { TextoInline } from "@/app/componentes/texto-rico";
import { useAvisos } from "@/app/ui/avisos";
import { api, mensagemDe } from "@/lib/cliente/api";
import { paraRevisar } from "@/lib/cartoes/revisao";
import { atalhoDoCartao, proximoVirado } from "@/lib/cartoes/tecla";
import type { PainelProps } from "../contrato";
import { Vazio, espera, quandoVolta, useAgora, useGerar } from "./comum";
import estilo from "./painel.module.css";

type Saida = "errei" | "acertei" | null;

// Tecla digitada num campo ou dentro de um modal não vira atalho de cartão.
function editavel(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false;
  return alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.closest("dialog[open]") !== null;
}

// Revisão espaçada no método Leitner: 5 caixas, cada acerto empurra o cartão para mais longe.
export function AbaCartoes({ chat, ocupado, executar, aplicarChat, atividade }: Pick<PainelProps, "chat" | "ocupado" | "executar" | "aplicarChat" | "atividade">) {
  const avisar = useAvisos();
  const { gerando, gerar } = useGerar(executar);
  const [agora, tocar] = useAgora();
  const [virado, setVirado] = useState(false);
  const [saida, setSaida] = useState<Saida>(null);
  // Placar só desta sessão com o painel aberto; não vai ao servidor.
  const [feitos, setFeitos] = useState({ acertos: 0, erros: 0 });
  // Segura o duplo "2" rápido no teclado enquanto a primeira resposta ainda está indo.
  const trava = useRef(false);
  const cartoes = chat.cartoes;
  const fila = paraRevisar(cartoes, agora);
  const atual = fila[0];
  const proxima = cartoes.map((cartao) => cartao.proxima).filter((data) => Date.parse(data) > agora).sort()[0];
  const porCaixa = [1, 2, 3, 4, 5].map((caixa) => cartoes.filter((cartao) => cartao.caixa === caixa).length);
  const maiorCaixa = Math.max(1, ...porCaixa);
  const feitosTotal = feitos.acertos + feitos.erros;
  const sessao = feitosTotal + fila.length;
  const semMovimento = atividade.movimento === "sem";

  async function responder(resultado: "acertei" | "errei") {
    if (!atual || !virado || trava.current) return;
    trava.current = true;
    setSaida(resultado);
    try {
      // Espera no mínimo a animação de saída do cartão (320ms), mesmo que o servidor responda antes.
      const [{ chat: novo }] = await Promise.all([
        api.responderCartao(chat.id, atual.id, resultado),
        semMovimento ? Promise.resolve() : espera(320),
      ]);
      aplicarChat(novo);
      setFeitos((anterior) => resultado === "acertei" ? { ...anterior, acertos: anterior.acertos + 1 } : { ...anterior, erros: anterior.erros + 1 });
      setVirado(false);
      tocar();
    } catch (erro) {
      avisar(mensagemDe(erro, "Não deu para guardar a resposta do cartão."), "erro");
    } finally {
      setSaida(null);
      trava.current = false;
    }
  }

  // Atalhos valem na aba toda, fora de campos de texto: Espaço vira, 1 errei, 2 acertei.
  // Ref atualizado a cada render para o listener de teclado chamar sempre a versão com o cartão atual.
  const responderRef = useRef(responder);
  useEffect(() => {
    responderRef.current = responder;
  });
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.repeat || evento.defaultPrevented || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (editavel(evento.target)) return;
      const noBotao = evento.target instanceof HTMLElement && evento.target.closest("button") !== null;
      const atalho = atalhoDoCartao(evento.key, Boolean(atual), virado, noBotao);
      if (atalho.virar) {
        evento.preventDefault();
        setVirado((valor) => proximoVirado(valor, evento.key));
        return;
      }
      if (atalho.resultado) {
        evento.preventDefault();
        void responderRef.current(atalho.resultado);
      }
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [atual, virado]);

  const botaoGerar = (rotulo: string, classe = "y-btn y-btn--primario") => (
    <button type="button" className={classe} onClick={() => void gerar({ type: "cartoes" })} disabled={ocupado || chat.messages.length === 0} data-carregando={gerando === "cartoes"}>
      <Sparkles size={16} aria-hidden="true" /> {rotulo}
    </button>
  );

  if (cartoes.length === 0) {
    return (
      <Vazio ferramenta="cartoes" titulo="Nenhum cartão ainda" acao={botaoGerar("Gerar cartões")}>
        Pergunta na frente, resposta no verso. <kbd className="y-kbd">Espaço</kbd> vira, <kbd className="y-kbd">1</kbd> errei, <kbd className="y-kbd">2</kbd> acertei.
      </Vazio>
    );
  }

  return (
    <div className={estilo.cartoes}>
      <div className={estilo.cartoesTopo}>
        <p>
          <strong>{fila.length}</strong> {fila.length === 1 ? "cartão para hoje" : "cartões para hoje"}
        </p>
        {sessao > 0 && feitosTotal > 0 ? (
          <span className={estilo.cartoesSessao}>
            <Check size={13} aria-hidden="true" /> {feitos.acertos} · <X size={13} aria-hidden="true" /> {feitos.erros}
          </span>
        ) : null}
      </div>
      {sessao > 0 ? (
        <div className="y-medidor" role="progressbar" aria-label="Revisão de hoje" aria-valuemin={0} aria-valuemax={sessao} aria-valuenow={feitosTotal}>
          <span style={{ "--valor": sessao ? feitosTotal / sessao : 0, "--medidor-cor": "var(--c-cartoes)" } as CSSProperties} />
        </div>
      ) : null}

      {atual ? (
        <>
          <div className={estilo.cena}>
            <button
              key={atual.id}
              type="button"
              className={estilo.cartao}
              data-virado={virado}
              data-saida={saida ?? undefined}
              aria-pressed={virado}
              aria-label={virado ? "Resposta. Aperte para ver a pergunta." : "Pergunta. Aperte para ver a resposta."}
              onClick={() => setVirado((valor) => !valor)}
            >
              <span className={`cartao-face ${estilo.face} ${estilo.frente}`} aria-hidden={virado}>
                <span className={estilo.faceRotulo}>Pergunta</span>
                <span className={estilo.faceTexto}><TextoInline texto={atual.frente} /></span>
                <span className={estilo.faceDica}>Clique ou <kbd className="y-kbd">Espaço</kbd> para virar</span>
              </span>
              <span className={`cartao-face ${estilo.face} ${estilo.verso}`} aria-hidden={!virado}>
                <span className={estilo.faceRotulo}>Resposta</span>
                <span className={estilo.faceTexto}><TextoInline texto={atual.verso} /></span>
                <span className={estilo.faceDica}>Caixa {atual.caixa} de 5</span>
              </span>
            </button>
          </div>
          <div className={estilo.julgar}>
            <button type="button" className={estilo.errei} disabled={!virado || saida !== null} onClick={() => void responder("errei")}>
              <X size={17} aria-hidden="true" /> Errei <kbd className="y-kbd">1</kbd>
            </button>
            <button type="button" className={estilo.acertei} disabled={!virado || saida !== null} onClick={() => void responder("acertei")}>
              <Check size={17} aria-hidden="true" /> Acertei <kbd className="y-kbd">2</kbd>
            </button>
          </div>
        </>
      ) : (
        <div className={`y-vazio ${estilo.festa}`}>
          <span className={estilo.confete} aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--i": i } as CSSProperties} />)}
          </span>
          <span className="y-vazio-icone" style={{ "--cor": "var(--verde)" } as CSSProperties} aria-hidden="true">
            <PartyPopper size={26} />
          </span>
          <h3>Tudo limpo por hoje!</h3>
          <p>{proxima ? `A próxima revisão volta ${quandoVolta(proxima, agora)}.` : "Você revisou todos os cartões."}</p>
        </div>
      )}

      <section className={estilo.caixas} aria-label="Cartões por caixa de Leitner">
        {porCaixa.map((quantidade, indice) => (
          <div key={indice} className={estilo.caixa} style={{ "--fracao": quantidade / maiorCaixa, "--i": indice } as CSSProperties}>
            <span className={estilo.caixaBarra} aria-hidden="true"><span /></span>
            <strong>{quantidade}</strong>
            <small>Caixa {indice + 1}</small>
          </div>
        ))}
      </section>

      <div className={estilo.acoes}>{botaoGerar("Gerar mais cartões", "y-btn y-btn--suave")}</div>
    </div>
  );
}
