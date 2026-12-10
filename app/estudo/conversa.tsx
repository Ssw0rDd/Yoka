"use client";

import { ArrowDown, BookOpen, Check, CircleAlert, ClipboardList, Compass, Copy, ExternalLink, FlaskConical, Landmark, Layers, Pin, Ruler, Square, Target, Trophy, Volume2, type LucideIcon } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { ChatPublico, MensagemChat, VestibularChat } from "@/lib/diario/diario";
import { MATERIAS, exameDe, temasDe } from "@/lib/vestibular/catalogo";
import { trocasValidas } from "@/lib/diario/diario";
import type { AtividadeVisual, MensagensEspera } from "@/lib/tutor/presenca";
import { figuraComoImagem } from "@/lib/tutor/artefato";
import type { Entrada, TurnoPublico } from "@/lib/tutor/types";
import { IconeYoka } from "../componentes/marca";
import { TextoRico } from "../componentes/texto-rico";
import type { Ferramenta } from "../ui/ferramentas";
import { prefereMenosMovimento } from "../ui/movimento";
import type { PlanoInicio } from "./contrato";
import { BotaoPensou, EtapasPensadas, Pensando, type EtapaVista, type Pensamento } from "./pensamento";
import { Playground } from "./playground";
import { BarraSelecao } from "./selecao";
import { CartaoArquivo, type ArquivoNaTela } from "./cartao-arquivo";
import css from "./estudio.module.css";

export type Pendente = { chatId: string; texto: string; desde: number; tipo: Entrada["type"]; imagem?: string; arquivo?: ArquivoNaTela };
export type ErroDoTurno = { mensagem: string; voltou: boolean };

type Props = {
  chat: ChatPublico | null;
  carregando: boolean;
  nome: string;
  pendente: Pendente | null;
  etapas: EtapaVista[];
  pensamentos: Record<string, Pensamento>;
  parcial: string;
  erro: ErroDoTurno | null;
  nota: string;
  recem: string | null;
  ocupado: boolean;
  plano: PlanoInicio;
  mensagensEspera: MensagensEspera;
  atividade: AtividadeVisual;
  falandoTexto: string;
  ouvir: ((texto: string) => void) | null;
  escolher: (key: string, label: string) => void;
  abrirAba: (aba: Ferramenta) => void;
  comecar: (texto: string) => void;
  fecharErro: () => void;
  perguntarTrecho: (trecho: string) => void;
  simplificarTrecho: (trecho: string) => void;
};

type Sugestao = { Icone: LucideIcon; titulo: string; texto: string; dica: string; cor: string };

const SUGESTOES: Sugestao[] = [
  { Icone: FlaskConical, titulo: "Explicar fotossíntese", texto: "Explique como funciona a fotossíntese", dica: "Depois vire em cartões de revisão", cor: "var(--c-cartoes)" },
  { Icone: Ruler, titulo: "Fórmula de Bhaskara", texto: "Me ensine a fórmula de Bhaskara com um exemplo", dica: "Pratique numa prova de papel", cor: "var(--c-prova)" },
  { Icone: Landmark, titulo: "Revolução Francesa", texto: "Quero entender as causas da Revolução Francesa", dica: "Monte o mapa mental do tema", cor: "var(--c-mapa)" },
];
const ICONES_DO_PREPARO: LucideIcon[] = [Pin, Target, Compass];

