"use client";

import dynamic from "next/dynamic";
import { Headphones, Lock, PanelLeft, PanelRight, Pencil, Sparkles, Wrench } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, ErroApi, mensagemDe } from "@/lib/cliente/api";
import type { ChatPublico, ResumoChat } from "@/lib/diario/diario";
import { lembreteDe } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import { relogioEmSaoPaulo } from "@/lib/identidade/pausa";
import { paraRevisar } from "@/lib/cartoes/revisao";
import { AVISO_PARADA, textoNaConversa } from "@/lib/tutor/presenca";
import { nomeProvisorio, tituloOtimistaCai } from "@/lib/tutor/titulo";
import type { Entrada } from "@/lib/tutor/types";
import { AvisosProvider, useAvisos } from "../ui/avisos";
import type { Ferramenta } from "../ui/ferramentas";
import { Modal } from "../ui/modal";
import { TelaBloqueio } from "../tela-bloqueio";
import { usePausa } from "../usar-pausa";
import { Compositor } from "./compositor";
import { imagemDeBase64, type ImagemAnexada } from "./imagem-envio";
import type { Inicio, PlanoInicio } from "./contrato";
import { Conversa, type Pendente } from "./conversa";
import type { EtapaVista, Pensamento } from "./pensamento";
import type { IdModelo } from "@/lib/tutor/modelos";
import { Faixas } from "./faixa";
import { Lateral } from "./lateral";
import { useVoz } from "./usar-voz";
import css from "./estudio.module.css";

const PainelEstudo = dynamic(() => import("./painel/painel").then((m) => ({ default: m.PainelEstudo })), {
  ssr: false,
  loading: () => <div className={css.painelCarregando}><span className="y-girador" /></div>,
});
const Configuracao = dynamic(() => import("./configuracao").then((m) => ({ default: m.Configuracao })), { ssr: false });
const ConversaVoz = dynamic(() => import("./voz-conversa").then((m) => ({ default: m.ConversaVoz })), { ssr: false });

const TELA_ESTREITA = "(max-width: 860px)";
const PAINEL_SOBREPOSTO = "(max-width: 1180px)";

function ouvirMidia(consulta: string) {
  return (avisar: () => void) => {
    const media = window.matchMedia(consulta);
    media.addEventListener("change", avisar);
    return () => media.removeEventListener("change", avisar);
  };
}
const ouvirEstreita = ouvirMidia(TELA_ESTREITA);
const ouvirSobreposto = ouvirMidia(PAINEL_SOBREPOSTO);
const estreitaAgora = () => window.matchMedia(TELA_ESTREITA).matches;
const sobrepostoAgora = () => window.matchMedia(PAINEL_SOBREPOSTO).matches;
const nao = () => false;

