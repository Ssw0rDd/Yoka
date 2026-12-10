"use client";

import dynamic from "next/dynamic";
import { CircleAlert, Headphones, Lock, PanelLeft, PanelRight, Pencil, Sparkles, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { api, ErroApi, EVENTO_SESSAO_EXPIRADA, mensagemDe } from "@/lib/cliente/api";
import type { ChatPublico, MensagemChat, ResumoChat } from "@/lib/diario/diario";
import { apiPreparo } from "@/lib/cliente/preparo";
import { lembreteDe } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { ofensivaComHoje, ofensivaMaisNova, ofensivaNoDia, type OfensivaCurta } from "@/lib/preparo/ofensiva-curta";
import type { ResumoPreparo } from "@/lib/preparo/resumo";
import { ehMateria, exameDe, type IdMateria } from "@/lib/vestibular/catalogo";
import {
  MAX_CATEGORIAS,
  categoriaDaMateria,
  categoriasDaPessoa,
  chatsDaSubcategoria,
  chaveDaCategoria,
  nomeDaCategoria,
  type CategoriaVestibular,
} from "@/lib/vestibular/categorias";
import { relogioEmSaoPaulo } from "@/lib/identidade/pausa";
import { paraRevisar } from "@/lib/cartoes/revisao";
import { semAbertura } from "@/lib/tutor/explicacao-parcial";
import { AVISO_PARADA, regiaoDoFio, textoNaConversa } from "@/lib/tutor/presenca";
import { paraFala } from "@/lib/tutor/texto";
import { nomeProvisorio, tituloOtimistaCai } from "@/lib/tutor/titulo";
import type { Entrada } from "@/lib/tutor/types";
import { AvisosProvider, useAvisos } from "../ui/avisos";
import { MenuContextoProvider } from "../ui/menu-contexto";
import type { Ferramenta } from "../ui/ferramentas";
import { Modal } from "../ui/modal";
import { TelaBloqueio } from "../tela-bloqueio";
import { usePausa } from "../usar-pausa";
import { Compositor } from "./compositor";
import { imagemDeBase64, type ImagemAnexada } from "./imagem-envio";
import type { ArquivoLido } from "@/lib/arquivos/texto";
import type { Inicio, PlanoInicio } from "./contrato";
import { Conversa, type ErroDoTurno } from "./conversa";
import type { Pensamento } from "./pensamento";
import {
  chatMaisNovo,
  comecarTurno,
  donoDoTurno,
  encerrarTurno,
  esquecerRecente,
  guardarRecente,
  lerTurno,
  mudarTurno,
  prepararConta,
  resumosMaisNovos,
  tornarDono,
  turno,
  turnoVigente,
  useTurnoVivo,
  type FimErro,
  type FimOk,
} from "./turno-vivo";
import type { IdModelo } from "@/lib/tutor/modelos";
import { Faixas } from "./faixa";
import { Lateral } from "./lateral";
import { guardarOfensiva, ofensivaInicial } from "./ofensiva";
import { useVoz } from "./usar-voz";
import type { AbaPreparo } from "./preparo/comum";
import { FaixaVestibular } from "./preparo/faixa-vestibular";
import { LateralVestibular, nomeDaSecao } from "../vestibular/lateral-vestibular";
import css from "./estudio.module.css";

const PainelEstudo = dynamic(() => import("./painel/painel").then((m) => ({ default: m.PainelEstudo })), {
  ssr: false,
  loading: () => <div className={css.painelCarregando}><span className="y-girador" /></div>,
});
const Configuracao = dynamic(() => import("./configuracao").then((m) => ({ default: m.Configuracao })), { ssr: false });
const ConversaVoz = dynamic(() => import("./voz-conversa").then((m) => ({ default: m.ConversaVoz })), { ssr: false });
const AreaPreparo = dynamic(() => import("./preparo/area").then((m) => ({ default: m.AreaPreparo })), {
  ssr: false,
  loading: () => <div className={css.painelCarregando}><span className="y-girador" /></div>,
});
const EscolherProva = dynamic(() => import("../vestibular/escolher-prova").then((m) => ({ default: m.EscolherProva })), { ssr: false });
const BoasVindas = dynamic(() => import("../vestibular/boas-vindas").then((m) => ({ default: m.BoasVindas })), { ssr: false });
const RedacaoNoChat = dynamic(() => import("../vestibular/redacao-chat").then((m) => ({ default: m.RedacaoNoChat })), { ssr: false });

const PEDE_REDACAO = /\breda[çc](?:ão|ao|ões|oes)\b/i;

function temaProposto(chat: ChatPublico | null): string {
  const ultima = [...(chat?.messages ?? [])].reverse().find((mensagem) => mensagem.role === "tutor");
  const texto = [ultima?.turn?.explanation, ultima?.text].filter(Boolean).join("\n");
  const achado = /^\s*[*_]*\s*tema(?:\s+proposto)?\s*:?\s*[*_]*\s*:?\s*(.+)$/im.exec(texto)?.[1] ?? "";
  return achado.replace(/[*_"“”]/g, "").trim().slice(0, 200);
}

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

function ouvirMinuto(avisar: () => void) {
  const timer = window.setInterval(avisar, 60_000);
  return () => window.clearInterval(timer);
}
const diaAgora = () => diaEmSaoPaulo();

function lembrarChat(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("c", id);
  else url.searchParams.delete("c");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function lembrarPreparo(aba: AbaPreparo | null) {
  const url = new URL(window.location.href);
  if (aba) url.searchParams.set("s", aba);
  else url.searchParams.delete("s");
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function resumoDe(chat: ChatPublico): ResumoChat {
  return {
    id: chat.id,
    title: chat.title,
    updatedAt: chat.updatedAt,
    lembrete: lembreteDe(chat.memory),
    temMemoria: Boolean(chat.memory.summary || chat.memory.subject),
    ...(chat.vestibular ? { vestibular: chat.vestibular } : {}),
  };
}

const TETO_ANUNCIO = 400;

function anuncioDaResposta(mensagem: MensagemChat): string {
  const turno = mensagem.turn;
  const bruto = !turno
    ? mensagem.text
    : turno.mode === "perguntar"
      ? turno.question
      : turno.mode === "corrigir"
        ? [turno.praise, turno.critique].filter(Boolean).join("\n")
        : turno.explanation;
  const texto = paraFala(bruto || mensagem.text);
  if (texto.length <= TETO_ANUNCIO) return texto;
  let fim = 0;
  for (const achado of texto.slice(0, TETO_ANUNCIO + 1).matchAll(/[.!?…](?=\s)/g)) fim = achado.index + 1;
  const espaco = texto.lastIndexOf(" ", TETO_ANUNCIO);
  const corte = fim > 0 ? texto.slice(0, fim) : `${texto.slice(0, espaco > 0 ? espaco : TETO_ANUNCIO).trimEnd()}…`;
  return `${corte} Continua na conversa.`;
}

function avisoDoEsquecer(aberto: ChatPublico | null): string {
  if (!aberto) return "Também apaga os cartões de revisão deste chat, com o progresso, e o mapa mental. Não dá para desfazer.";
  const cartoes = aberto.cartoes.length;
  const ramos = aberto.mindMap.length;
  const partes = [
    cartoes ? `${cartoes} ${cartoes === 1 ? "cartão" : "cartões"} de revisão, com o progresso` : "",
    ramos ? `${ramos} ${ramos === 1 ? "ramo" : "ramos"} do mapa` : "",
  ].filter(Boolean);
  return partes.length ? `Também apaga ${partes.join(", e ")}. Não dá para desfazer.` : "Não dá para desfazer.";
}

type Rascunho = { texto: string; imagem: ImagemAnexada | null; arquivo: ArquivoLido | null };
const TETO_RASCUNHO = 4000;
const CAMPO_SEM_DONO = "campo-sem-dono";
const chaveDoRascunho = (userId: string, chatId: string) => `yoka:${userId}:rascunho-chat:${chatId}`;

function lerRascunhoDaAba(userId: string, chatId: string): string {
  try {
    return sessionStorage.getItem(chaveDoRascunho(userId, chatId))?.slice(0, TETO_RASCUNHO) ?? "";
  } catch {
    return "";
  }
}

function gravarRascunhoNaAba(userId: string, chatId: string, texto: string) {
  try {
    if (texto.trim()) sessionStorage.setItem(chaveDoRascunho(userId, chatId), texto.slice(0, TETO_RASCUNHO));
    else sessionStorage.removeItem(chaveDoRascunho(userId, chatId));
  } catch {
  }
}

function abaQueNasceu(tipo: Entrada["type"], antes: ChatPublico, depois: ChatPublico): Ferramenta | null {
  if (tipo === "prova" && depois.provas.length > antes.provas.length) return "prova";
  if (tipo === "tentativa") return "prova";
  if (tipo === "cartoes" && depois.cartoes.length > antes.cartoes.length) return "cartoes";
  if (tipo === "desafio" && (depois.desafios?.length ?? 0) > (antes.desafios?.length ?? 0)) return "desafio";
  return null;
}

type Props = {
  modo: "geral" | "vestibular";
  inicio: Inicio;
  chatInicial: ChatPublico | null;
  preparoInicial?: AbaPreparo | null;
  manutencao: { texto: string; ate: string | null } | null;
  liberacao: number;
};

export function Estudio(props: Props) {
  return (
    <AvisosProvider>
      <MenuContextoProvider>
        <EstudioMiolo {...props} />
      </MenuContextoProvider>
    </AvisosProvider>
  );
}

function EstudioMiolo({ modo, inicio, chatInicial, manutencao, liberacao, preparoInicial = null }: Props) {
  const avisar = useAvisos();
  const pausa = usePausa(liberacao);
  const vestibular = modo === "vestibular";
  const router = useRouter();
  const [chats, setChats] = useState(() => resumosMaisNovos(inicio.chats, resumoDe));
  const [chat, setChat] = useState<ChatPublico | null>(() => chatMaisNovo(chatInicial));
  const [preparo, setPreparo] = useState<AbaPreparo | null>(preparoInicial);
  const [escolhendo, setEscolhendo] = useState(false);
  const [redacaoAberta, setRedacaoAberta] = useState(false);
  const [resumo, setResumo] = useState<ResumoPreparo | null>(null);
  const [versaoPreparo, setVersaoPreparo] = useState(0);
  const [perfil, setPerfil] = useState<Perfil>(inicio.perfil);
  const [plano, setPlano] = useState<PlanoInicio>(inicio.plano);
  const [ofensiva, setOfensiva] = useState<OfensivaCurta>(() => ofensivaInicial(inicio.usuario.id, inicio.ofensiva));
  const hojeSp = useSyncExternalStore(ouvirMinuto, diaAgora, () => inicio.ofensiva.dia);
  const ofensivaHoje = ofensivaNoDia(ofensiva, hojeSp);
  const [rascunho, setRascunho] = useState("");
  const [imagem, setImagem] = useState<ImagemAnexada | null>(null);
  const [arquivo, setArquivo] = useState<ArquivoLido | null>(null);
  const rascunhos = useRef(new Map<string, Rascunho>());
  const campo = useRef<Rascunho>({ texto: "", imagem: null, arquivo: null });
  const campoSemDono = useRef(false);
  const [criandoChat, setCriandoChat] = useState(false);
  const [citacao, setCitacao] = useState("");
  const [modelo, setModelo] = useState<string>(inicio.modelo);
  const userId = inicio.usuario.id;
  const { pendente, parcial, etapas } = useTurnoVivo(userId);
  const [pensamentos, setPensamentos] = useState<Record<string, Pensamento>>({});
  const [erro, setErro] = useState<ErroDoTurno | null>(null);
  const [nota, setNota] = useState("");
  const [anuncio, setAnuncio] = useState("");
  const relogioDoAnuncio = useRef(0);
  const [sessaoTerminou, setSessaoTerminou] = useState(false);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [aba, setAba] = useState<Ferramenta | null>(null);
  const [lateralAberta, setLateralAberta] = useState(false);
  const [lateralRecolhida, setLateralRecolhida] = useState(false);
  const [configAberta, setConfigAberta] = useState(false);
  const [vozAberta, setVozAberta] = useState(false);
  const [recem, setRecem] = useState<{ id: string; fluxo: boolean } | null>(null);
  const recemId = recem?.id ?? null;
  const [apagando, setApagando] = useState<ResumoChat | null>(null);
  const [esquecendo, setEsquecendo] = useState<ResumoChat | null>(null);
  const [renomeando, setRenomeando] = useState(false);
  const estreita = useSyncExternalStore(ouvirEstreita, estreitaAgora, nao);
  const sobreposto = useSyncExternalStore(ouvirSobreposto, sobrepostoAgora, nao);
  const criandoConversa = useRef(false);
  const chatAtual = useRef<string | null>(chatInicial?.id ?? null);
  const voz = useVoz(avisar);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setAgora(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    campo.current = { texto: rascunho, imagem, arquivo };
  }, [rascunho, imagem, arquivo]);

  useEffect(() => {
    const id = campoSemDono.current ? null : chatAtual.current;
    if (!id) return;
    const timer = window.setTimeout(() => gravarRascunhoNaAba(userId, id, rascunho), 400);
    return () => window.clearTimeout(timer);
  }, [userId, rascunho]);

  useEffect(() => {
    const id = chatAtual.current;
    const guardado = id ? lerRascunhoDaAba(userId, id) : "";
    if (guardado) setRascunho((atual) => atual || guardado);
  }, [userId]);

  useEffect(() => {
    const ouvir = () => setSessaoTerminou(true);
    window.addEventListener(EVENTO_SESSAO_EXPIRADA, ouvir);
    return () => window.removeEventListener(EVENTO_SESSAO_EXPIRADA, ouvir);
  }, []);

  const anunciar = useCallback((texto: string) => {
    window.clearTimeout(relogioDoAnuncio.current);
    setAnuncio("");
    if (texto) relogioDoAnuncio.current = window.setTimeout(() => setAnuncio(texto), 100);
  }, []);
  useEffect(() => {
    const relogio = relogioDoAnuncio;
    return () => window.clearTimeout(relogio.current);
  }, []);
  const ocupado = pendente !== null;
  const aqui = pendente !== null && pendente.chatId === chat?.id;
  const [naoLidas, setNaoLidas] = useState<string[]>([]);
  const emManutencao = manutencao !== null;
  const daArea = useMemo(() => chats.filter((item) => Boolean(item.vestibular) === vestibular), [chats, vestibular]);
  const categorias = useMemo(() => categoriasDaPessoa(perfil.vestibulares, chats), [perfil.vestibulares, chats]);
  const diasPorProva = useMemo(() => Object.fromEntries((resumo?.provas ?? []).map((prova) => [prova.chave, prova.dias])), [resumo]);

  const naConversa = preparo === null;
  const receberResumo = useCallback((dados: ResumoPreparo) => {
    setResumo(dados);
    const doServidor = dados.ofensiva as Partial<OfensivaCurta> | undefined;
    if (typeof dados.hoje === "string" && typeof doServidor?.atual === "number" && typeof doServidor.hojeConta === "boolean") {
      const { atual, hojeConta } = doServidor;
      setOfensiva((tela) => ofensivaMaisNova(tela, { dia: dados.hoje, atual, hojeConta }));
    }
  }, []);
  useEffect(() => {
    if (!vestibular || !naConversa) return;
    let vivo = true;
    apiPreparo.resumo().then((dados) => vivo && receberResumo(dados)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [vestibular, naConversa, versaoPreparo, receberResumo]);

  useEffect(() => {
    guardarOfensiva(userId, ofensiva);
  }, [userId, ofensiva]);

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
    guardarRecente(novo);
    if (chatAtual.current === novo.id) setChat(novo);
    setChats((lista) => [resumoDe(novo), ...lista.filter((item) => item.id !== novo.id)]);
  }, []);

  const aplicarChat = useCallback((novo: ChatPublico) => registrar(novo), [registrar]);

  const concluiu = useCallback((novo: ChatPublico, { entrada, destino, inicio, escreveuEm, etapas: passou }: FimOk) => {
    registrar(novo);
    setOfensiva((atual) => ofensivaComHoje(atual, diaEmSaoPaulo()));
    const longe = chatAtual.current !== destino.id;
    if (longe) {
      setNaoLidas((lista) => (lista.includes(destino.id) ? lista : [...lista, destino.id]));
      avisar(`Resposta pronta em “${novo.title || "Chat novo"}”.`, "ok");
    }
    const ultima = novo.messages.at(-1);
    if (ultima?.role === "tutor") {
      setRecem({ id: ultima.id, fluxo: escreveuEm > 0 && !longe });
      const fim = Date.now();
      const segundos = Math.round(((escreveuEm || fim) - inicio) / 1000);
      if (passou.length > 0) setPensamentos((mapa) => ({ ...mapa, [ultima.id]: { segundos, etapas: passou, fim } }));
      if (!longe) anunciar(perfil.vozAuto && plano.voz ? "Resposta da Yoka chegou." : anuncioDaResposta(ultima));
    }
    const nasceu = longe ? null : abaQueNasceu(entrada.type, destino, novo);
    if (nasceu) setAba(nasceu);
    void atualizarPlano();
  }, [registrar, avisar, atualizarPlano, anunciar, perfil.vozAuto, plano.voz]);

  const falhou = useCallback((falha: unknown, { entrada, destino, nomeLocal, devolve, imagemEnviada }: FimErro) => {
    if (nomeLocal && (!(falha instanceof ErroApi) || tituloOtimistaCai(falha.codigo, falha.message, falha.nomeGuardado))) {
      setChats((lista) => lista.map((item) => (item.id === destino.id ? { ...item, title: destino.title } : item)));
    }
    const arquivoEnviado = entrada.type === "fala" ? (entrada.arquivo ?? null) : null;
    if (chatAtual.current !== destino.id) {
      const guardado = rascunhos.current.get(destino.id) ?? { texto: lerRascunhoDaAba(userId, destino.id), imagem: null, arquivo: null };
      const texto = guardado.texto.trim() ? guardado.texto : devolve;
      const temAnexo = Boolean(guardado.imagem || guardado.arquivo);
      rascunhos.current.set(destino.id, {
        texto,
        imagem: temAnexo ? guardado.imagem : imagemEnviada,
        arquivo: temAnexo ? guardado.arquivo : arquivoEnviado,
      });
      if (texto !== guardado.texto) gravarRascunhoNaAba(userId, destino.id, texto);
      if (!(falha instanceof ErroApi && (falha.codigo === "CANCELADO" || falha.codigo === "BLOQUEIO"))) {
        avisar(`A resposta em “${destino.title || "Chat novo"}” falhou. A pergunta não contou na cota.`, "erro");
      }
      return;
    }
    anunciar("");
    const anexoNoCampo = Boolean(campo.current.imagem || campo.current.arquivo);
    const voltou = Boolean((devolve && !campo.current.texto.trim()) || ((imagemEnviada || arquivoEnviado) && !anexoNoCampo));
    if (devolve) setRascunho((atual) => (atual.trim() ? atual : devolve));
    if (!anexoNoCampo) {
      if (imagemEnviada) setImagem(imagemEnviada);
      else if (arquivoEnviado) setArquivo(arquivoEnviado);
    }
    if (falha instanceof ErroApi && falha.codigo === "CANCELADO") {
      if (entrada.type !== "voz") setNota(AVISO_PARADA);
      return;
    }
    if (falha instanceof ErroApi && falha.codigo === "BLOQUEIO") return;
    setErro({ mensagem: mensagemDe(falha, "O turno falhou. Tente de novo."), voltou });
  }, [avisar, anunciar, userId]);

  const reconciliar = useCallback(() => {
    setChat((atual) => chatMaisNovo(atual));
    setChats((lista) => resumosMaisNovos(lista, resumoDe));
  }, []);

  useLayoutEffect(() => {
    prepararConta(userId);
    return tornarDono({ userId, concluiu, falhou, reconciliar });
  }, [userId, concluiu, falhou, reconciliar]);

  const executar = useCallback(async (entrada: Entrada, alvo: ChatPublico | null = null, { relancar = false }: { relancar?: boolean } = {}): Promise<ChatPublico | null> => {
    const destino = alvo ?? chat;
    if (!destino || turno.trava) {
      if (relancar) throw new ErroApi("CONFLITO", "Ainda estou terminando a resposta anterior. Fale de novo em instantes.", 409);
      return null;
    }
    turno.trava = true;
    const controle = new AbortController();
    const inicio = Date.now();
    let id = 0;
    let escreveuEm = 0;
    let imagemEnviada: ImagemAnexada | null = null;
    let devolve = "";
    let nomeLocal = "";
    let quadro = 0;
    let parcialPendente: string | null = null;
    const soltarParcial = () => {
      quadro = 0;
      if (parcialPendente === null) return;
      const texto = parcialPendente;
      parcialPendente = null;
      mudarTurno(id, { parcial: texto });
    };
    try {
      setErro(null);
      setNota("");
      imagemEnviada = entrada.type === "fala" && entrada.imagem ? imagemDeBase64(entrada.imagem) : null;
      const arquivoEnviado = entrada.type === "fala" ? entrada.arquivo : undefined;
      const cartao = arquivoEnviado ? { nome: arquivoEnviado.nome, tipo: arquivoEnviado.tipo, paginas: arquivoEnviado.paginas, caracteres: arquivoEnviado.caracteres, cortado: arquivoEnviado.cortado } : undefined;
      id = comecarTurno({ chatId: destino.id, texto: textoNaConversa(entrada), desde: inicio, tipo: entrada.type, ...(imagemEnviada ? { imagem: imagemEnviada.url } : {}), ...(cartao ? { arquivo: cartao } : {}) }, userId, controle);
      if (destino.id === chatAtual.current) anunciar("A Yoka está pensando.");
      devolve = entrada.type === "fala" || entrada.type === "explicar_de_volta" ? entrada.text : "";
      if (devolve) {
        setRascunho("");
        rascunhos.current.delete(destino.id);
        gravarRascunhoNaAba(userId, destino.id, "");
      }
      if (imagemEnviada) setImagem(null);
      if (arquivoEnviado) setArquivo(null);
      nomeLocal = entrada.type === "fala" && destino.title === "Chat novo" ? nomeProvisorio(entrada.text) : "";
      if (nomeLocal) setChats((lista) => lista.map((item) => (item.id === destino.id ? { ...item, title: nomeLocal } : item)));
      const acompanha = entrada.type === "fala" || entrada.type === "escolha" || entrada.type === "voz" || entrada.type === "explicar_de_volta";
      const { chat: novo } = await api.turno(
        destino.id,
        entrada,
        controle.signal,
        acompanha
          ? (bruto) => {
              const texto = bruto ? semAbertura(bruto, true) : "";
              if (texto && !escreveuEm) escreveuEm = Date.now();
              parcialPendente = texto;
              if (!quadro) quadro = window.requestAnimationFrame(soltarParcial);
            }
          : undefined,
        (etapa) => {
          const atuais = lerTurno().etapas;
          const antes = atuais.find((item) => item.id === etapa.id);
          if (antes && (!etapa.detalhe || etapa.detalhe === antes.detalhe)) return;
          mudarTurno(id, { etapas: antes ? atuais.map((item) => (item === antes ? { ...item, detalhe: etapa.detalhe } : item)) : [...atuais, { ...etapa, em: Date.now() }] });
        },
      );
      if (turnoVigente(id)) guardarRecente(novo);
      donoDoTurno(id, userId)?.concluiu(novo, { entrada, destino, inicio, escreveuEm, etapas: lerTurno().etapas });
      return novo;
    } catch (falha) {
      const quem = id ? donoDoTurno(id, userId) : { falhou };
      quem?.falhou(falha, { entrada, destino, nomeLocal, devolve, imagemEnviada });
      if (relancar && !(falha instanceof ErroApi && (falha.codigo === "CANCELADO" || falha.codigo === "BLOQUEIO"))) {
        throw falha instanceof ErroApi ? falha : new ErroApi("INTERNO", "A resposta falhou. Pode falar de novo.", 0);
      }
      return null;
    } finally {
      if (quadro) window.cancelAnimationFrame(quadro);
      parcialPendente = null;
      if (id) encerrarTurno(id);
      else turno.trava = false;
    }
  }, [chat, userId, falhou, anunciar]);

  const parar = useCallback(() => {
    turno.controle?.abort();
  }, []);

  const pararAqui = useCallback(() => {
    if (lerTurno().pendente?.chatId === chatAtual.current) parar();
  }, [parar]);

  useEffect(() => {
    if (!aqui) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key !== "Escape" || evento.defaultPrevented) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      const alvo = evento.target;
      if (alvo instanceof HTMLElement && alvo.id !== "compositor-campo" && (alvo.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName))) return;
      evento.preventDefault();
      parar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aqui, parar]);

  const lida = useRef<string | null>(null);
  useEffect(() => {
    if (!recemId || !perfil.vozAuto || !plano.voz || vozAberta || lida.current === recemId) return;
    const mensagem = chat?.messages.find((item) => item.id === recemId);
    const fala = mensagem?.turn?.speechText;
    lida.current = recemId;
    if (fala) void voz.ouvir(fala);
  }, [recemId, perfil.vozAuto, plano.voz, vozAberta, chat, voz]);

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

  const guardarRascunho = useCallback(() => {
    const id = chatAtual.current;
    if (!id) return;
    rascunhos.current.set(id, campo.current);
    gravarRascunhoNaAba(userId, id, campo.current.texto);
  }, [userId]);

  const restaurarRascunho = useCallback((id: string) => {
    const guardado = rascunhos.current.get(id);
    setRascunho(guardado ? guardado.texto : lerRascunhoDaAba(userId, id));
    setImagem(guardado?.imagem ?? null);
    setArquivo(guardado?.arquivo ?? null);
  }, [userId]);

  const abrirChat = useCallback(async (id: string): Promise<ChatPublico | null> => {
    setPreparo(null);
    lembrarPreparo(null);
    if (id === chatAtual.current && chat) {
      setLateralAberta(false);
      return chat;
    }
    voz.parar();
    setVozAberta(false);
    setRedacaoAberta(false);
    guardarRascunho();
    chatAtual.current = id;
    setNaoLidas((lista) => lista.filter((item) => item !== id));
    setAbrindo(id);
    setErro(null);
    setNota("");
    anunciar("");
    restaurarRascunho(id);
    setLateralAberta(false);
    try {
      const lido = chatMaisNovo((await api.lerChat(id)).chat);
      if (chatAtual.current !== id) return null;
      setChat(lido);
      setRecem(null);
      setAba((atual) => (atual && !sobreposto ? atual : null));
      lembrarChat(id);
      return lido;
    } catch (falha) {
      if (chatAtual.current === id) avisar(mensagemDe(falha, "Não consegui abrir esse chat."), "erro");
      return null;
    } finally {
      setAbrindo((atual) => (atual === id ? null : atual));
    }
  }, [chat, avisar, voz, sobreposto, guardarRascunho, restaurarRascunho, anunciar]);

  const novoChat = useCallback(async () => {
    setPreparo(null);
    lembrarPreparo(null);
    voz.parar();
    guardarRascunho();
    setErro(null);
    setNota("");
    anunciar("");
    setRascunho("");
    setImagem(null);
    setArquivo(null);
    setAba(null);
    setLateralAberta(false);
    const vazio = daArea.find((item) => item.title === "Chat novo" && !item.temMemoria);
    if (vazio && vazio.id !== chat?.id) {
      void abrirChat(vazio.id);
      return;
    }
    if (chat && chat.messages.length === 0 && pendente?.chatId !== chat.id) return;
    campoSemDono.current = true;
    setCriandoChat(true);
    try {
      await criarChat();
    } finally {
      campoSemDono.current = false;
      setCriandoChat(false);
    }
  }, [daArea, chat, criarChat, voz, abrirChat, pendente, guardarRascunho, anunciar]);

  const comecar = useCallback(async (texto: string, anexo: { imagem: ImagemAnexada | null; arquivo: ArquivoLido | null } = { imagem: null, arquivo: null }) => {
    const limpo = texto.trim();
    if ((!limpo && !anexo.imagem && !anexo.arquivo) || turno.trava) return;
    let alvo = chat;
    if (!alvo && vestibular) {
      setPreparo("hoje");
      lembrarPreparo("hoje");
      return;
    }
    if (!alvo) {
      turno.trava = true;
      try {
        alvo = await criarChat();
      } finally {
        turno.trava = false;
      }
    }
    if (!alvo) return;
    const extra = anexo.imagem ? { imagem: anexo.imagem.base64 } : anexo.arquivo ? { arquivo: anexo.arquivo } : {};
    const novo = await executar({ type: "fala", text: limpo.slice(0, 4000), ...extra }, alvo);
    if (novo?.vestibular && PEDE_REDACAO.test(limpo) && chatAtual.current === novo.id) setRedacaoAberta(true);
  }, [chat, criarChat, executar, vestibular]);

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

  const esquecer = useCallback((id: string) => {
    const alvo = chats.find((item) => item.id === id);
    if (alvo) setEsquecendo(alvo);
  }, [chats]);

  const confirmarEsquecer = useCallback(async () => {
    const alvo = esquecendo;
    if (!alvo) return;
    setEsquecendo(null);
    try {
      const { chat: novo } = await api.esquecerMemoria(alvo.id);
      registrar(novo);
      avisar("Memória, cartões e mapa apagados. As mensagens continuam no chat.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui esquecer a memória."), "erro");
    }
  }, [esquecendo, registrar, avisar]);

  const confirmarApagar = useCallback(async () => {
    const alvo = apagando;
    if (!alvo) return;
    setApagando(null);
    try {
      await api.apagarChat(alvo.id);
      esquecerRecente(alvo.id);
      rascunhos.current.delete(alvo.id);
      gravarRascunhoNaAba(userId, alvo.id, "");
      setChats((lista) => lista.filter((item) => item.id !== alvo.id));
      if (chatAtual.current === alvo.id) {
        chatAtual.current = null;
        setChat(null);
        setAba(null);
        setRedacaoAberta(false);
        lembrarChat(null);
        if (vestibular) {
          setPreparo("hoje");
          lembrarPreparo("hoje");
        }
      }
      if (alvo.vestibular) setVersaoPreparo((valor) => valor + 1);
      avisar("Chat apagado.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui apagar."), "erro");
    }
  }, [apagando, avisar, vestibular, userId]);

  const abrirPreparo = useCallback((aba: AbaPreparo = "hoje") => {
    setPreparo(aba);
    setAba(null);
    setLateralAberta(false);
    lembrarPreparo(aba);
  }, []);

  const novaConversa = useCallback(async (categoria: CategoriaVestibular, materia: IdMateria): Promise<ChatPublico | null> => {
    const vazia = chatsDaSubcategoria(daArea, categoria, materia).find((item) => item.title === "Chat novo" && !item.temMemoria);
    if (vazia) return abrirChat(vazia.id);
    if (criandoConversa.current) return null;
    criandoConversa.current = true;
    try {
      const { chat: novo } = await apiPreparo.criarPreparatorio({
        exame: categoria.exame,
        materia,
        ...(categoria.exame === "outro" ? { nomeLivre: categoria.nomeLivre ?? "Concurso", ...(categoria.dataLivre ? { dataLivre: categoria.dataLivre } : {}) } : {}),
      });
      voz.parar();
      setVozAberta(false);
      guardarRascunho();
      chatAtual.current = novo.id;
      setChat(novo);
      setChats((lista) => [resumoDe(novo), ...lista.filter((item) => item.id !== novo.id)]);
      setPreparo(null);
      setAba(null);
      setRedacaoAberta(false);
      setLateralAberta(false);
      setErro(null);
      setNota("");
      anunciar("");
      setRascunho("");
      setImagem(null);
      setArquivo(null);
      lembrarPreparo(null);
      lembrarChat(novo.id);
      setVersaoPreparo((valor) => valor + 1);
      return novo;
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui abrir a conversa."), "erro");
      return null;
    } finally {
      criandoConversa.current = false;
    }
  }, [daArea, abrirChat, avisar, voz, guardarRascunho, anunciar]);

  const abrirMateria = useCallback((categoria: CategoriaVestibular, materia: IdMateria) => {
    const ultima = chatsDaSubcategoria(daArea, categoria, materia)[0];
    if (ultima) void abrirChat(ultima.id);
    else void novaConversa(categoria, materia);
  }, [daArea, abrirChat, novaConversa]);

  const alvoDaMateria = useCallback((materia: string, origem = ""): { categoria: CategoriaVestibular; materia: IdMateria } | null => {
    if (!ehMateria(materia) || materia === "redacao") return null;
    const categoria = categoriaDaMateria(categorias, materia, origem) ?? (exameDe("enem")?.materias.includes(materia) ? { exame: "enem" } : null);
    return categoria ? { categoria, materia } : null;
  }, [categorias]);

  const revisarNoChat = useCallback(async (materia: string, texto: string, origem = "") => {
    const alvo = alvoDaMateria(materia, origem);
    if (!alvo) {
      avisar("Escolha uma prova que cobre essa matéria para revisar com a Yoka.", "erro");
      setEscolhendo(true);
      return;
    }
    const conversa = await novaConversa(alvo.categoria, alvo.materia);
    if (!conversa) return;
    if (turno.trava) {
      setRascunho(texto.slice(0, 4000));
      avisar("A Yoka ainda está respondendo em outra conversa. O pedido ficou no campo.", "ok");
      return;
    }
    await executar({ type: "fala", text: texto.slice(0, 4000) }, conversa);
  }, [alvoDaMateria, novaConversa, executar, avisar]);

  const estudar = useCallback(async (materia: string, texto: string) => {
    const alvo = alvoDaMateria(materia);
    if (!alvo) {
      avisar("Escolha uma prova que cobre essa matéria para estudar com a Yoka.", "erro");
      setEscolhendo(true);
      return;
    }
    const conversa = await novaConversa(alvo.categoria, alvo.materia);
    if (!conversa) return;
    setRascunho(texto);
    window.requestAnimationFrame(() => document.getElementById("compositor-campo")?.focus());
  }, [alvoDaMateria, novaConversa, avisar]);

  const salvarCategorias = useCallback(async (lista: CategoriaVestibular[]) => {
    const { perfil: novo } = await api.salvarPerfil({ vestibulares: lista });
    setPerfil(novo);
    setVersaoPreparo((valor) => valor + 1);
  }, []);

  const adicionarCategoria = useCallback(async (categoria: CategoriaVestibular) => {
    if (categorias.length >= MAX_CATEGORIAS) {
      avisar(`Dá para acompanhar até ${MAX_CATEGORIAS} provas. Tire uma da lista antes.`, "erro");
      throw new Error("limite");
    }
    try {
      await salvarCategorias([...perfil.vestibulares, categoria]);
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui guardar a prova."), "erro");
      throw falha;
    }
    avisar(`${nomeDaCategoria(categoria)} entrou na sua lista. Escolha uma matéria para começar.`, "ok");
    if (estreita) setLateralAberta(true);
  }, [categorias.length, perfil.vestibulares, salvarCategorias, avisar, estreita]);

  const removerCategoria = useCallback(async (categoria: CategoriaVestibular) => {
    const chave = chaveDaCategoria(categoria);
    try {
      await salvarCategorias(perfil.vestibulares.filter((item) => chaveDaCategoria(item) !== chave));
      avisar(`${nomeDaCategoria(categoria)} saiu da sua lista.`, "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui tirar a prova."), "erro");
    }
  }, [perfil.vestibulares, salvarCategorias, avisar]);

  const decidirPesquisa = useCallback(async (aceita: boolean) => {
    try {
      const { perfil: novo } = await api.salvarPerfil({ consenteResumoGeral: aceita, vestibularVisto: true });
      setPerfil(novo);
      setVersaoPreparo((valor) => valor + 1);
      if (aceita) avisar("Obrigado! Seus temas ajudam a montar o simulado de todo mundo.", "ok");
    } catch (falha) {
      setPerfil((atual) => ({ ...atual, vestibularVisto: true }));
      avisar(mensagemDe(falha, "Não consegui guardar sua escolha agora."), "erro");
    }
    if (!categorias.length) setEscolhendo(true);
  }, [categorias.length, avisar]);

  const consentir = useCallback(async (ligado: boolean) => {
    try {
      const { perfil: novo } = await api.salvarPerfil({ consenteResumoGeral: ligado });
      setPerfil(novo);
      avisar(ligado ? "Obrigado! Seus temas ajudam a montar o simulado de todo mundo." : "Pronto, seus temas não entram mais no resumo.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui guardar."), "erro");
    }
  }, [avisar]);

  const perguntar = useCallback((texto: string) => {
    if (sobreposto) setAba(null);
    void comecar(texto);
  }, [comecar, sobreposto]);

  const executarDoPainel = useCallback(async (entrada: Entrada) => Boolean(await executar(entrada)), [executar]);

  const devidos = useMemo(() => (chat ? paraRevisar(chat.cartoes, agora).length : 0), [chat, agora]);
  const temTutor = Boolean(chat?.messages.some((item) => item.role === "tutor" && item.turn?.mode !== "erro"));
  const painelAberto = Boolean(chat && aba);
  const fecharPainel = useCallback(() => setAba(null), []);
  const centro = useRef<HTMLElement>(null);

  const tituloDaAba = preparo ? nomeDaSecao(preparo) : chat?.title || (vestibular ? "Vestibular" : "");
  useEffect(() => {
    document.title = tituloDaAba ? `${tituloDaAba} · Yoka` : "Yoka";
  }, [tituloDaAba]);

  if (pausa) return <TelaBloqueio motivo={pausa.motivo} ate={pausa.ate} />;

  return (
    <div
      className={css.estudio}
      data-lateral={lateralRecolhida ? "recolhida" : "aberta"}
      data-painel={painelAberto ? "aberto" : "fechado"}
      data-movimento={inicio.atividadeVisual.movimento}
    >
      <a
        href="#compositor-campo"
        className="y-pular"
        onClick={(evento) => {
          evento.preventDefault();
          const campoDaPergunta = document.getElementById("compositor-campo");
          if (campoDaPergunta instanceof HTMLTextAreaElement && !campoDaPergunta.disabled) campoDaPergunta.focus();
          else centro.current?.focus();
        }}
      >
        Ir para a pergunta
      </a>
      <p className="sr-only" aria-live={regiaoDoFio(vozAberta)} aria-atomic="true">{anuncio}</p>
      {vestibular ? (
        <LateralVestibular
          chats={daArea}
          categorias={categorias}
          dias={diasPorProva}
          secao={preparo}
          atual={preparo ? null : chat?.id ?? null}
          abrindo={abrindo}
          respondendo={pendente?.chatId ?? null}
          naoLidas={naoLidas}
          pendentesErros={resumo?.erros.pendentes ?? 0}
          ofensiva={ofensivaHoje}
          usuario={inicio.usuario}
          perfil={perfil}
          plano={plano}
          aberta={lateralAberta}
          estreita={estreita}
          recolhida={lateralRecolhida}
          ocupado={ocupado}
          fechar={() => setLateralAberta(false)}
          recolher={() => setLateralRecolhida((valor) => !valor)}
          abrirSecao={abrirPreparo}
          abrirMateria={abrirMateria}
          novaConversa={(categoria, materia) => void novaConversa(categoria, materia)}
          abrir={(id) => void abrirChat(id)}
          renomear={(id, titulo) => void renomear(id, titulo)}
          esquecer={(id) => void esquecer(id)}
          apagar={setApagando}
          adicionarProva={() => setEscolhendo(true)}
          removerProva={(categoria) => void removerCategoria(categoria)}
          abrirConfig={() => setConfigAberta(true)}
        />
      ) : (
        <Lateral
          chats={daArea}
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
          ofensiva={ofensivaHoje}
          fechar={() => setLateralAberta(false)}
          recolher={() => setLateralRecolhida((valor) => !valor)}
          novoChat={() => void novoChat()}
          abrir={(id) => void abrirChat(id)}
          renomear={(id, titulo) => void renomear(id, titulo)}
          esquecer={(id) => void esquecer(id)}
          apagar={setApagando}
          abrirConfig={() => setConfigAberta(true)}
        />
      )}

      <main ref={centro} className={css.centro} aria-busy={ocupado} tabIndex={-1}>
        <header className={css.topo}>
          <button
            type="button"
            className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.soEstreita}`}
            aria-label={vestibular ? "Abrir a lista de provas" : "Abrir a lista de chats"}
            onClick={() => setLateralAberta(true)}
          >
            <PanelLeft size={16} aria-hidden="true" />
          </button>
          {lateralRecolhida ? (
            <button type="button" className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.soLarga}`} aria-label={vestibular ? "Mostrar a lista de provas" : "Mostrar a lista de chats"} onClick={() => setLateralRecolhida(false)}>
              <PanelLeft size={16} aria-hidden="true" />
            </button>
          ) : null}
          <TituloDoChat
            key={preparo ? `preparo-${preparo}` : chat?.id ?? "nenhum"}
            titulo={preparo ? nomeDaSecao(preparo) : chat?.title ?? (vestibular ? "Vestibular" : "Yoka")}
            editavel={Boolean(chat) && !preparo}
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
                disabled={emManutencao || (vestibular && (!chat || preparo !== null))}
                onClick={async () => {
                  voz.parar();
                  if (!chat) {
                    if (vestibular) return;
                    const novo = await criarChat();
                    if (!novo) return;
                  }
                  setVozAberta(true);
                }}
              >
                <Headphones size={16} aria-hidden="true" />
              </button>
            ) : (
              <Link href="/planos" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="A conversa por voz vem no plano Tutor" title="A conversa por voz vem no plano Tutor">
                <Lock size={16} aria-hidden="true" />
              </Link>
            )}
            {chat && !preparo ? (
              <button
                type="button"
                className={`y-btn y-btn--sm ${painelAberto ? "y-btn--suave" : "y-btn--fantasma"} ${css.botaoPainel}`}
                aria-pressed={painelAberto}
                aria-label={devidos > 0 ? `Estudo, ${devidos} ${devidos === 1 ? "cartão" : "cartões"} para revisar` : "Estudo"}
                onClick={() => setAba((atual) => (atual ? null : devidos > 0 ? "cartoes" : "resumo"))}
              >
                <PanelRight size={16} aria-hidden="true" />
                <span className={css.someEstreita}>Estudo</span>
                {devidos > 0 ? <span className={css.pendencia} aria-hidden="true">{devidos}</span> : null}
              </button>
            ) : null}
          </div>
        </header>

        {sessaoTerminou ? (
          <div className="y-alerta" data-nivel="erro" role="alert" style={{ margin: "10px 14px 0", alignItems: "center" }}>
            <CircleAlert size={16} aria-hidden="true" />
            <p style={{ flex: 1 }}>Sua sessão terminou.</p>
            <Link href="/entrar" className="y-btn y-btn--sm y-btn--suave">Entrar de novo</Link>
          </div>
        ) : null}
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

        {vestibular && preparo ? (
          <AreaPreparo
            aba={preparo}
            mudarAba={abrirPreparo}
            nome={perfil.nome || inicio.usuario.nome}
            categorias={categorias}
            abrirMateria={(chave, materia) => {
              const categoria = categorias.find((item) => chaveDaCategoria(item) === chave);
              if (categoria && ehMateria(materia)) abrirMateria(categoria, materia);
            }}
            escolherProva={() => setEscolhendo(true)}
            revisarNoChat={(materia, texto, origem) => void revisarNoChat(materia, texto, origem)}
            estudar={(materia, texto) => void estudar(materia, texto)}
            consentir={consentir}
            avisar={avisar}
            versao={versaoPreparo}
            aoResumo={receberResumo}
          />
        ) : (
        <>
        {chat?.vestibular ? (
          <FaixaVestibular
            key={`faixa-${chat.id}`}
            vestibular={chat.vestibular}
            ocupado={ocupado || emManutencao}
            perguntar={(texto) => void comecar(texto)}
            abrirRedacao={vestibular ? () => setRedacaoAberta(true) : undefined}
          />
        ) : null}
        <Conversa
          chat={chat}
          carregando={abrindo !== null}
          nome={perfil.nome || inicio.usuario.nome}
          pendente={aqui ? pendente : null}
          etapas={etapas}
          pensamentos={pensamentos}
          parcial={aqui ? parcial : ""}
          erro={erro}
          nota={nota}
          recem={recem && !recem.fluxo ? recem.id : null}
          ocupado={ocupado || emManutencao}
          plano={plano}
          mensagensEspera={inicio.mensagensEspera}
          atividade={inicio.atividadeVisual}
          falandoTexto={voz.falando ? voz.textoFalando : ""}
          ouvir={plano.voz ? (texto) => void voz.ouvir(texto) : null}
          escolher={(key, label) => void executar({ type: "escolha", key, label })}
          abrirAba={setAba}
          comecar={(texto) => void comecar(texto)}
          fecharErro={() => setErro(null)}
          perguntarTrecho={(trecho) => {
            setCitacao(trecho);
            window.requestAnimationFrame(() => document.getElementById("compositor-campo")?.focus());
          }}
          simplificarTrecho={(trecho) => void comecar(`Explique de um jeito mais simples, com um exemplo do dia a dia, este trecho da sua explicação: "${trecho}"`)}
        />

        {vestibular && chat?.vestibular && redacaoAberta ? (
          <RedacaoNoChat
            key={`redacao-${chat.id}`}
            chat={chat}
            temaInicial={temaProposto(chat) || resumo?.temaSemana?.titulo || ""}
            ocupado={ocupado || emManutencao}
            restantes={plano.restantes}
            fechar={() => setRedacaoAberta(false)}
            corrigida={(novo) => {
              registrar(novo);
              setVersaoPreparo((valor) => valor + 1);
              void atualizarPlano();
            }}
            avisar={avisar}
          />
        ) : null}

        <Compositor
          chatId={criandoChat ? CAMPO_SEM_DONO : (abrindo ?? chat?.id ?? null)}
          rascunho={rascunho}
          setRascunho={setRascunho}
          imagem={imagem}
          setImagem={setImagem}
          arquivo={arquivo}
          setArquivo={setArquivo}
          ocupado={aqui}
          respondendoEm={ocupado && !aqui ? chats.find((item) => item.id === pendente?.chatId)?.title || "outro chat" : null}
          irParaResposta={() => {
            if (!pendente) return;
            const deVestibular = Boolean(chats.find((item) => item.id === pendente.chatId)?.vestibular);
            if (deVestibular !== vestibular) router.push(`${deVestibular ? "/vestibular" : "/"}?c=${encodeURIComponent(pendente.chatId)}`);
            else void abrirChat(pendente.chatId);
          }}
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
              void comecar(pergunta.slice(0, 4000), { imagem, arquivo });
            }
          }}
          gerar={(tipo) => void executar({ type: tipo })}
          abrirAba={setAba}
          parar={parar}
        />
        </>
        )}
      </main>

      {chat && aba ? (
        <>
          {sobreposto ? <button type="button" className={css.cortina} aria-label="Fechar o painel de estudo" tabIndex={-1} onClick={fecharPainel} /> : null}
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
              fechar={fecharPainel}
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
            const novo = await executar({ type: "voz", text: texto.slice(0, 4000), cortou }, null, { relancar: true });
            const ultima = [...(novo?.messages ?? [])].reverse().find((mensagem) => mensagem.role === "tutor");
            return { fala: ultima?.turn?.speechText ?? "", destaque: ultima?.turn?.destaque ?? "", forma: ultima?.turn?.forma ?? "" };
          }}
          parar={pararAqui}
          fechar={() => {
            pararAqui();
            setVozAberta(false);
          }}
        />
      ) : null}

      {vestibular && !perfil.vestibularVisto ? <BoasVindas decidir={decidirPesquisa} /> : null}

      {escolhendo ? (
        <EscolherProva
          fechar={() => setEscolhendo(false)}
          jaTem={categorias.map(chaveDaCategoria)}
          adicionar={adicionarCategoria}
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

      <Modal
        aberto={esquecendo !== null}
        fechar={() => setEsquecendo(null)}
        titulo="Esquecer a memória deste chat?"
        rodape={
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={() => setEsquecendo(null)}>Cancelar</button>
            <button type="button" className="y-btn y-btn--rosa" onClick={() => void confirmarEsquecer()}>Esquecer</button>
          </>
        }
      >
        <p style={{ color: "var(--t2)" }}>
          A Yoka deixa de lembrar o assunto, o nível e o resumo de <strong style={{ color: "var(--t1)" }}>{esquecendo?.title}</strong>. As mensagens continuam no chat.
          {" "}{avisoDoEsquecer(esquecendo && esquecendo.id === chat?.id ? chat : null)}
        </p>
      </Modal>
    </div>
  );
}

