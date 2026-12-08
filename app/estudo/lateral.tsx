"use client";

import { Brain, Crown, ExternalLink, GraduationCap, Link2, MessageSquare, MoreHorizontal, PanelLeftClose, Pencil, Plus, Search, Settings, Shield, Trash2, X } from "lucide-react";
import { LinkCodigoFonte } from "../componentes/codigo-fonte";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ResumoChat } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import { Marca } from "../componentes/marca";
import { useAvisos } from "../ui/avisos";
import { useMenuContexto, type OpcaoMenu } from "../ui/menu-contexto";
import type { Inicio, PlanoInicio } from "./contrato";
import css from "./estudio.module.css";

type Grupo = { nome: string; itens: ResumoChat[] };

const DIA = 86_400_000;
const diaLocal = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

export function agruparChats(chats: ResumoChat[], agora = Date.now()): Grupo[] {
  const hoje = diaLocal.format(new Date(agora));
  const ontem = diaLocal.format(new Date(agora - DIA));
  const grupos: Grupo[] = [
    { nome: "Hoje", itens: [] },
    { nome: "Ontem", itens: [] },
    { nome: "Últimos 7 dias", itens: [] },
    { nome: "Mais antigos", itens: [] },
  ];
  for (const chat of chats) {
    const quando = Date.parse(chat.updatedAt);
    const dia = Number.isFinite(quando) ? diaLocal.format(new Date(quando)) : "";
    if (dia === hoje) grupos[0]!.itens.push(chat);
    else if (dia === ontem) grupos[1]!.itens.push(chat);
    else if (Number.isFinite(quando) && agora - quando < 7 * DIA) grupos[2]!.itens.push(chat);
    else grupos[3]!.itens.push(chat);
  }
  return grupos.filter((grupo) => grupo.itens.length > 0);
}

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

type Props = {
  chats: ResumoChat[];
  atual: string | null;
  abrindo: string | null;
  usuario: Inicio["usuario"];
  perfil: Perfil;
  plano: PlanoInicio;
  aberta: boolean;
  estreita: boolean;
  recolhida: boolean;
  ocupado: boolean;
  respondendo: string | null;
  naoLidas: string[];
  fechar: () => void;
  recolher: () => void;
  novoChat: () => void;
  abrir: (id: string) => void;
  renomear: (id: string, titulo: string) => void;
  esquecer: (id: string) => void;
  apagar: (chat: ResumoChat) => void;
  abrirConfig: () => void;
};

