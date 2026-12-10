"use client";

import { Check, Copy, DoorOpen, Play, Radio, Sparkles, SkipForward, Square, Trophy, Users, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { TextoRico } from "@/app/componentes/texto-rico";
import { useAvisos } from "@/app/ui/avisos";
import { Contador } from "@/app/ui/contador";
import { Segmento } from "@/app/ui/segmento";
import { api, ErroApi, mensagemDe } from "@/lib/cliente/api";
import type { DesafioPublico } from "@/lib/desafio/constantes";
import type { EstadoSalaPublica } from "@/lib/desafio/sala";
import type { ItemProva, Resposta, ResultadoQuestao } from "@/lib/tutor/types";
import type { PainelProps } from "../contrato";
import { Erro, Secao, Vazio, espera, useGerar } from "./comum";
import estilo from "./painel.module.css";

function EntrarSala() {
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  function ir(evento: FormEvent) {
    evento.preventDefault();
    const limpo = codigo.trim().toUpperCase();
    if (limpo.length !== 6) return;
    router.push(`/d/${encodeURIComponent(limpo)}`);
  }
  return (
    <form className={estilo.entrarSala} onSubmit={ir}>
      <label htmlFor="codigo-sala" className="y-rotulo">Tem um código de sala?</label>
      <div className={estilo.linhaForm}>
        <input
          id="codigo-sala"
          className={`y-campo ${estilo.codigoCampo}`}
          value={codigo}
          maxLength={6}
          autoComplete="off"
          spellCheck={false}
          placeholder="ABC234"
          onChange={(evento) => setCodigo(evento.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
        />
        <button type="submit" className="y-btn" disabled={codigo.trim().length !== 6}>
          <DoorOpen size={16} aria-hidden="true" /> Entrar
        </button>
      </div>
    </form>
  );
}

function Relogio({ chave, segundos, aoAcabar, parado }: { chave: string; segundos: number; aoAcabar: () => void; parado: boolean }) {
  const [restante, setRestante] = useState(segundos);
  const acabar = useRef(aoAcabar);
  useEffect(() => {
    acabar.current = aoAcabar;
  });
  useEffect(() => {
    if (parado) return;
    const inicio = Date.now();
    let avisou = false;
    const id = window.setInterval(() => {
      const falta = Math.max(0, segundos - Math.floor((Date.now() - inicio) / 1000));
      setRestante(falta);
      if (falta === 0 && !avisou) {
        avisou = true;
        acabar.current();
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [chave, parado, segundos]);
  const urgente = restante <= 5;
  return (
    <span className={estilo.relogio} data-urgente={urgente} role="timer" aria-label={`${restante} segundos`}>
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="17" pathLength={1} className={estilo.relogioTrilho} />
        <circle
          key={chave}
          cx="20"
          cy="20"
          r="17"
          pathLength={1}
          className={estilo.relogioArco}
          data-parado={parado}
          style={{ "--duracao": `${segundos}s` } as CSSProperties}
        />
      </svg>
      <strong>{restante}</strong>
    </span>
  );
}

function alternativa(questao: ItemProva, key: string | undefined): string {
  if (!key) return "Em branco";
  const escolha = questao.choices.find((opcao) => opcao.key === key);
  return escolha ? `${escolha.key}. ${escolha.label}` : "Alternativa indisponível";
}

function Revisao({ questoes, respostas, resultados }: { questoes: ItemProva[]; respostas: Resposta[]; resultados: ResultadoQuestao[] }) {
  const porResposta = new Map(respostas.map((resposta) => [resposta.id, resposta]));
  const porResultado = new Map(resultados.map((resultado) => [resultado.id, resultado]));
  return (
    <ol className={estilo.revisao}>
      {questoes.map((questao, indice) => {
        const resultado = porResultado.get(questao.id);
        if (!resultado) return null;
        const certa = resultado.status === "certa";
        return (
          <li key={questao.id} data-status={resultado.status} className="y-entra" style={{ "--i": indice } as CSSProperties}>
            <div className={estilo.revisaoTopo}>
              <span className={estilo.revisaoIcone} aria-hidden="true">{certa ? <Check size={14} /> : <X size={14} />}</span>
              <span>Pergunta {indice + 1}</span>
              <strong>{certa ? "Certa" : resultado.status === "branco" ? "Em branco" : "Errada"}</strong>
            </div>
            <div className={estilo.revisaoEnunciado}><TextoRico texto={questao.stem} /></div>
            <p>Sua resposta: {alternativa(questao, porResposta.get(questao.id)?.key)}</p>
            {!certa ? <p>Certa: {alternativa(questao, resultado.answer)}</p> : null}
            {resultado.explanation ? <div className={estilo.revisaoExplicacao}><TextoRico texto={resultado.explanation} /></div> : null}
          </li>
        );
      })}
    </ol>
  );
}

type Tempo = "20" | "40" | "sem";
const CHAVE_TEMPO = "yoka-desafio-tempo";
const TEMPOS: { valor: Tempo; rotulo: string }[] = [
  { valor: "20", rotulo: "20 s" },
  { valor: "40", rotulo: "40 s" },
  { valor: "sem", rotulo: "Sem relógio" },
];

const FASE: Record<EstadoSalaPublica["fase"], string> = {
  aguardando: "Esperando a turma",
  pergunta: "Pergunta no ar",
  revisao: "Revisão",
  encerrada: "Encerrada",
};

export function ControleSala({ chatId, desafioId, codigo }: { chatId: string; desafioId: string; codigo: string }) {
  const avisar = useAvisos();
  const [estado, setEstado] = useState<EstadoSalaPublica | null>(null);
  const [agindo, setAgindo] = useState(false);
  const [falha, setFalha] = useState("");
  const [copiado, setCopiado] = useState(false);
  const trava = useRef(false);

  const reler = useCallback(async () => {
    const resposta = await api.lerControleSalaDesafio(chatId, desafioId);
    setEstado((anterior) => !anterior || !resposta.estado || resposta.estado.revisao >= anterior.revisao ? resposta.estado ?? null : anterior);
  }, [chatId, desafioId]);

  const encerrada = estado?.fase === "encerrada";
  useEffect(() => {
    if (encerrada) return;
    let vivo = true;
    const atualizar = () => {
      if (trava.current || document.hidden) return;
      reler().catch((erro: unknown) => {
        if (vivo) setFalha(mensagemDe(erro, "Não deu para atualizar a sala."));
      });
    };
    atualizar();
    const id = window.setInterval(atualizar, 3_000);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      vivo = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [reler, encerrada]);

  async function controlar(acao: "iniciar" | "revelar" | "proxima" | "encerrar") {
    if (!estado || trava.current) return;
    trava.current = true;
    setAgindo(true);
    setFalha("");
    try {
      const resposta = await api.controlarSalaDesafio(chatId, desafioId, acao, estado.revisao);
      setEstado(resposta.estado);
    } catch (erro) {
      if (!(erro instanceof ErroApi && erro.status === 409)) setFalha(mensagemDe(erro, "Não deu para mudar a sala."));
      else avisar("A sala mudou enquanto você agia. Atualizei.", "info");
      await reler().catch(() => {});
    } finally {
      trava.current = false;
      setAgindo(false);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/d/${codigo}`);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 1800);
    } catch {
      avisar("Não deu para copiar. Copie o código à mão.", "erro");
    }
  }

  return (
    <section className={`${estilo.sala} y-entra`} aria-label="Sala ao vivo">
      <header className={estilo.salaTopo}>
        <span className={estilo.aoVivo} data-fase={estado?.fase ?? "aguardando"}>
          <Radio size={14} aria-hidden="true" /> {estado ? FASE[estado.fase] : "Abrindo…"}
        </span>
        {estado && (estado.fase === "pergunta" || estado.fase === "revisao") ? (
          <span className={estilo.mudo}>Pergunta {estado.indice + 1} de {estado.total}</span>
        ) : null}
      </header>
      <div className={estilo.codigo}>
        <span className="sr-only">Código da sala:</span>
        {codigo.split("").map((letra, indice) => (
          <span key={indice} className="y-entra-escala" style={{ "--i": indice } as CSSProperties}>{letra}</span>
        ))}
      </div>
      <button type="button" className="y-btn y-btn--sm" onClick={() => void copiar()}>
        {copiado ? <Check size={14} className="y-anim-pop" aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />} {copiado ? "Link copiado" : "Copiar link da sala"}
      </button>
      {estado ? (
        <div className={estilo.salaAcoes}>
          {estado.fase === "aguardando" ? (
            <button type="button" className="y-btn y-btn--primario" disabled={agindo} onClick={() => void controlar("iniciar")}>
              <Play size={16} aria-hidden="true" /> Começar
            </button>
          ) : null}
          {estado.fase === "pergunta" ? (
            <button type="button" className="y-btn y-btn--primario" disabled={agindo} onClick={() => void controlar("revelar")}>
              <Users size={16} aria-hidden="true" /> Mostrar revisão
            </button>
          ) : null}
          {estado.fase === "revisao" && estado.indice + 1 < estado.total ? (
            <button type="button" className="y-btn y-btn--primario" disabled={agindo} onClick={() => void controlar("proxima")}>
              <SkipForward size={16} aria-hidden="true" /> Próxima
            </button>
          ) : null}
          {estado.fase !== "encerrada" ? (
            <button type="button" className="y-btn y-btn--perigo" disabled={agindo} onClick={() => void controlar("encerrar")}>
              <Square size={14} aria-hidden="true" /> Encerrar
            </button>
          ) : null}
        </div>
      ) : null}
      <Erro texto={falha} />
    </section>
  );
}

function Jogo({ chatId, desafio, codigoInicial, ocupado, gerando, gerarNovo, aplicarChat }: {
  chatId: string;
  desafio: DesafioPublico;
  codigoInicial: string;
  ocupado: boolean;
  gerando: boolean;
  gerarNovo: () => void;
  aplicarChat: PainelProps["aplicarChat"];
}) {
  const avisar = useAvisos();
  const corrigido = Boolean(desafio.resultados);
  const [codigo, setCodigo] = useState(codigoInicial);
  const [abrindo, setAbrindo] = useState(false);
  const [comecou, setComecou] = useState(false);
  const [indice, setIndice] = useState(0);
  const [marcada, setMarcada] = useState<string | null>(null);
  const [respostas, setRespostas] = useState<Record<string, Resposta>>({});
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState("");
  const [tempo, setTempo] = useState<Tempo>("20");
  const blocoPergunta = useRef<HTMLDivElement>(null);
  const tituloPergunta = useRef<HTMLParagraphElement>(null);
  const levarFoco = useRef(false);
  const item = desafio.items[indice];
  const ultimo = indice >= desafio.items.length - 1;
  const segundos = tempo === "sem" ? null : Number(tempo);

  useEffect(() => {
    const quadro = window.requestAnimationFrame(() => {
      try {
        const guardado = window.localStorage.getItem(CHAVE_TEMPO);
        if (TEMPOS.some((opcao) => opcao.valor === guardado)) setTempo(guardado as Tempo);
      } catch {
      }
    });
    return () => window.cancelAnimationFrame(quadro);
  }, []);

  useEffect(() => {
    if (!levarFoco.current) return;
    levarFoco.current = false;
    tituloPergunta.current?.focus();
  }, [item?.id, comecou]);

  function escolherTempo(valor: Tempo) {
    setTempo(valor);
    try {
      window.localStorage.setItem(CHAVE_TEMPO, valor);
    } catch {
    }
  }

  async function terminar(lista: Resposta[]) {
    setEnviando(true);
    setFalha("");
    try {
      const { chat } = await api.entregarDesafio(chatId, desafio.id, lista);
      aplicarChat(chat);
    } catch (erro) {
      setFalha(mensagemDe(erro, "Não deu para guardar o placar."));
    } finally {
      setEnviando(false);
    }
  }

  async function marcar(key: string | null) {
    if (!item || corrigido || marcada !== null || enviando) return;
    levarFoco.current = Boolean(blocoPergunta.current?.contains(document.activeElement));
    setMarcada(key ?? "");
    const novas = { ...respostas, [item.id]: key ? { id: item.id, key } : { id: item.id } };
    setRespostas(novas);
    await espera(key ? 260 : 120);
    setMarcada(null);
    if (ultimo) {
      await terminar(desafio.items.map((questao) => novas[questao.id] ?? { id: questao.id }));
      return;
    }
    setIndice((atual) => atual + 1);
  }

  async function abrirSala() {
    setAbrindo(true);
    try {
      const saida = await api.criarSalaDesafio(chatId, desafio.id);
      setCodigo(saida.codigo);
    } catch (erro) {
      avisar(mensagemDe(erro, "Não deu para abrir a sala."), "erro");
    } finally {
      setAbrindo(false);
    }
  }

  const sala = codigo ? (
    <ControleSala chatId={chatId} desafioId={desafio.id} codigo={codigo} />
  ) : (
    <button type="button" className="y-btn" onClick={() => void abrirSala()} disabled={abrindo} data-carregando={abrindo}>
      <Users size={16} aria-hidden="true" /> Jogar com a turma
    </button>
  );

  if (corrigido) {
    const total = desafio.items.length;
    const score = desafio.score ?? 0;
    return (
      <div className={estilo.pilha}>
        <div className={`${estilo.placar} y-entra-escala`}>
          <Trophy size={28} aria-hidden="true" className={estilo.trofeu} />
          <p className={estilo.placarValor}><Contador valor={score} /> <span>de {total}</span></p>
          <div className="y-medidor" aria-hidden="true">
            <span style={{ "--valor": total ? score / total : 0, "--medidor-cor": "var(--c-desafio)" } as CSSProperties} />
          </div>
          <p className={estilo.mudo}>{score === total ? "Gabaritou. Hora de um desafio novo." : "Veja abaixo o que escapou."}</p>
        </div>
        <div className={estilo.acoes}>
          <button type="button" className="y-btn y-btn--primario" onClick={gerarNovo} disabled={ocupado} data-carregando={gerando}>
            <Sparkles size={16} aria-hidden="true" /> Novo desafio
          </button>
          {sala}
        </div>
        <Secao titulo="Revisão">
          <Revisao questoes={desafio.items} respostas={desafio.respostas ?? []} resultados={desafio.resultados ?? []} />
        </Secao>
      </div>
    );
  }

  if (!comecou) {
    return (
      <div className={estilo.pilha}>
        <div className={`${estilo.largada} y-entra-escala`}>
          <Trophy size={30} aria-hidden="true" className={estilo.trofeu} />
          <h3>{desafio.items.length} perguntas rápidas</h3>
          <p className={estilo.mudo}>{segundos ? `${segundos} segundos cada. Quando o tempo acaba, a pergunta fica em branco.` : "Sem limite de tempo."}</p>
          <Segmento opcoes={TEMPOS} valor={tempo} mudar={escolherTempo} rotulo="Tempo por pergunta" />
          <button
            type="button"
            className="y-btn y-btn--primario y-btn--lg"
            onClick={() => {
              levarFoco.current = true;
              setComecou(true);
            }}
          >
            <Play size={18} aria-hidden="true" /> Começar sozinho
          </button>
        </div>
        {sala}
      </div>
    );
  }

  if (!item) return null;

  return (
    <div className={estilo.jogo}>
      <div className={estilo.jogoTopo}>
        <ol className={estilo.trilhaPerguntas} aria-label={`Pergunta ${indice + 1} de ${desafio.items.length}`}>
          {desafio.items.map((questao, posicao) => (
            <li key={questao.id} data-estado={posicao < indice ? "feita" : posicao === indice ? "atual" : "falta"} />
          ))}
        </ol>
        {segundos ? (
          <Relogio key={item.id} chave={item.id} segundos={segundos} parado={enviando || marcada !== null} aoAcabar={() => void marcar(null)} />
        ) : null}
      </div>
      <div key={item.id} ref={blocoPergunta} className={`${estilo.pergunta} y-entra`}>
        <p ref={tituloPergunta} tabIndex={-1} className={estilo.mudo}>Pergunta {indice + 1} de {desafio.items.length}</p>
        <div className={estilo.perguntaTexto}><TextoRico texto={item.stem} /></div>
        <div className={estilo.opcoes} role="group" aria-label="Alternativas">
          {item.choices.map((opcao, posicao) => (
            <button
              key={opcao.key}
              type="button"
              className={`${estilo.opcao} y-entra-lado`}
              style={{ "--i": posicao } as CSSProperties}
              data-marcada={marcada === opcao.key}
              disabled={enviando || marcada !== null}
              onClick={() => void marcar(opcao.key)}
            >
              <span className={estilo.opcaoLetra}>{opcao.key}</span>
              <TextoRico texto={opcao.label} />
            </button>
          ))}
        </div>
      </div>
      <Erro texto={falha} />
    </div>
  );
}

export function AbaDesafio({ chat, ocupado, executar, aplicarChat }: Pick<PainelProps, "chat" | "ocupado" | "executar" | "aplicarChat">) {
  const { gerando, gerar } = useGerar(executar);
  const desafio = chat.desafios?.at(-1) ?? null;
  const gerarNovo = () => void gerar({ type: "desafio" });

  if (!desafio) {
    return (
      <div className={estilo.pilha}>
        <Vazio
          ferramenta="desafio"
          titulo="Pronto para um desafio?"
          acao={
            <button type="button" className="y-btn y-btn--primario" onClick={gerarNovo} disabled={ocupado || chat.messages.length === 0} data-carregando={gerando === "desafio"}>
              <Sparkles size={16} aria-hidden="true" /> Gerar desafio
            </button>
          }
        >
          De 5 a 10 perguntas rápidas com relógio, só do que este chat cobriu. Jogue sozinho ou abra uma sala para até 16 pessoas.
        </Vazio>
        <EntrarSala />
      </div>
    );
  }

  return (
    <Jogo
      key={desafio.id}
      chatId={chat.id}
      desafio={desafio}
      codigoInicial={chat.salasDesafio?.find((sala) => sala.desafioId === desafio.id)?.codigo ?? ""}
      ocupado={ocupado}
      gerando={gerando === "desafio"}
      gerarNovo={gerarNovo}
      aplicarChat={aplicarChat}
    />
  );
}