function lembrarChat(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("c", id);
  else url.searchParams.delete("c");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function resumoDe(chat: ChatPublico): ResumoChat {
  return { id: chat.id, title: chat.title, updatedAt: chat.updatedAt, lembrete: lembreteDe(chat.memory), temMemoria: Boolean(chat.memory.summary || chat.memory.subject) };
}

function abaQueNasceu(tipo: Entrada["type"], antes: ChatPublico, depois: ChatPublico): Ferramenta | null {
  if (tipo === "prova" && depois.provas.length > antes.provas.length) return "prova";
  if (tipo === "tentativa") return "prova";
  if (tipo === "cartoes" && depois.cartoes.length > antes.cartoes.length) return "cartoes";
  if (tipo === "desafio" && (depois.desafios?.length ?? 0) > (antes.desafios?.length ?? 0)) return "desafio";
  return null;
}

type Props = {
  inicio: Inicio;
  chatInicial: ChatPublico | null;
  manutencao: { texto: string; ate: string | null } | null;
  liberacao: number;
};

export function Estudio(props: Props) {
  return (
    <AvisosProvider>
      <EstudioMiolo {...props} />
    </AvisosProvider>
  );
}

function EstudioMiolo({ inicio, chatInicial, manutencao, liberacao }: Props) {
  const avisar = useAvisos();
  const pausa = usePausa(liberacao);
  const [chats, setChats] = useState(inicio.chats);
  const [chat, setChat] = useState<ChatPublico | null>(chatInicial);
  const [perfil, setPerfil] = useState<Perfil>(inicio.perfil);
  const [plano, setPlano] = useState<PlanoInicio>(inicio.plano);
  const [rascunho, setRascunho] = useState("");
  const [imagem, setImagem] = useState<ImagemAnexada | null>(null);
  const [citacao, setCitacao] = useState("");
  const [modelo, setModelo] = useState<string>(inicio.modelo);
  const [pendente, setPendente] = useState<Pendente | null>(null);
  const [parcial, setParcial] = useState("");
  const [etapas, setEtapas] = useState<EtapaVista[]>([]);
  const [pensouPor, setPensouPor] = useState(0);
  const [pensamentos, setPensamentos] = useState<Record<string, Pensamento>>({});
  const etapasDoTurno = useRef<EtapaVista[]>([]);
  const [erro, setErro] = useState("");
  const [nota, setNota] = useState("");
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [aba, setAba] = useState<Ferramenta | null>(null);
  const [lateralAberta, setLateralAberta] = useState(false);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  const [vozAberta, setVozAberta] = useState(false);
  const [recem, setRecem] = useState<string | null>(null);
  const [apagando, setApagando] = useState<ResumoChat | null>(null);
  const [renomeando, setRenomeando] = useState(false);
  const estreita = useSyncExternalStore(ouvirEstreita, estreitaAgora, nao);
  const sobreposto = useSyncExternalStore(ouvirSobreposto, sobrepostoAgora, nao);
  const trava = useRef(false);
  const cancelar = useRef<AbortController | null>(null);
  const chatAtual = useRef<string | null>(chatInicial?.id ?? null);
  const voz = useVoz(avisar);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const ocupado = pendente !== null;
  const aqui = pendente !== null && pendente.chatId === chat?.id;
  const [naoLidas, setNaoLidas] = useState<string[]>([]);
  const emManutencao = manutencao !== null;

  if (pausa && (lateralAberta || configAberta || vozAberta)) {
    setLateralAberta(false);
    setConfigAberta(false);
    setVozAberta(false);
  }

  const atualizarPlano = useCallback(async () => {
    try {
      const resposta = await fetch("/api/planos", { cache: "no-store" });
      if (!resposta.ok) return;
      const dados = (await resposta.json()) as { restantes?: number; teto?: number };
      if (typeof dados.restantes === "number") {
        const { restantes, teto } = dados;
        setPlano((atual) => ({ ...atual, restantes, teto: typeof teto === "number" ? teto : atual.teto }));
      }
    } catch {
    }
  }, []);

  const registrar = useCallback((novo: ChatPublico) => {
    if (chatAtual.current === novo.id) setChat(novo);
    setChats((lista) => [resumoDe(novo), ...lista.filter((item) => item.id !== novo.id)]);
  }, []);

  const aplicarChat = useCallback((novo: ChatPublico) => registrar(novo), [registrar]);

  const executar = useCallback(async (entrada: Entrada, alvo: ChatPublico | null = null): Promise<ChatPublico | null> => {
    const destino = alvo ?? chat;
    if (!destino || trava.current) return null;
    trava.current = true;
    setErro("");
    setNota("");
    setParcial("");
    setEtapas([]);
    setPensouPor(0);
    etapasDoTurno.current = [];
    const inicio = Date.now();
    let escreveuEm = 0;
    const imagemEnviada = entrada.type === "fala" && entrada.imagem ? imagemDeBase64(entrada.imagem) : null;
    setPendente({ chatId: destino.id, texto: textoNaConversa(entrada), desde: Date.now(), tipo: entrada.type, ...(imagemEnviada ? { imagem: imagemEnviada.url } : {}) });
    const devolve = entrada.type === "fala" || entrada.type === "explicar_de_volta" ? entrada.text : "";
    if (devolve) setRascunho("");
    if (imagemEnviada) setImagem(null);
    const nomeLocal = entrada.type === "fala" && destino.title === "Chat novo" ? nomeProvisorio(entrada.text) : "";
    if (nomeLocal) setChats((lista) => lista.map((item) => (item.id === destino.id ? { ...item, title: nomeLocal } : item)));
    const controle = new AbortController();
    cancelar.current = controle;
    const acompanha = entrada.type === "fala" || entrada.type === "escolha" || entrada.type === "voz" || entrada.type === "explicar_de_volta";
    try {
      const { chat: novo } = await api.turno(
        destino.id,
        entrada,
        controle.signal,
        acompanha
          ? (texto) => {
              if (texto && !escreveuEm) {
                escreveuEm = Date.now();
                setPensouPor(Math.round((escreveuEm - inicio) / 1000));
              }
              setParcial(texto);
            }
          : undefined,
        (etapa) => {
          const antes = etapasDoTurno.current.find((item) => item.id === etapa.id);
          if (antes && (!etapa.detalhe || etapa.detalhe === antes.detalhe)) return;
          etapasDoTurno.current = antes
            ? etapasDoTurno.current.map((item) => (item === antes ? { ...item, detalhe: etapa.detalhe } : item))
            : [...etapasDoTurno.current, etapa];
          setEtapas(etapasDoTurno.current);
        },
      );
      registrar(novo);
      const longe = chatAtual.current !== destino.id;
      if (longe) {
        setNaoLidas((lista) => (lista.includes(destino.id) ? lista : [...lista, destino.id]));
        avisar(`Resposta pronta em “${novo.title || "Chat novo"}”.`, "ok");
      }
      const ultima = novo.messages.at(-1);
      if (ultima?.role === "tutor") {
        setRecem(ultima.id);
        const segundos = Math.round(((escreveuEm || Date.now()) - inicio) / 1000);
        const passou = etapasDoTurno.current;
        if (passou.length > 0) setPensamentos((mapa) => ({ ...mapa, [ultima.id]: { segundos, etapas: passou } }));
      }
      const nasceu = longe ? null : abaQueNasceu(entrada.type, destino, novo);
      if (nasceu) setAba(nasceu);
      void atualizarPlano();
      return novo;
    } catch (falha) {
      if (nomeLocal && (!(falha instanceof ErroApi) || tituloOtimistaCai(falha.codigo, falha.message, falha.nomeGuardado))) {
        setChats((lista) => lista.map((item) => (item.id === destino.id ? { ...item, title: destino.title } : item)));
      }
      if (chatAtual.current !== destino.id) {
        if (!(falha instanceof ErroApi && (falha.codigo === "CANCELADO" || falha.codigo === "BLOQUEIO"))) {
          avisar(`A resposta em “${destino.title || "Chat novo"}” falhou. A pergunta não contou na cota.`, "erro");
        }
        return null;
      }
      if (devolve) setRascunho((atual) => (atual.trim() ? atual : devolve));
      if (imagemEnviada) setImagem((atual) => atual ?? imagemEnviada);
      if (falha instanceof ErroApi && falha.codigo === "CANCELADO") {
        if (entrada.type !== "voz") setNota(AVISO_PARADA);
        return null;
      }
      if (falha instanceof ErroApi && falha.codigo === "BLOQUEIO") return null;
      setErro(mensagemDe(falha, "O turno falhou. Tente de novo."));
      return null;
    } finally {
      if (cancelar.current === controle) cancelar.current = null;
      trava.current = false;
      setPendente(null);
      setParcial("");
      setEtapas([]);
    }
  }, [chat, registrar, atualizarPlano, avisar]);

  const parar = useCallback(() => {
    cancelar.current?.abort();
  }, []);

  useEffect(() => {
    if (!aqui) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      evento.preventDefault();
      parar();
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aqui, parar]);

  const lida = useRef<string | null>(null);
  useEffect(() => {
    if (!recem || !perfil.vozAuto || !plano.voz || vozAberta || lida.current === recem) return;
    const mensagem = chat?.messages.find((item) => item.id === recem);
    const fala = mensagem?.turn?.speechText;
    lida.current = recem;
    if (fala) void voz.ouvir(fala);
  }, [recem, perfil.vozAuto, plano.voz, vozAberta, chat, voz]);

  const criarChat = useCallback(async (): Promise<ChatPublico | null> => {
    try {
      const { chat: novo } = await api.criarChat();
      chatAtual.current = novo.id;
      setChat(novo);
      setChats((lista) => [resumoDe(novo), ...lista]);
      lembrarChat(novo.id);
      return novo;
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui abrir um chat novo."), "erro");
      return null;
    }
  }, [avisar]);

  const abrirChat = useCallback(async (id: string) => {
    if (id === chatAtual.current && chat) {
      setLateralAberta(false);
      return;
    }
    voz.parar();
    setVozAberta(false);
    chatAtual.current = id;
    setNaoLidas((lista) => lista.filter((item) => item !== id));
    setAbrindo(id);
    setErro("");
    setNota("");
    setRascunho("");
    setImagem(null);
    setLateralAberta(false);
    try {
      const { chat: lido } = await api.lerChat(id);
      if (chatAtual.current !== id) return;
      setChat(lido);
      setRecem(null);
      setAba((atual) => (atual && !sobreposto ? atual : null));
      lembrarChat(id);
    } catch (falha) {
      if (chatAtual.current === id) avisar(mensagemDe(falha, "Não consegui abrir esse chat."), "erro");
    } finally {
      setAbrindo((atual) => (atual === id ? null : atual));
    }
  }, [chat, avisar, voz, sobreposto]);

  const novoChat = useCallback(async () => {
    voz.parar();
    setErro("");
    setNota("");
    setRascunho("");
    setImagem(null);
    setAba(null);
    setLateralAberta(false);
    const vazio = chats.find((item) => item.title === "Chat novo" && !item.temMemoria);
    if (vazio && vazio.id !== chat?.id) {
      void abrirChat(vazio.id);
      return;
    }
    if (chat && chat.messages.length === 0 && pendente?.chatId !== chat.id) return;
    await criarChat();
  }, [chats, chat, criarChat, voz, abrirChat, pendente]);

  const comecar = useCallback(async (texto: string, anexo: ImagemAnexada | null = null) => {
    const limpo = texto.trim();
    if ((!limpo && !anexo) || trava.current) return;
    let alvo = chat;
    if (!alvo) {
      trava.current = true;
      try {
        alvo = await criarChat();
      } finally {
        trava.current = false;
      }
    }
    if (alvo) await executar({ type: "fala", text: limpo.slice(0, 4000), ...(anexo ? { imagem: anexo.base64 } : {}) }, alvo);
  }, [chat, criarChat, executar]);

  const renomear = useCallback(async (id: string, titulo: string) => {
    const limpo = titulo.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!limpo) return;
    const antes = chats.find((item) => item.id === id)?.title;
    setChats((lista) => lista.map((item) => (item.id === id ? { ...item, title: limpo } : item)));
    if (chat?.id === id) setChat({ ...chat, title: limpo });
    try {
      const { chat: novo } = await api.renomearChat(id, limpo);
      registrar(novo);
    } catch (falha) {
      if (antes) setChats((lista) => lista.map((item) => (item.id === id ? { ...item, title: antes } : item)));
      avisar(mensagemDe(falha, "Não consegui renomear."), "erro");
    }
  }, [chats, chat, registrar, avisar]);

  const esquecer = useCallback(async (id: string) => {
    try {
      const { chat: novo } = await api.esquecerMemoria(id);
      registrar(novo);
      avisar("A memória deste chat foi esquecida. As mensagens ficam.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui esquecer a memória."), "erro");
    }
  }, [registrar, avisar]);

  const confirmarApagar = useCallback(async () => {
    const alvo = apagando;
    if (!alvo) return;
    setApagando(null);
    try {
      await api.apagarChat(alvo.id);
      setChats((lista) => lista.filter((item) => item.id !== alvo.id));
      if (chatAtual.current === alvo.id) {
        chatAtual.current = null;
        setChat(null);
        setAba(null);
        lembrarChat(null);
      }
      avisar("Chat apagado.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui apagar."), "erro");
    }
  }, [apagando, avisar]);

  const perguntar = useCallback((texto: string) => {
    if (sobreposto) setAba(null);
    void comecar(texto);
  }, [comecar, sobreposto]);

  const executarDoPainel = useCallback(async (entrada: Entrada) => Boolean(await executar(entrada)), [executar]);

  const devidos = useMemo(() => (chat ? paraRevisar(chat.cartoes, agora).length : 0), [chat, agora]);
  const temTutor = Boolean(chat?.messages.some((item) => item.role === "tutor" && item.turn?.mode !== "erro"));
  const painelAberto = Boolean(chat && aba);

  if (pausa) return <TelaBloqueio motivo={pausa.motivo} ate={pausa.ate} />;

  return (
    <div
      className={css.estudio}
      data-lateral={lateralRecolhida ? "recolhida" : "aberta"}
      data-painel={painelAberto ? "aberto" : "fechado"}
      data-movimento={inicio.atividadeVisual.movimento}
    >
      <Lateral
        chats={chats}
        atual={chat?.id ?? null}
        abrindo={abrindo}
        usuario={inicio.usuario}
        perfil={perfil}
        plano={plano}
        aberta={lateralAberta}
        estreita={estreita}
        recolhida={lateralRecolhida}
        ocupado={ocupado}
        respondendo={pendente?.chatId ?? null}
        naoLidas={naoLidas}
        fechar={() => setLateralAberta(false)}
        recolher={() => setLateralRecolhida((valor) => !valor)}
        novoChat={() => void novoChat()}
        abrir={(id) => void abrirChat(id)}
        renomear={(id, titulo) => void renomear(id, titulo)}
        esquecer={(id) => void esquecer(id)}
        apagar={setApagando}
        abrirConfig={() => setConfigAberta(true)}
      />

      <main className={css.centro} aria-busy={ocupado}>
        <header className={css.topo}>
          <button
            type="button"
            className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.soEstreita}`}
            aria-label="Abrir a lista de chats"
            onClick={() => setLateralAberta(true)}
          >
            <PanelLeft size={18} aria-hidden="true" />
          </button>
          {lateralRecolhida ? (
            <button type="button" className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.soLarga}`} aria-label="Mostrar a lista de chats" onClick={() => setLateralRecolhida(false)}>
              <PanelLeft size={18} aria-hidden="true" />
            </button>
          ) : null}
          <TituloDoChat
            key={chat?.id ?? "nenhum"}
            titulo={chat?.title ?? "Yoka"}
            editavel={Boolean(chat)}
            editando={renomeando}
            setEditando={setRenomeando}
            salvar={(titulo) => chat && void renomear(chat.id, titulo)}
          />
          <div className={css.topoAcoes}>
            <Cota plano={plano} />
            {plano.voz ? (
              <button
                type="button"
                className="y-btn y-btn--fantasma y-btn--icone y-btn--sm"
                aria-label="Conversar por voz"
                title="Conversar por voz"
                disabled={emManutencao}
                onClick={async () => {
                  voz.parar();
                  if (!chat) await criarChat();
                  setVozAberta(true);
                }}
              >
                <Headphones size={18} aria-hidden="true" />
              </button>
            ) : (
              <Link href="/planos" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="A conversa por voz vem no plano Tutor" title="A conversa por voz vem no plano Tutor">
                <Lock size={16} aria-hidden="true" />
              </Link>
            )}
            {chat ? (
              <button
                type="button"
                className={`y-btn y-btn--sm ${painelAberto ? "y-btn--suave" : "y-btn--fantasma"} ${css.botaoPainel}`}
                aria-pressed={painelAberto}
                onClick={() => setAba((atual) => (atual ? null : devidos > 0 ? "cartoes" : "resumo"))}
              >
                <PanelRight size={17} aria-hidden="true" />
                <span className={css.someEstreita}>Estudo</span>
                {devidos > 0 ? <span className={css.pendencia} aria-label={`${devidos} cartões para revisar`}>{devidos}</span> : null}
              </button>
            ) : null}
          </div>
        </header>

        <Faixas anuncio={inicio.anuncio} recado={inicio.recado} />
        {manutencao ? (
          <div className={css.manutencao} role="status">
            <Wrench size={16} aria-hidden="true" />
            <span>
              {manutencao.texto || "A Yoka está em manutenção. Você pode ler seus chats; perguntas voltam em breve."}
              {manutencao.ate ? ` Previsão: ${relogioEmSaoPaulo(manutencao.ate)}.` : ""}
            </span>
          </div>
        ) : null}

        <Conversa
          chat={chat}
          carregando={abrindo !== null}
          nome={perfil.nome || inicio.usuario.nome}
          pendente={aqui ? pendente : null}
          etapas={etapas}
          pensamentos={pensamentos}
          pensouPor={pensouPor}
          parcial={aqui ? parcial : ""}
          erro={erro}
          nota={nota}
          recem={recem}
          ocupado={ocupado || emManutencao}
          plano={plano}
          mensagensEspera={inicio.mensagensEspera}
          atividade={inicio.atividadeVisual}
          falandoTexto={voz.falando ? voz.textoFalando : ""}
          ouvir={plano.voz ? (texto) => void voz.ouvir(texto) : null}
          escolher={(key, label) => void executar({ type: "escolha", key, label })}
          abrirAba={setAba}
          comecar={(texto) => void comecar(texto)}
          tentarDeNovo={() => setErro("")}
          perguntarTrecho={(trecho) => {
            setCitacao(trecho);
            window.requestAnimationFrame(() => document.getElementById("compositor-campo")?.focus());
          }}
          simplificarTrecho={(trecho) => void comecar(`Explique de um jeito mais simples, com um exemplo do dia a dia, este trecho da sua explicação: "${trecho}"`)}
        />

        <Compositor
          rascunho={rascunho}
          setRascunho={setRascunho}
          imagem={imagem}
          setImagem={setImagem}
          ocupado={aqui}
          respondendoEm={ocupado && !aqui ? chats.find((item) => item.id === pendente?.chatId)?.title || "outro chat" : null}
          irParaResposta={() => pendente && void abrirChat(pendente.chatId)}
          bloqueado={emManutencao}
          temTutor={temTutor}
          restantes={plano.restantes}
          voz={voz}
          podeVoz={plano.voz}
          citacao={citacao}
          modelos={inicio.modelos}
          modelo={modelo}
          escolherModelo={async (id) => {
            try {
              const { modelo: novo } = await api.escolherModelo(id as IdModelo);
              setModelo(novo);
              avisar(`Agora você está com o ${inicio.modelos.find((item) => item.id === novo)?.nome ?? "novo modelo"}.`, "ok");
            } catch (falha) {
              avisar(mensagemDe(falha, "Não deu para trocar o modelo."), "erro");
            }
          }}
          tirarCitacao={() => setCitacao("")}
          enviar={(texto, modo) => {
            if (modo === "explicar_de_volta" && chat) void executar({ type: "explicar_de_volta", text: texto.slice(0, 4000) });
            else {
              const pergunta = citacao ? `Sobre este trecho da sua explicação: "${citacao}"\n\n${texto}` : texto;
              setCitacao("");
              void comecar(pergunta.slice(0, 4000), imagem);
            }
          }}
          gerar={(tipo) => void executar({ type: tipo })}
          abrirAba={setAba}
          parar={parar}
        />
      </main>

      {chat && aba ? (
        <>
          {sobreposto ? <button type="button" className={css.cortina} aria-label="Fechar o painel de estudo" tabIndex={-1} onClick={() => setAba(null)} /> : null}
          <aside className={css.painel} data-sobreposto={sobreposto} aria-label="Painel de estudo">
            <PainelEstudo
              chat={chat}
              perfil={perfil}
              plano={plano}
              atividade={inicio.atividadeVisual}
              ocupado={ocupado || emManutencao}
              executar={executarDoPainel}
              aplicarChat={aplicarChat}
              perguntar={perguntar}
              aba={aba}
              mudarAba={setAba}
              fechar={() => setAba(null)}
            />
          </aside>
        </>
      ) : null}

      {configAberta ? (
        <Configuracao
          aberta={configAberta}
          fechar={() => setConfigAberta(false)}
          perfil={perfil}
          plano={plano}
          usuario={inicio.usuario}
          smtpConfigurado={inicio.smtpConfigurado}
          aoSalvar={(novo) => {
            setPerfil(novo);
            document.documentElement.dataset.tema = novo.tema;
            document.documentElement.dataset.letra = novo.letra;
          }}
        />
      ) : null}

      {vozAberta && chat ? (
        <ConversaVoz
          interromperAoFalar={perfil.interromperAoFalar}
          mensagensEspera={inicio.mensagensEspera}
          atividade={inicio.atividadeVisual}
          avisar={(texto) => avisar(texto, "erro")}
          responder={async (texto, cortou) => {
            const novo = await executar({ type: "voz", text: texto.slice(0, 4000), cortou });
            const ultima = [...(novo?.messages ?? [])].reverse().find((mensagem) => mensagem.role === "tutor");
            return { fala: ultima?.turn?.speechText ?? "", destaque: ultima?.turn?.destaque ?? "" };
          }}
          parar={parar}
          fechar={() => {
            parar();
            setVozAberta(false);
          }}
        />
      ) : null}

      <Modal
        aberto={apagando !== null}
        fechar={() => setApagando(null)}
        titulo="Apagar este chat?"
        rodape={
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={() => setApagando(null)}>Cancelar</button>
            <button type="button" className="y-btn y-btn--rosa" onClick={() => void confirmarApagar()}>Apagar</button>
          </>
        }
      >
        <p style={{ color: "var(--t2)" }}>
          <strong style={{ color: "var(--t1)" }}>{apagando?.title}</strong> some com as mensagens, provas, cartões e o mapa. Não dá para desfazer.
        </p>
      </Modal>
    </div>
  );
}