export function Lateral(props: Props) {
  const { chats, atual, abrindo, respondendo, naoLidas, usuario, perfil, plano, aberta, estreita, recolhida, ocupado, fechar, recolher, novoChat, abrir, abrirConfig } = props;
  const [busca, setBusca] = useState("");
  const [menu, setMenu] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const raiz = useRef<HTMLElement>(null);
  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    if (!termo) return chats;
    return chats.filter((chat) => semAcento(`${chat.title} ${chat.lembrete}`).includes(termo));
  }, [chats, busca]);
  const grupos = useMemo(() => agruparChats(filtrados), [filtrados]);

  useEffect(() => {
    if (!menu) return;
    const fora = (evento: PointerEvent) => {
      if (!(evento.target as HTMLElement).closest?.("[data-menu-chat]")) setMenu(null);
    };
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [menu]);

  useEffect(() => {
    if (!estreita || !aberta) return;
    const tecla = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") fechar();
    };
    document.addEventListener("keydown", tecla);
    raiz.current?.querySelector<HTMLElement>("button")?.focus();
    return () => document.removeEventListener("keydown", tecla);
  }, [estreita, aberta, fechar]);

  const escondida = estreita ? !aberta : recolhida;

  return (
    <>
      {estreita && aberta ? <button type="button" className={css.cortina} aria-label="Fechar a lista" tabIndex={-1} onClick={fechar} /> : null}
      <nav
        ref={raiz}
        className={css.lateral}
        data-aberta={!escondida}
        data-estreita={estreita}
        aria-label="Seus chats"
        aria-hidden={escondida || undefined}
        inert={escondida || undefined}
      >
        <div className={css.lateralTopo}>
          <Link href="/" className={css.lateralMarca} aria-label="Yoka, início">
            <Marca tamanho={26} />
          </Link>
          {estreita ? (
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar a lista" onClick={fechar}>
              <X size={18} aria-hidden="true" />
            </button>
          ) : (
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Recolher a lista" title="Recolher" onClick={recolher}>
              <PanelLeftClose size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        <button type="button" className={`y-btn y-btn--suave y-btn--bloco ${css.novoChat}`} onClick={novoChat} disabled={ocupado}>
          <Plus size={17} aria-hidden="true" />
          Novo chat
        </button>

        <Link href="/vestibular" className={`y-btn y-btn--fantasma y-btn--bloco ${css.atalhoPreparo}`}>
          <GraduationCap size={17} aria-hidden="true" />
          <span>Vestibular</span>
        </Link>

        {filtrados.length > 5 || busca ? (
          <label className={css.busca}>
            <Search size={15} aria-hidden="true" />
            <span className="sr-only">Buscar nos chats</span>
            <input type="search" placeholder="Buscar nos chats" value={busca} onChange={(evento) => setBusca(evento.currentTarget.value)} />
          </label>
        ) : null}

        <div className={css.lista}>
          {chats.length === 0 ? (
            <div className={css.listaVazia}>
              <MessageSquare size={20} aria-hidden="true" />
              <p>Seus chats aparecem aqui. Cada assunto ganha o próprio caderno.</p>
            </div>
          ) : null}
          {busca && grupos.length === 0 ? <p className={css.listaVazia}>Nada com “{busca}”.</p> : null}
          {grupos.map((grupo) => (
            <section key={grupo.nome} className={css.grupo}>
              <h2>{grupo.nome}</h2>
              <ul>
                {grupo.itens.map((chat, indice) => (
                  <ItemChat
                    key={chat.id}
                    chat={chat}
                    indice={indice}
                    ativo={chat.id === atual}
                    abrindo={chat.id === abrindo}
                    respondendo={chat.id === respondendo}
                    novo={naoLidas.includes(chat.id)}
                    menuAberto={menu === chat.id}
                    editando={editando === chat.id}
                    alternarMenu={() => setMenu((valor) => (valor === chat.id ? null : chat.id))}
                    abrir={() => abrir(chat.id)}
                    comecarEdicao={() => {
                      setMenu(null);
                      setEditando(chat.id);
                    }}
                    terminarEdicao={(titulo) => {
                      setEditando(null);
                      if (titulo && titulo !== chat.title) props.renomear(chat.id, titulo);
                    }}
                    esquecer={() => {
                      setMenu(null);
                      props.esquecer(chat.id);
                    }}
                    apagar={() => {
                      setMenu(null);
                      props.apagar(chat);
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
        </div>

        <RodapePerfil usuario={usuario} perfil={perfil} plano={plano} abrirConfig={abrirConfig} />
      </nav>
    </>
  );
}

export function RodapePerfil({ usuario, perfil, plano, abrirConfig }: { usuario: Inicio["usuario"]; perfil: Perfil; plano: PlanoInicio; abrirConfig: () => void }) {
  const teto = plano.teto;
  const usadas = Math.max(0, teto - plano.restantes);
  const nome = perfil.nome || usuario.nome;
  return (
    <div className={css.perfil}>
      <div className={css.perfilLinha}>
        <span className="y-avatar">
          {perfil.temFoto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/api/perfil/foto" alt="" />
          ) : (
            (nome.trim()[0] ?? "Y").toUpperCase()
          )}
        </span>
        <div className={css.perfilNome}>
          <strong>{nome}</strong>
          <span className="y-badge" data-cor={plano.id} title={plano.liberado ? "Liberado para todos por enquanto" : undefined}>{plano.nome}{plano.liberado ? " · liberado" : ""}</span>
        </div>
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Preferências" title="Preferências" onClick={abrirConfig}>
          <Settings size={17} aria-hidden="true" />
        </button>
      </div>
      <div className={css.perfilCota}>
        <div className="y-medidor" aria-hidden="true">
          <span style={{ "--valor": teto ? Math.min(1, usadas / teto) : 0, "--medidor-cor": plano.restantes <= 1 ? "var(--rosa)" : "var(--roxo)" } as CSSProperties} />
        </div>
        <span>{usadas} de {teto} perguntas hoje</span>
      </div>
      <div className={css.perfilLinks}>
        <Link href="/planos" className="y-btn y-btn--fantasma y-btn--sm">
          <Crown size={15} aria-hidden="true" />
          {plano.id === "tutor" && !plano.liberado ? "Seu plano" : "Planos"}
        </Link>
        {usuario.admin ? (
          <Link href="/admin" className="y-btn y-btn--fantasma y-btn--sm">
            <Shield size={15} aria-hidden="true" />
            Admin
          </Link>
        ) : null}
        <LinkCodigoFonte className="y-btn y-btn--fantasma y-btn--sm" />
      </div>
    </div>
  );
}

export function ItemChat({
  chat,
  indice,
  ativo,
  abrindo,
  respondendo,
  novo,
  menuAberto,
  editando,
  alternarMenu,
  abrir,
  comecarEdicao,
  terminarEdicao,
  esquecer,
  apagar,
  extras = [],
}: {
  chat: ResumoChat;
  indice: number;
  ativo: boolean;
  abrindo: boolean;
  respondendo: boolean;
  novo: boolean;
  menuAberto: boolean;
  editando: boolean;
  alternarMenu: () => void;
  abrir: () => void;
  comecarEdicao: () => void;
  terminarEdicao: (titulo: string) => void;
  esquecer: () => void;
  apagar: () => void;
  extras?: OpcaoMenu[];
}) {
  const [valor, setValor] = useState(chat.title);
  const abrirMenu = useMenuContexto();
  const avisar = useAvisos();
  const endereco = `${chat.vestibular ? "/vestibular" : "/"}?c=${encodeURIComponent(chat.id)}`;
  const copiarLink = () => {
    const link = new URL(endereco, window.location.origin).href;
    const falhou = () => avisar("Não consegui copiar o link.", "erro");
    if (!navigator.clipboard) return falhou();
    navigator.clipboard.writeText(link).then(() => avisar("Link do chat copiado. Ele só abre na sua conta.", "ok"), falhou);
  };
  return (
    <li
      className={css.item}
      data-ativo={ativo}
      data-abrindo={abrindo}
      data-respondendo={respondendo}
      data-novo={novo}
      style={{ "--i": Math.min(indice, 12) } as CSSProperties}
      data-menu-chat
      onContextMenu={
        abrirMenu && !editando
          ? (evento) => {
              if (menuAberto) alternarMenu();
              abrirMenu(evento, chat.title, [
                [
                  { rotulo: ativo ? "Aberto agora" : "Abrir", icone: MessageSquare, acao: abrir, desligada: ativo },
                  { rotulo: "Abrir em nova aba", icone: ExternalLink, acao: () => window.open(endereco, "_blank", "noopener") },
                ],
                [
                  { rotulo: "Renomear", icone: Pencil, acao: comecarEdicao },
                  ...extras,
                  { rotulo: "Copiar link", icone: Link2, acao: copiarLink },
                ],
                [
                  chat.temMemoria && { rotulo: "Esquecer memória", icone: Brain, acao: esquecer, dica: "As mensagens ficam; a Yoka deixa de usá-las" },
                  { rotulo: "Apagar chat", icone: Trash2, acao: apagar, perigo: true },
                ],
              ]);
            }
          : undefined
      }
    >
      {editando ? (
        <input
          className={`y-campo ${css.itemCampo}`}
          defaultValue={chat.title}
          maxLength={80}
          autoFocus
          aria-label="Novo nome do chat"
          onChange={(evento) => setValor(evento.currentTarget.value)}
          onBlur={() => terminarEdicao(valor.replace(/\s+/g, " ").trim())}
          onKeyDown={(evento) => {
            if (evento.key === "Enter") terminarEdicao(valor.replace(/\s+/g, " ").trim());
            if (evento.key === "Escape") terminarEdicao("");
          }}
        />
      ) : (
        <button type="button" className={css.itemAbrir} onClick={abrir} aria-current={ativo ? "page" : undefined} title={chat.lembrete || chat.title}>
          <span className={css.itemTitulo}>
            {respondendo ? (
              <span className={css.itemSinal} data-tipo="respondendo" role="status" aria-label="A Yoka está respondendo neste chat">
                <i /><i /><i />
              </span>
            ) : novo ? (
              <span className={css.itemSinal} data-tipo="novo" role="status" aria-label="Resposta nova" />
            ) : null}
            {chat.title}
          </span>
          {chat.lembrete ? <span className={css.itemLembrete}>{chat.lembrete}</span> : null}
        </button>
      )}
      {!editando ? (
        <button type="button" className={css.itemMais} aria-label={`Opções de ${chat.title}`} aria-expanded={menuAberto} onClick={alternarMenu}>
          <MoreHorizontal size={16} aria-hidden="true" />
        </button>
      ) : null}
      {menuAberto ? (
        <div className={css.menu} role="menu">
          <button type="button" role="menuitem" onClick={comecarEdicao}>
            <Pencil size={15} aria-hidden="true" /> Renomear
          </button>
          {chat.temMemoria ? (
            <button type="button" role="menuitem" onClick={esquecer}>
              <Brain size={15} aria-hidden="true" /> Esquecer memória
            </button>
          ) : null}
          <button type="button" role="menuitem" className={css.menuPerigo} onClick={apagar}>
            <Trash2 size={15} aria-hidden="true" /> Apagar chat
          </button>
        </div>
      ) : null}
    </li>
  );
}
