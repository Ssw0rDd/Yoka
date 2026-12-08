"use client";

import { ArrowLeft, BookX, CalendarDays, ChevronRight, ClipboardCheck, FileText, FolderOpen, FolderClosed, LayoutDashboard, MessageSquare, PanelLeftClose, PenLine, Plus, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { ResumoChat } from "@/lib/diario/diario";
import type { Perfil } from "@/lib/diario/perfil";
import { MATERIAS, type IdMateria } from "@/lib/vestibular/catalogo";
import { chatsDaSubcategoria, chaveDaCategoria, materiasDaCategoria, nomeDaCategoria, type CategoriaVestibular } from "@/lib/vestibular/categorias";
import { Marca } from "../componentes/marca";
import type { Inicio, PlanoInicio } from "../estudo/contrato";
import { ItemChat, RodapePerfil } from "../estudo/lateral";
import { useMenuContexto } from "../ui/menu-contexto";
import type { AbaPreparo } from "../estudo/preparo/abas";
import css from "../estudo/estudio.module.css";
import v from "./vestibular.module.css";

export const SECOES: { id: AbaPreparo; nome: string; icone: LucideIcon }[] = [
  { id: "hoje", nome: "Painel", icone: LayoutDashboard },
  { id: "simulado", nome: "Simulado do dia", icone: ClipboardCheck },
  { id: "prova", nome: "Minha prova", icone: FileText },
  { id: "calendario", nome: "Calendário", icone: CalendarDays },
  { id: "erros", nome: "Caderno de erros", icone: BookX },
  { id: "redacao", nome: "Redação", icone: PenLine },
];

export function nomeDaSecao(id: AbaPreparo): string {
  return SECOES.find((secao) => secao.id === id)?.nome ?? "Vestibular";
}

function textoDias(dias: number | null | undefined): string {
  if (dias === null || dias === undefined) return "";
  if (dias < 0) return "passou";
  if (dias === 0) return "hoje";
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

type Props = {
  chats: ResumoChat[];
  categorias: CategoriaVestibular[];
  dias: Record<string, number | null>;
  secao: AbaPreparo | null;
  atual: string | null;
  abrindo: string | null;
  respondendo: string | null;
  naoLidas: string[];
  pendentesErros: number;
  usuario: Inicio["usuario"];
  perfil: Perfil;
  plano: PlanoInicio;
  aberta: boolean;
  estreita: boolean;
  recolhida: boolean;
  ocupado: boolean;
  fechar: () => void;
  recolher: () => void;
  abrirSecao: (secao: AbaPreparo) => void;
  abrirMateria: (categoria: CategoriaVestibular, materia: IdMateria) => void;
  novaConversa: (categoria: CategoriaVestibular, materia: IdMateria) => void;
  abrir: (id: string) => void;
  renomear: (id: string, titulo: string) => void;
  esquecer: (id: string) => void;
  apagar: (chat: ResumoChat) => void;
  adicionarProva: () => void;
  removerProva: (categoria: CategoriaVestibular) => void;
  abrirConfig: () => void;
};

export function LateralVestibular(props: Props) {
  const { chats, categorias, dias, secao, atual, abrindo, respondendo, naoLidas, pendentesErros, aberta, estreita, recolhida, ocupado, fechar, recolher } = props;
  const [menu, setMenu] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const raiz = useRef<HTMLElement>(null);
  const abrirMenu = useMenuContexto();

  const chaveDoChat = (id: string | null) => {
    const vestibular = chats.find((chat) => chat.id === id)?.vestibular;
    return vestibular ? [chaveDaCategoria(vestibular), `${chaveDaCategoria(vestibular)}|${vestibular.materia}`] : [];
  };
  const [abertas, setAbertas] = useState<Set<string>>(() => new Set([...(categorias[0] ? [chaveDaCategoria(categorias[0])] : []), ...chaveDoChat(atual)]));
  const [visto, setVisto] = useState({ atual, provas: categorias.length });
  if (visto.atual !== atual || visto.provas !== categorias.length) {
    const novas = [...chaveDoChat(atual)];
    if (categorias.length > visto.provas && categorias.at(-1)) novas.push(chaveDaCategoria(categorias.at(-1)!));
    setVisto({ atual, provas: categorias.length });
    if (novas.some((chave) => !abertas.has(chave))) setAbertas(new Set([...abertas, ...novas]));
  }
  const alternar = (chave: string, abrir?: boolean) =>
    setAbertas((atuais) => {
      const novas = new Set(atuais);
      if (abrir ?? !novas.has(chave)) novas.add(chave);
      else novas.delete(chave);
      return novas;
    });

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
        className={`${css.lateral} ${v.lateral}`}
        data-aberta={!escondida}
        data-estreita={estreita}
        aria-label="Área Vestibular"
        aria-hidden={escondida || undefined}
        inert={escondida || undefined}
      >
        <div className={css.lateralTopo}>
          <Link href="/vestibular" className={`${css.lateralMarca} ${v.marca}`} aria-label="Yoka Vestibular, painel">
            <Marca tamanho={26} />
            <span className={v.marcaSelo}>Vestibular</span>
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

        <Link href="/" className={`y-btn y-btn--fantasma y-btn--bloco y-btn--sm ${v.voltar}`}>
          <ArrowLeft size={16} aria-hidden="true" /> Voltar aos chats
        </Link>

        <ul className={v.secoes} aria-label="Ferramentas">
          {SECOES.map(({ id, nome, icone: Icone }) => (
            <li key={id}>
              <button type="button" className={v.secao} aria-current={secao === id ? "page" : undefined} onClick={() => props.abrirSecao(id)}>
                <Icone size={16} aria-hidden="true" />
                <span>{nome}</span>
                {id === "erros" && pendentesErros ? <span className={v.selo} aria-label={`${pendentesErros} para refazer`}>{pendentesErros > 99 ? "99+" : pendentesErros}</span> : null}
              </button>
            </li>
          ))}
        </ul>

        <div className={`${css.lista} ${v.arvore}`}>
          <div className={v.cabecalho}>
            <h2>Suas provas</h2>
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Adicionar prova" title="Adicionar prova" onClick={props.adicionarProva}>
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
          {!categorias.length ? (
            <div className={css.listaVazia}>
              <p>Escolha a prova que você vai fazer. Cada matéria dela vira uma pasta com as suas conversas.</p>
              <button type="button" className="y-btn y-btn--primario y-btn--sm" onClick={props.adicionarProva}>Escolher prova</button>
            </div>
          ) : null}
          {categorias.map((categoria) => {
            const chave = chaveDaCategoria(categoria);
            const expandida = abertas.has(chave);
            const daProva = chats.filter((chat) => chat.vestibular && chaveDaCategoria(chat.vestibular) === chave);
            const materias = materiasDaCategoria(categoria);
            for (const chat of daProva) if (!materias.includes(chat.vestibular!.materia)) materias.push(chat.vestibular!.materia);
            return (
              <section key={chave} className={v.categoria}>
                <div
                  className={v.categoriaTopo}
                  onContextMenu={
                    abrirMenu
                      ? (evento) =>
                          abrirMenu(evento, nomeDaCategoria(categoria), [
                            [
                              { rotulo: expandida ? "Recolher matérias" : "Mostrar matérias", icone: expandida ? FolderClosed : FolderOpen, acao: () => alternar(chave) },
                              { rotulo: "Montar uma prova", icone: FileText, acao: () => props.abrirSecao("prova") },
                              { rotulo: "Abrir o calendário", icone: CalendarDays, acao: () => props.abrirSecao("calendario") },
                            ],
                            [
                              { rotulo: "Adicionar outra prova", icone: Plus, acao: props.adicionarProva },
                              {
                                rotulo: "Tirar da lista",
                                icone: X,
                                acao: () => props.removerProva(categoria),
                                perigo: true,
                                desligada: daProva.length > 0,
                                dica: daProva.length > 0 ? "Só sai depois de apagar as conversas dela" : undefined,
                              },
                            ],
                          ])
                      : undefined
                  }
                >
                  <button type="button" className={v.categoriaBotao} aria-expanded={expandida} onClick={() => alternar(chave)}>
                    <ChevronRight size={15} aria-hidden="true" className={v.seta} />
                    <strong>{nomeDaCategoria(categoria)}</strong>
                    {textoDias(dias[chave]) ? <span className={v.dias}>{textoDias(dias[chave])}</span> : null}
                  </button>
                  {!daProva.length ? (
                    <button type="button" className={v.remover} aria-label={`Tirar ${nomeDaCategoria(categoria)} da lista`} title="Tirar da lista" onClick={() => props.removerProva(categoria)}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
                {expandida ? (
                  <ul className={v.materias}>
                    {materias.map((materia) => {
                      const chaveMateria = `${chave}|${materia}`;
                      const conversas = chatsDaSubcategoria(daProva, categoria, materia);
                      const aberta = abertas.has(chaveMateria) && conversas.length > 0;
                      const ativa = conversas.some((chat) => chat.id === atual);
                      return (
                        <li key={materia}>
                          <div
                            className={v.materiaLinha}
                            data-ativa={ativa}
                            onContextMenu={
                              abrirMenu
                                ? (evento) =>
                                    abrirMenu(evento, `${nomeDaCategoria(categoria)} · ${MATERIAS[materia].nome}`, [
                                      [
                                        conversas.length > 0 && { rotulo: "Abrir a última conversa", icone: MessageSquare, acao: () => { alternar(chaveMateria, true); props.abrirMateria(categoria, materia); } },
                                        {
                                          rotulo: "Nova conversa",
                                          icone: Plus,
                                          acao: () => { alternar(chaveMateria, true); props.novaConversa(categoria, materia); },
                                          desligada: ocupado,
                                          dica: ocupado ? "Espere a resposta em andamento" : undefined,
                                        },
                                        conversas.length > 0 && { rotulo: aberta ? "Esconder as conversas" : conversas.length === 1 ? "Mostrar a conversa" : `Mostrar as ${conversas.length} conversas`, icone: aberta ? FolderClosed : FolderOpen, acao: () => alternar(chaveMateria) },
                                      ],
                                      [{ rotulo: "Caderno de erros", icone: BookX, acao: () => props.abrirSecao("erros") }],
                                    ])
                                : undefined
                            }
                          >
                            <button
                              type="button"
                              className={v.materiaBotao}
                              aria-expanded={conversas.length ? aberta : undefined}
                              onClick={() => {
                                if (ativa && aberta) {
                                  alternar(chaveMateria, false);
                                  return;
                                }
                                alternar(chaveMateria, true);
                                props.abrirMateria(categoria, materia);
                              }}
                            >
                              <span className={v.ponto} style={{ "--cor": MATERIAS[materia].cor } as CSSProperties} aria-hidden="true" />
                              <span className={v.materiaNome}>{MATERIAS[materia].nome}</span>
                              {conversas.length ? <small className={v.conta}>{conversas.length}</small> : null}
                            </button>
                            <button
                              type="button"
                              className={v.nova}
                              aria-label={`Nova conversa em ${MATERIAS[materia].nome}`}
                              title="Nova conversa nesta matéria"
                              disabled={ocupado}
                              onClick={() => {
                                alternar(chaveMateria, true);
                                props.novaConversa(categoria, materia);
                              }}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>
                          {aberta ? (
                            <ul className={v.conversas}>
                              {conversas.map((chat, indice) => (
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
                                  abrir={() => props.abrir(chat.id)}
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
                                  extras={[
                                    {
                                      rotulo: `Nova conversa em ${MATERIAS[materia].nome}`,
                                      icone: Plus,
                                      acao: () => props.novaConversa(categoria, materia),
                                      desligada: ocupado,
                                    },
                                  ]}
                                />
                              ))}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </section>
            );
          })}
        </div>

        <RodapePerfil usuario={props.usuario} perfil={props.perfil} plano={props.plano} abrirConfig={props.abrirConfig} />
      </nav>
    </>
  );
}
