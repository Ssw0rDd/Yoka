"use client";

import { Check, CircleAlert, Clock3, Hourglass, PartyPopper, Trophy, Users, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import type { EstadoSalaPublica } from "@/lib/desafio/sala";
import { SEGUNDOS_DESAFIO } from "@/lib/desafio/jogar";
import { Marca } from "@/app/componentes/marca";
import { TextoRico } from "@/app/componentes/texto-rico";
import estilo from "./desafio.module.css";

// A sondagem pode chegar fora de ordem: revisão menor é descartada e, na mesma revisão, uma leitura
// atrasada não desfaz "entrei" nem "respondi" que a ação já confirmou.
function conservarEstado(anterior: EstadoSalaPublica | null, proximo: EstadoSalaPublica): EstadoSalaPublica {
  if (!anterior || proximo.revisao > anterior.revisao) return proximo;
  if (proximo.revisao < anterior.revisao) return anterior;
  if (anterior.participando && !proximo.participando) return anterior;
  if (anterior.respondeu && !proximo.respondeu) return anterior;
  return proximo;
}

function Relogio({ segundos }: { segundos: number }) {
  const fracao = Math.max(0, Math.min(1, segundos / SEGUNDOS_DESAFIO));
  const raio = 22;
  const volta = 2 * Math.PI * raio;
  return (
    <span className={estilo.relogio} data-urgente={segundos <= 5} aria-label={`Tempo restante: ${segundos} segundos`} role="timer">
      <svg viewBox="0 0 52 52" aria-hidden="true">
        <circle cx="26" cy="26" r={raio} className={estilo.relogioTrilho} />
        <circle
          cx="26"
          cy="26"
          r={raio}
          className={estilo.relogioArco}
          strokeDasharray={volta}
          strokeDashoffset={volta * (1 - fracao)}
        />
      </svg>
      <span aria-hidden="true">{segundos}</span>
    </span>
  );
}

// Tela de quem entra numa sala ao vivo pelo código: sondagem a cada 3s, sem conta.
export function FolhaDesafio({ codigo }: { codigo: string }) {
  const [estado, setEstado] = useState<EstadoSalaPublica | null>(null);
  // desvio = relógio do servidor - relógio daqui. O prazo da pergunta é do servidor; o celular pode estar adiantado.
  const [relogio, setRelogio] = useState({ agora: 0, desvio: 0 });
  const [enviando, setEnviando] = useState(false);
  const [escolhida, setEscolhida] = useState<{ indice: number; key: string } | null>(null);
  const [falha, setFalha] = useState("");
  const acaoEmAndamento = useRef(false);

  function receber(proximo: EstadoSalaPublica) {
    const agora = Date.now();
    setRelogio({ agora, desvio: Date.parse(proximo.servidorEm) - agora });
    setEstado((anterior) => conservarEstado(anterior, proximo));
  }

  // Enquanto uma ação está indo, a sondagem espera: a resposta da ação já traz o estado novo.
  async function atualizar() {
    if (acaoEmAndamento.current) return;
    try {
      receber(await api.lerSalaDesafio(codigo));
      setFalha("");
    } catch (erro) {
      setFalha(mensagemDe(erro, "Não foi possível atualizar a sala."));
    }
  }

  useEffect(() => {
    const inicial = window.setTimeout(() => void atualizar(), 0);
    const consulta = window.setInterval(() => void atualizar(), 3_000);
    const tique = window.setInterval(() => setRelogio((atual) => ({ ...atual, agora: Date.now() })), 500);
    return () => {
      window.clearTimeout(inicial);
      window.clearInterval(consulta);
      window.clearInterval(tique);
    };
    // A sala pública muda apenas quando o código na URL muda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo]);

  async function agir(acao: () => Promise<EstadoSalaPublica>) {
    if (acaoEmAndamento.current) return;
    acaoEmAndamento.current = true;
    setEnviando(true);
    setFalha("");
    try {
      receber(await acao());
    } catch (erro) {
      setFalha(mensagemDe(erro, "Não foi possível guardar sua resposta."));
      try { receber(await api.lerSalaDesafio(codigo)); } catch { /* preservar o último estado visível */ }
    } finally {
      setEnviando(false);
      acaoEmAndamento.current = false;
    }
  }

  const segundos = estado?.terminaEm && relogio.agora
    ? Math.max(0, Math.ceil((Date.parse(estado.terminaEm) - relogio.agora - relogio.desvio) / 1_000))
    : null;
  const item = estado?.item;
  const podeResponder = estado?.fase === "pergunta" && estado.participando && !estado.respondeu && segundos !== 0 && !enviando;
  // A escolha local vale para a pergunta em que foi feita; fora dela, vale a resposta que o servidor guardou.
  const minha = estado && escolhida?.indice === estado.indice ? escolhida.key : estado?.resultado?.minhaResposta ?? "";

  return (
    <main className={estilo.pagina}>
      <header className={estilo.barra}>
        <Marca tamanho={26} />
        <span className={estilo.sala}><Users size={14} aria-hidden="true" /> Desafio ao vivo</span>
      </header>

      <div className={estilo.palco}>
        <div className={`${estilo.abertura} y-entra`}>
          <span className={estilo.trofeu} aria-hidden="true"><Trophy size={22} /></span>
          <h1>Sala {codigo}</h1>
          {estado && estado.fase !== "aguardando" && estado.fase !== "encerrada" ? (
            <div className={estilo.trilha} aria-hidden="true">
              {Array.from({ length: estado.total }, (_, posicao) => (
                <i key={posicao} data-estado={posicao < estado.indice ? "feito" : posicao === estado.indice ? "agora" : "falta"} />
              ))}
            </div>
          ) : null}
        </div>

        {!estado ? (
          <p className={estilo.carregando} role="status">
            <span className="y-girador" aria-hidden="true" /> Carregando a sala…
          </p>
        ) : null}

        {estado && !estado.participando && estado.aberta ? (
          <div className={`${estilo.cartao} y-entra-escala`}>
            <p>Entre para responder junto com a turma. São perguntas rápidas, {SEGUNDOS_DESAFIO} segundos cada.</p>
            <button
              type="button"
              className="y-btn y-btn--primario y-btn--lg y-btn--bloco"
              disabled={enviando}
              data-carregando={enviando}
              onClick={() => void agir(() => api.entrarSalaDesafio(codigo))}
            >
              Participar da sala
            </button>
          </div>
        ) : null}
        {estado && !estado.participando && !estado.aberta ? (
          <p className={estilo.aviso}>Esta sala não aceita novas entradas.</p>
        ) : null}

        {estado?.fase === "aguardando" ? (
          <div className={`${estilo.espera} y-entra`} role="status">
            <span className={estilo.esperaIcone} aria-hidden="true"><Hourglass size={26} /></span>
            <p>Aguardando o anfitrião começar.</p>
            {estado.participando ? <small>Você já está na sala. Fique nesta página.</small> : null}
          </div>
        ) : null}

        {estado?.fase === "encerrada" ? (
          <div className={`${estilo.placar} y-entra-escala`} role="status">
            <span className={estilo.placarIcone} aria-hidden="true"><PartyPopper size={30} /></span>
            <h2>Desafio encerrado</h2>
            {estado.score !== null ? (
              <>
                <p className={estilo.placarNumero}>
                  <strong>{estado.score}</strong>
                  <span>/ {estado.total}</span>
                </p>
                <p>Você acertou {estado.score} de {estado.total}.</p>
                <div className="y-medidor" aria-hidden="true">
                  <span style={{ "--valor": estado.total ? estado.score / estado.total : 0, "--medidor-cor": "var(--laranja)" } as CSSProperties} />
                </div>
              </>
            ) : null}
          </div>
        ) : null}

        {item && (estado?.fase === "pergunta" || estado?.fase === "revisao") ? (
          <section key={`${estado.indice}-${estado.fase}`} className={`${estilo.pergunta} y-entra`} aria-labelledby="desafio-enunciado">
            <div className={estilo.perguntaTopo}>
              <span className={estilo.contagem}>Pergunta {estado.indice + 1} de {estado.total}</span>
              {estado.fase === "pergunta" && segundos !== null ? <Relogio segundos={segundos} /> : null}
              {estado.fase === "revisao" ? <span className={estilo.revisaoSelo}><Clock3 size={13} aria-hidden="true" /> Revisão</span> : null}
            </div>
            <div id="desafio-enunciado" className={estilo.enunciado}><TextoRico texto={item.stem} /></div>
            <div className={estilo.opcoes} role="group" aria-label={`Pergunta ${estado.indice + 1}`}>
              {item.choices.map((opcao, posicao) => {
                const certa = estado.fase === "revisao" && estado.resultado?.answer === opcao.key;
                const errada = estado.fase === "revisao" && minha === opcao.key && !certa;
                return (
                  <button
                    key={opcao.key}
                    type="button"
                    className={estilo.opcao}
                    data-letra={opcao.key}
                    data-minha={minha === opcao.key}
                    data-certa={certa}
                    data-errada={errada}
                    style={{ "--i": posicao } as CSSProperties}
                    disabled={!podeResponder}
                    onClick={() => {
                      setEscolhida({ indice: estado.indice, key: opcao.key });
                      void agir(() => api.responderSalaDesafio(codigo, estado.indice, estado.revisao, opcao.key));
                    }}
                  >
                    <span className={estilo.letra}>{opcao.key}</span>
                    <TextoRico texto={opcao.label} />
                    {certa ? <Check size={18} aria-label="Resposta correta" className={estilo.marca} /> : null}
                    {errada ? <X size={18} aria-label="Sua resposta" className={estilo.marca} /> : null}
                  </button>
                );
              })}
            </div>
            {estado.fase === "pergunta" && estado.participando && estado.respondeu ? (
              <p className={estilo.aviso} role="status">Resposta guardada. Aguarde a revisão.</p>
            ) : null}
            {estado.fase === "pergunta" && segundos === 0 && !estado.respondeu ? (
              <p className={estilo.aviso} role="status">Tempo encerrado. Aguarde a revisão.</p>
            ) : null}
            {estado.fase === "revisao" ? (
              <div className={estilo.revisao} data-status={estado.resultado?.status ?? "nenhum"} role="status">
                {estado.resultado ? (
                  <>
                    <p className={estilo.veredito}>
                      {estado.resultado.status === "certa" ? "Você acertou." : estado.resultado.status === "errada" ? "Você errou." : "Você não respondeu."}
                    </p>
                    {estado.resultado.minhaResposta ? <p>Sua resposta: <strong>{estado.resultado.minhaResposta}</strong></p> : null}
                    <p>Resposta correta: <strong>{estado.resultado.answer}</strong></p>
                    <TextoRico texto={estado.resultado.explanation} />
                  </>
                ) : <p>Aguarde a próxima pergunta.</p>}
              </div>
            ) : null}
          </section>
        ) : null}

        {falha ? (
          <p className="y-alerta" data-nivel="erro" role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{falha}</span>
          </p>
        ) : null}
      </div>
    </main>
  );
}