function Cota({ plano }: { plano: PlanoInicio }) {
  const pouco = plano.restantes <= 1;
  const rotulo = `${plano.restantes} ${plano.restantes === 1 ? "pergunta restante" : "perguntas restantes"} hoje. Ver planos`;
  return (
    <Link href="/planos" className={css.cota} data-pouco={pouco} title="Perguntas restantes hoje" aria-label={rotulo}>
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
  const botao = useRef<HTMLButtonElement>(null);
  const saiuPeloTeclado = useRef(false);
  useEffect(() => {
    if (editando || !saiuPeloTeclado.current) return;
    saiuPeloTeclado.current = false;
    botao.current?.focus();
  }, [editando]);
  if (editando && editavel) {
    return (
      <form
        className={css.tituloForm}
        onSubmit={(evento) => {
          evento.preventDefault();
          saiuPeloTeclado.current = true;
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
            if (saiuPeloTeclado.current) return;
            setEditando(false);
            if (valor.trim() && valor.trim() !== titulo) salvar(valor);
          }}
          onKeyDown={(evento) => {
            if (evento.key === "Escape") {
              evento.preventDefault();
              saiuPeloTeclado.current = true;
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
          ref={botao}
          type="button"
          onDoubleClick={() => {
            setValor(titulo);
            setEditando(true);
          }}
          onClick={(evento) => {
            if (evento.detail !== 0 && !window.matchMedia("(hover: none)").matches) return;
            setValor(titulo);
            setEditando(true);
          }}
          title="Renomear conversa"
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