function saudacao() {
  const hora = Number(new Intl.DateTimeFormat("pt-BR", { hour: "numeric", hour12: false, timeZone: "America/Sao_Paulo" }).format(new Date()));
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function descerAte(alvo: HTMLElement | null, suave: boolean) {
  alvo?.scrollTo({ top: alvo.scrollHeight, behavior: suave && !prefereMenosMovimento() ? "smooth" : "auto" });
}

export function nivelDaNota(fracao: number): "alto" | "medio" | "baixo" {
  return fracao >= 0.7 ? "alto" : fracao >= 0.5 ? "medio" : "baixo";
}

export function Conversa(props: Props) {
  const { chat, carregando, pendente, parcial, erro, nota } = props;
  const rolo = useRef<HTMLDivElement>(null);
  const fio = useRef<HTMLDivElement>(null);
  const [longe, setLonge] = useState(false);
  const grudado = useRef(true);
  const mensagens = chat ? trocasValidas(chat.messages) : [];
  const ultimaTutor = [...mensagens].reverse().find((item) => item.role === "tutor")?.id ?? null;

  const descer = (suave: boolean) => descerAte(rolo.current, suave);

  useLayoutEffect(() => {
    if (grudado.current) descerAte(rolo.current, false);
  }, [mensagens.length, pendente, parcial, erro]);

  useEffect(() => {
    const alvo = fio.current;
    if (!alvo || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver(() => {
      if (grudado.current) descerAte(rolo.current, false);
    });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);

  const chatId = chat?.id;
  useEffect(() => {
    grudado.current = true;
    descerAte(rolo.current, false);
  }, [chatId]);

  useEffect(() => {
    if (pendente) {
      grudado.current = true;
      descerAte(rolo.current, true);
    }
  }, [pendente]);

  const vazio = !carregando && mensagens.length === 0 && !pendente;

  return (
    <div
      ref={rolo}
      className={css.rolo}
      onScroll={(evento) => {
        const alvo = evento.currentTarget;
        const distancia = alvo.scrollHeight - alvo.scrollTop - alvo.clientHeight;
        grudado.current = distancia < 80;
        setLonge(distancia > 320);
      }}
    >
      <div ref={fio} className={css.fio}>
        {carregando ? <Esqueleto /> : null}
        {vazio ? <BoasVindas nome={props.nome} comecar={props.comecar} ocupado={props.ocupado} vestibular={chat?.vestibular ?? null} /> : null}
        {!carregando
          ? mensagens.map((mensagem) =>
              mensagem.role === "aluno" ? (
                <BalaoAluno
                  key={mensagem.id}
                  texto={mensagem.text}
                  imagem={mensagem.imagem && chat ? {
                    src: `/api/chats/${encodeURIComponent(chat.id)}/imagens/${encodeURIComponent(mensagem.imagem.id)}`,
                    descricao: mensagem.imagem.descricao,
                    abrir: true,
                    largura: mensagem.imagem.largura,
                    altura: mensagem.imagem.altura,
                  } : undefined}
                  arquivo={mensagem.arquivo}
                />
              ) : (
                <MensagemTutor
                  key={mensagem.id}
                  mensagem={mensagem}
                  recem={mensagem.id === props.recem}
                  pensamento={props.pensamentos[mensagem.id]}
                  ultima={mensagem.id === ultimaTutor}
                  viva={mensagem.id === ultimaTutor && !pendente}
                  ocupado={props.ocupado}
                  plano={props.plano}
                  falando={Boolean(props.falandoTexto) && props.falandoTexto === mensagem.turn?.speechText}
                  ouvir={props.ouvir}
                  escolher={props.escolher}
                  abrirAba={props.abrirAba}
                />
              ),
            )
          : null}
        {pendente ? (
          <>
            {pendente.tipo !== "voz" || pendente.texto ? (
              <BalaoAluno texto={pendente.texto} imagem={pendente.imagem ? { src: pendente.imagem, descricao: "" } : undefined} arquivo={pendente.arquivo} recem />
            ) : null}
            {parcial ? (
              <article className={css.tutor} data-escrevendo="true">
                <Cabeca escrevendo />
                <TextoRico texto={parcial} className={css.leitura} />
              </article>
            ) : (
              <article className={css.tutor}>
                <Pensando desde={pendente.desde} tipo={pendente.tipo} atividade={props.atividade} mensagens={props.mensagensEspera} etapas={props.etapas} />
              </article>
            )}
          </>
        ) : null}
        {erro ? (
          <div className={`y-alerta ${css.erro}`} data-nivel="erro" role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            <div>
              <p>{erro.mensagem}</p>
              {erro.voltou ? <p className={css.erroDica}>Sua pergunta voltou para o campo.</p> : null}
            </div>
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={props.fecharErro}>Fechar</button>
          </div>
        ) : null}
        {nota && !erro ? (
          <p className={css.nota} role="status">
            <Square size={12} aria-hidden="true" /> {nota}
          </p>
        ) : null}
      </div>
      {longe ? (
        <button
          type="button"
          className={css.descer}
          aria-label="Ir para a última mensagem"
          onClick={() => {
            grudado.current = true;
            descer(true);
          }}
        >
          <ArrowDown size={18} aria-hidden="true" />
        </button>
      ) : null}
      <BarraSelecao
        raiz={rolo}
        chatId={chat?.id ?? null}
        versao={mensagens.length}
        perguntar={props.perguntarTrecho}
        simplificar={props.simplificarTrecho}
        ocupado={props.ocupado}
      />
    </div>
  );
}

function Esqueleto() {
  return (
    <div className={css.esqueleto} aria-label="Abrindo o chat">
      <span className="y-esqueleto" style={{ width: "42%", height: 38, marginLeft: "auto", borderRadius: 16 }} />
      <span className="y-esqueleto" style={{ width: "88%", height: 16 }} />
      <span className="y-esqueleto" style={{ width: "76%", height: 16 }} />
      <span className="y-esqueleto" style={{ width: "64%", height: 16 }} />
    </div>
  );
}

function sugestoesDoPreparo(vestibular: VestibularChat): { titulo: string; itens: Sugestao[] } | null {
  const exame = exameDe(vestibular.exame);
  const materia = MATERIAS[vestibular.materia];
  if (!exame || !materia) return null;
  const naProva = vestibular.exame === "outro" ? "nessa prova" : `no ${exame.sigla}`;
  return {
    titulo: `${vestibular.exame === "outro" ? vestibular.nomeLivre ?? "Concurso" : exame.sigla} · ${materia.nome}`,
    itens: temasDe(exame, vestibular.materia).slice(0, 3).map((tema, indice) => ({
      Icone: ICONES_DO_PREPARO[indice] ?? Pin,
      titulo: tema.nome,
      texto: `Me explica ${tema.nome} do jeito que cai ${naProva}, e no fim me dá uma questão no estilo da prova.`,
      dica: tema.incidencia === "alta" ? "Cai muito" : "Costuma cair",
      cor: materia.cor,
    })),
  };
}

function BoasVindas({ nome, comecar, ocupado, vestibular }: { nome: string; comecar: (texto: string) => void; ocupado: boolean; vestibular: VestibularChat | null }) {
  const primeiro = nome.trim().split(/\s+/)[0] ?? "";
  const preparo = vestibular ? sugestoesDoPreparo(vestibular) : null;
  const sugestoes = preparo?.itens ?? SUGESTOES;
  return (
    <section className={css.boasVindas} aria-labelledby="boas-vindas-titulo">
      <div className={css.boasVindasSelo}>
        <IconeYoka tamanho={56} animacao="entrada" />
      </div>
      <p className="y-kicker y-entra" style={{ "--i": 1 } as CSSProperties}>
        {saudacao()}{primeiro && primeiro !== "Você" ? `, ${primeiro}` : ""}
      </p>
      <h2 id="boas-vindas-titulo" className="y-entra" style={{ "--i": 2 } as CSSProperties}>
        {preparo ? "Por qual tema começamos?" : "Sobre o que vamos estudar hoje?"}
      </h2>
      <p className={`${css.boasVindasTexto} y-entra`} style={{ "--i": 3 } as CSSProperties}>
        {preparo
          ? `Os temas de ${preparo.titulo} que mais aparecem. Escolha um ou pergunte o que quiser.`
          : "Pergunte qualquer coisa. Se o pedido estiver amplo, eu pergunto o recorte antes de explicar."}
      </p>
      <div className={css.sugestoes}>
        {sugestoes.map((sugestao, indice) => (
          <button
            key={sugestao.titulo}
            type="button"
            className={`${css.sugestao} y-entra`}
            style={{ "--i": 4 + indice, "--cor": sugestao.cor } as CSSProperties}
            disabled={ocupado}
            onClick={() => comecar(sugestao.texto)}
          >
            <span className={css.sugestaoEmoji} aria-hidden="true">
              <sugestao.Icone size={24} />
            </span>
            <strong>{sugestao.titulo}</strong>
            <span>{sugestao.dica}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

type ImagemDoBalao = { src: string; descricao: string; abrir?: boolean; largura?: number; altura?: number };

const ALTURA_FOTO = 340;
const ALTURA_FIGURA = 420;

export function medidaNaTela(largura: number | undefined, altura: number | undefined, tetoAltura: number): { width: number; height: number } | null {
  if (!largura || !altura || !Number.isFinite(largura) || !Number.isFinite(altura) || largura <= 0 || altura <= 0) return null;
  const escala = Math.min(1, tetoAltura / altura);
  return { width: Math.max(1, Math.round(largura * escala)), height: Math.max(1, Math.round(altura * escala)) };
}

function medidaDaFigura(svg: string | null): { width: number; height: number } | null {
  const abertura = /^\s*<svg\b[^>]*>/i.exec(svg ?? "")?.[0] ?? "";
  if (!abertura) return null;
  const numero = (nome: string) => Number(new RegExp(`\\s${nome}\\s*=\\s*["']\\s*([\\d.]+)(?:px)?\\s*["']`, "i").exec(abertura)?.[1] ?? NaN);
  const caixa = /\sviewBox\s*=\s*["']\s*-?[\d.]+[\s,]+-?[\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)\s*["']/i.exec(abertura);
  const largura = numero("width");
  const altura = numero("height");
  if (largura > 0 && altura > 0) return medidaNaTela(largura, altura, ALTURA_FIGURA);
  return caixa ? medidaNaTela(Number(caixa[1]), Number(caixa[2]), ALTURA_FIGURA) : null;
}

function textoAlternativo(descricao: string) {
  const limpo = descricao.replace(/\s+/g, " ").trim();
  if (!limpo) return "Imagem enviada";
  return limpo.length > 300 ? `Imagem enviada. ${limpo.slice(0, 299)}…` : `Imagem enviada. ${limpo}`;
}

function BalaoAluno({ texto, imagem, arquivo, recem = false }: { texto: string; imagem?: ImagemDoBalao; arquivo?: ArquivoNaTela; recem?: boolean }) {
  const medida = imagem ? medidaNaTela(imagem.largura, imagem.altura, ALTURA_FOTO) : null;
  // eslint-disable-next-line @next/next/no-img-element
  const figura = imagem ? <img src={imagem.src} alt={textoAlternativo(imagem.descricao)} loading="lazy" decoding="async" {...(medida ?? {})} /> : null;
  return (
    <div className={css.aluno} data-recem={recem}>
      {arquivo ? <CartaoArquivo arquivo={arquivo} /> : null}
      {imagem && figura ? (
        imagem.abrir ? (
          <a className={css.alunoImagem} href={imagem.src} target="_blank" rel="noopener noreferrer" aria-label="Abrir a imagem em tamanho maior">
            {figura}
          </a>
        ) : (
          <span className={css.alunoImagem}>{figura}</span>
        )
      ) : null}
      {texto ? <p>{texto}</p> : null}
    </div>
  );
}

function Cabeca({ falando = false, escrevendo = false, quieta = false }: { falando?: boolean; escrevendo?: boolean; quieta?: boolean }) {
  return (
    <div className={quieta ? `${css.cabeca} yk--quieta` : css.cabeca} data-falando={falando}>
      <IconeYoka tamanho={24} animacao={falando || escrevendo ? "falando" : "parada"} />
      <span>Yoka</span>
      {falando ? (
        <span className={css.ondinha} aria-label="Lendo em voz alta">
          <i /><i /><i /><i />
        </span>
      ) : null}
    </div>
  );
}

function dominio(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function Fontes({ fontes }: { fontes: TurnoPublico["sources"] }) {
  const citadas = fontes.filter((fonte) => fonte.citada).length;
  return (
    <section className={css.fontes} aria-label={`${fontes.length} ${fontes.length === 1 ? "fonte" : "fontes"}`}>
      <header className={css.fontesTopo}>
        <BookOpen size={14} aria-hidden="true" />
        <span>Fontes</span>
        <span className={css.fontesConta}>{fontes.length}</span>
        {citadas > 0 && citadas < fontes.length ? <span className={css.fontesNota}>{citadas} {citadas === 1 ? "citada" : "citadas"}</span> : null}
      </header>
      <ol className={css.fontesLista}>
        {fontes.map((fonte, indice) => {
          const site = dominio(fonte.url);
          return (
            <li key={fonte.id} style={{ "--i": indice } as CSSProperties}>
              <a href={fonte.url} target="_blank" rel="noopener noreferrer" className={css.fonte} data-citada={fonte.citada === true}>
                <span className={css.fonteSite}>
                  <span className={css.fonteNumero}>{indice + 1}</span>
                  <span className={css.fonteDominio}>{site || "fonte"}</span>
                  <ExternalLink size={12} aria-hidden="true" />
                </span>
                {fonte.citada ? <span className={css.fonteCitada}>citada na resposta</span> : null}
                <span className={css.fonteTitulo}>{fonte.title}</span>
                {fonte.snippet ? <span className={css.fonteTrecho}>{fonte.snippet}</span> : null}
                <span className="sr-only">(abre em nova aba)</span>
              </a>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function MensagemTutor({
  mensagem,
  pensamento,
  recem,
  ultima,
  viva,
  ocupado,
  plano,
  falando,
  ouvir,
  escolher,
  abrirAba,
}: {
  mensagem: MensagemChat;
  pensamento?: Pensamento;
  recem: boolean;
  ultima: boolean;
  viva: boolean;
  ocupado: boolean;
  plano: PlanoInicio;
  falando: boolean;
  ouvir: ((texto: string) => void) | null;
  escolher: (key: string, label: string) => void;
  abrirAba: (aba: Ferramenta) => void;
}) {
  void plano;
  const turno = mensagem.turn;
  const [copiado, setCopiado] = useState(false);
  const [verEtapas, setVerEtapas] = useState(false);
  const idEtapas = useId();
  if (!turno) {
    return (
      <article className={css.tutor} data-mensagem={mensagem.id}>
        <Cabeca quieta={!viva} />
        <div data-leitura><TextoRico texto={mensagem.text} className={css.leitura} /></div>
      </article>
    );
  }
  const texto = textoPrincipal(turno, mensagem.text);
  const figura = figuraComoImagem(turno.figura);
  const medidaFigura = figura ? medidaDaFigura(turno.figura) : null;

  return (
    <article className={css.tutor} data-recem={recem} data-modo={turno.mode} data-mensagem={mensagem.id}>
      <Cabeca falando={falando} quieta={!viva && !falando} />
      {turno.mode === "corrigir" ? <Correcao turno={turno} abrirAba={abrirAba} /> : null}
      {texto ? <div data-leitura><TextoRico texto={texto} className={css.leitura} /></div> : null}

      {turno.mode === "perguntar" && turno.options.length > 0 ? (
        <div className={css.opcoes} role="group" aria-label="Escolha um recorte">
          {turno.options.map((opcao, indice) => (
            <button
              key={opcao.key}
              type="button"
              className={css.opcao}
              style={{ "--i": indice } as CSSProperties}
              disabled={!ultima || ocupado}
              onClick={() => {
                escolher(opcao.key, opcao.label);
                document.getElementById("compositor-campo")?.focus();
              }}
            >
              <span className={css.opcaoLetra}>{opcao.key}</span>
              <span>{opcao.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {figura ? (
        <figure className={css.figura}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={figura} alt="Figura desenhada pela Yoka para esta explicação" loading="lazy" {...(medidaFigura ?? {})} />
        </figure>
      ) : null}

      {turno.playground ? <Playground playground={turno.playground} /> : null}

      {turno.images.length > 0 ? (
        <div className={css.imagens}>
          {turno.images.slice(0, 4).map((imagem) => (
            <a key={imagem.id} href={imagem.url} target="_blank" rel="noopener noreferrer" className={css.imagem}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/imagem?src=${encodeURIComponent(imagem.url)}`} alt={imagem.title} loading="lazy" referrerPolicy="no-referrer" />
              <span>{imagem.title}</span>
            </a>
          ))}
        </div>
      ) : null}

      {turno.sources.length > 0 ? <Fontes fontes={turno.sources} /> : null}

      {turno.exam && turno.exam.length > 0 ? (
        <button type="button" className={`y-chip ${css.atalho}`} style={{ "--chip-cor": "var(--c-prova)" } as CSSProperties} onClick={() => abrirAba("prova")}>
          <ClipboardList size={15} aria-hidden="true" /> Abrir a prova
        </button>
      ) : null}
      {turno.mode === "cartoes" ? (
        <button type="button" className={`y-chip ${css.atalho}`} style={{ "--chip-cor": "var(--c-cartoes)" } as CSSProperties} onClick={() => abrirAba("cartoes")}>
          <Layers size={15} aria-hidden="true" /> Revisar {turno.cardCount ? `${turno.cardCount} cartões` : "os cartões"}
        </button>
      ) : null}
      {/desafio com \d+ perguntas/i.test(turno.explanation) ? (
        <button type="button" className={`y-chip ${css.atalho}`} style={{ "--chip-cor": "var(--c-desafio)" } as CSSProperties} onClick={() => abrirAba("desafio")}>
          <Trophy size={15} aria-hidden="true" /> Jogar o desafio
        </button>
      ) : null}

      {texto || pensamento ? (
        <div className={css.acoesMsg}>
          {texto && ouvir && turno.speechText ? (
            <button type="button" className={css.acaoMsg} onClick={() => ouvir(turno.speechText)}>
              {falando ? <Square size={13} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
              {falando ? "Parar" : "Ouvir"}
            </button>
          ) : null}
          {texto ? (
            <button
              type="button"
              className={css.acaoMsg}
              onClick={() => {
                void navigator.clipboard?.writeText(texto).then(() => {
                  setCopiado(true);
                  window.setTimeout(() => setCopiado(false), 1600);
                });
              }}
            >
              {copiado ? <Check className="y-anim-pop" size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copiado ? "Copiado" : "Copiar"}
            </button>
          ) : null}
          {pensamento ? (
            <BotaoPensou pensamento={pensamento} aberto={verEtapas} controla={idEtapas} alternar={() => setVerEtapas((valor) => !valor)} className={css.acaoMsg} />
          ) : null}
        </div>
      ) : null}
      {pensamento ? <EtapasPensadas id={idEtapas} pensamento={pensamento} aberto={verEtapas} /> : null}
    </article>
  );
}

function textoPrincipal(turno: TurnoPublico, reserva: string): string {
  if (turno.mode === "perguntar") return turno.question || reserva;
  if (turno.mode === "corrigir") return "";
  return turno.explanation || reserva;
}

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function Correcao({ turno, abrirAba }: { turno: TurnoPublico; abrirAba: (aba: Ferramenta) => void }) {
  const total = turno.results?.length ?? 0;
  const nota = typeof turno.score === "number" ? turno.score : null;
  const fracao = nota !== null && total ? nota / total : 0;
  return (
    <div className={css.correcao} style={{ "--fracao": fracao } as CSSProperties}>
      {nota !== null && total ? (
        <div className={css.correcaoNota}>
          <svg viewBox="0 0 44 44" aria-hidden="true">
            <circle cx="22" cy="22" r="19" />
            <circle cx="22" cy="22" r="19" className={css.correcaoArco} pathLength={100} data-nivel={nivelDaNota(fracao)} />
          </svg>
          <span>
            <strong>{numero.format(nota)}</strong>/{total}
          </span>
        </div>
      ) : null}
      <div className={css.correcaoTexto}>
        {turno.praise ? <p className={css.elogio}>{turno.praise}</p> : null}
        {turno.critique ? <p className={css.critica}>{turno.critique}</p> : null}
        <button type="button" className="y-btn y-btn--sm y-btn--suave" onClick={() => abrirAba("prova")}>
          <ClipboardList size={15} aria-hidden="true" /> Ver a correção na folha
        </button>
      </div>
    </div>
  );
}