function Cota({ plano }: { plano: PlanoInicio }) {
  const pouco = plano.restantes <= 1;
  return (
    <Link href="/planos" className={css.cota} data-pouco={pouco} title="Perguntas restantes hoje">
      <Sparkles size={14} aria-hidden="true" />
      <span key={plano.restantes} className={css.cotaNumero}>{plano.restantes}</span>
      <span className={css.someEstreita}>{plano.restantes === 1 ? "pergunta hoje" : "perguntas hoje"}</span>
    </Link>
  );
}

function TituloDoChat({
  titulo,
  editavel,
  editando,
  setEditando,
  salvar,
}: {
  titulo: string;
  editavel: boolean;
  editando: boolean;
  setEditando: (valor: boolean) => void;
  salvar: (titulo: string) => void;
}) {
  const [valor, setValor] = useState(titulo);
  if (editando && editavel) {
    return (
      <form
        className={css.tituloForm}
        onSubmit={(evento) => {
          evento.preventDefault();
          setEditando(false);
          if (valor.trim() && valor.trim() !== titulo) salvar(valor);
        }}
      >
        <input
          className="y-campo"
          value={valor}
          maxLength={80}
          autoFocus
          aria-label="Nome do chat"
          onChange={(evento) => setValor(evento.currentTarget.value)}
          onBlur={() => {
            setEditando(false);
            if (valor.trim() && valor.trim() !== titulo) salvar(valor);
          }}
          onKeyDown={(evento) => {
            if (evento.key === "Escape") {
              evento.preventDefault();
              setValor(titulo);
              setEditando(false);
            }
          }}
        />
      </form>
    );
  }
  return (
    <h1 className={css.titulo} key={titulo}>
      {editavel ? (
        <button
          type="button"
          onDoubleClick={() => {
            setValor(titulo);
            setEditando(true);
          }}
          onClick={(evento) => {
            if (evento.detail !== 0) return;
            setValor(titulo);
            setEditando(true);
          }}
          title="Clique duas vezes para renomear"
        >
          <span>{titulo}</span>
          <Pencil size={13} aria-hidden="true" className={css.tituloLapis} />
        </button>
      ) : (
        <span>{titulo}</span>
      )}
    </h1>
  );
}
