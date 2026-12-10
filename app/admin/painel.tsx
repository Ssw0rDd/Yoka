"use client";

import { Activity, ArrowLeft, CreditCard, GraduationCap, LayoutDashboard, Library, Megaphone, RotateCw, ScrollText, Search, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconeYoka } from "@/app/componentes/marca";
import { AvisosProvider } from "@/app/ui/avisos";
import { Segmento } from "@/app/ui/segmento";
import { useRecurso } from "./api";
import { BuscaGlobal } from "./busca-global";
import { AbaComunicacao } from "./comunicacao";
import { AbaLivraria } from "./livraria";
import { FUSO } from "./formato";
import { AbaPagamentos } from "./pagamentos";
import { ErroCarga, Esqueleto } from "./partes";
import { DetalhePessoa } from "./pessoa-detalhe";
import { AbaPessoas } from "./pessoas";
import { AbaRegistros } from "./registros";
import { AbaSistema } from "./sistema";
import { AbaVestibular } from "./vestibular";
import type { EstadoAdmin, PessoaAdmin, PrecoAdmin } from "./tipos";
import { AbaVisao } from "./visao";
import estilo from "./admin.module.css";

type Aba = "visao" | "pessoas" | "pagamentos" | "comunicacao" | "vestibular" | "livraria" | "sistema" | "registros";

const ABAS: { valor: Aba; rotulo: string; Icone: typeof Users }[] = [
  { valor: "visao", rotulo: "Visão geral", Icone: LayoutDashboard },
  { valor: "pessoas", rotulo: "Pessoas", Icone: Users },
  { valor: "pagamentos", rotulo: "Pagamentos", Icone: CreditCard },
  { valor: "comunicacao", rotulo: "Comunicação", Icone: Megaphone },
  { valor: "vestibular", rotulo: "Vestibular", Icone: GraduationCap },
  { valor: "livraria", rotulo: "Livraria", Icone: Library },
  { valor: "sistema", rotulo: "Sistema", Icone: Activity },
  { valor: "registros", rotulo: "Registros", Icone: ScrollText },
];

const hora = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: FUSO });

function abaDaUrl(): Aba {
  const pedida = new URLSearchParams(window.location.search).get("aba");
  return ABAS.find((item) => item.valor === pedida)?.valor ?? "visao";
}
const abaNoServidor = (): Aba => "visao";
const ouvirNada = () => () => {};

function lembrarAba(aba: Aba) {
  const url = new URL(window.location.href);
  if (aba === "visao") url.searchParams.delete("aba");
  else url.searchParams.set("aba", aba);
  window.history.replaceState(null, "", `${url.pathname}${url.search}`);
}

export function PainelAdmin({ adminId, adminNome }: { adminId: string; adminNome: string }) {
  return (
    <AvisosProvider>
      <Painel adminId={adminId} adminNome={adminNome} />
    </AvisosProvider>
  );
}

function Painel({ adminId, adminNome }: { adminId: string; adminNome: string }) {
  const abaInicial = useSyncExternalStore(ouvirNada, abaDaUrl, abaNoServidor);
  const [escolhida, setEscolhida] = useState<Aba | null>(null);
  const aba = escolhida ?? abaInicial;
  const mudarAba = (nova: Aba) => {
    setEscolhida(nova);
    lembrarAba(nova);
  };
  const navAbas = useRef<HTMLElement>(null);
  const estado = useRecurso<EstadoAdmin>("/api/admin");
  const { recarregar, substituir } = estado;
  const dados = estado.dados;
  const agora = estado.em ?? 0;
  const trocarPrecos = useCallback((precos: PrecoAdmin[]) => substituir((atual) => ({ ...atual, precos })), [substituir]);
  const [buscando, setBuscando] = useState(false);
  const [pessoaAberta, setPessoaAberta] = useState<PessoaAdmin | null>(null);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && !evento.altKey && evento.key.toLowerCase() === "k") {
        evento.preventDefault();
        setBuscando(true);
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, []);

  useEffect(() => {
    navAbas.current?.querySelector<HTMLElement>("button[aria-pressed=\"true\"]")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [aba]);

  return (
    <div className={estilo.raiz}>
      <header className={estilo.topo}>
        <div className={estilo.topoMiolo}>
          <div className={estilo.marcaBloco}>
            <IconeYoka tamanho={34} animacao={estado.carregando ? "pensando" : "entrada"} />
            <div className={estilo.marcaTexto}>
              <p className="y-kicker">YOKA · ADMIN</p>
              <h1>Painel da equipe</h1>
            </div>
          </div>
          <nav className={estilo.abas} aria-label="Seções do painel" ref={navAbas}>
            <Segmento
              rotulo="Seções do painel"
              valor={aba}
              mudar={mudarAba}
              className={estilo.segmentoAbas}
              opcoes={ABAS.map(({ valor, rotulo, Icone }) => ({ valor, rotulo: <><Icone size={15} aria-hidden="true" />{rotulo}</> }))}
            />
          </nav>
          <div className={estilo.topoAcoes}>
            <button
              type="button"
              className={`y-btn y-btn--sm ${estilo.botaoBusca}`}
              onClick={() => setBuscando(true)}
              aria-keyshortcuts="Control+K Meta+K"
              title="Buscar pessoa (Ctrl+K)"
            >
              <Search size={15} aria-hidden="true" />
              <span className={estilo.botaoBuscaTexto}>Buscar pessoa</span>
              <kbd className="y-kbd" aria-hidden="true">Ctrl K</kbd>
            </button>
            {estado.em ? <span className={estilo.atualizado} aria-live="polite">Atualizado às {hora.format(estado.em)}</span> : null}
            <button
              type="button"
              className={`y-btn y-btn--sm y-btn--icone ${estado.carregando ? estilo.girando : ""}`}
              onClick={recarregar}
              disabled={estado.carregando}
              aria-label="Atualizar dados"
              title={estado.em ? `Atualizar dados (lidos às ${hora.format(estado.em)})` : "Atualizar dados"}
            >
              <RotateCw size={15} aria-hidden="true" />
            </button>
            <Link href="/" className="y-btn y-btn--fantasma y-btn--sm" prefetch={false}>
              <ArrowLeft size={15} aria-hidden="true" /> <span className={estilo.rotuloEstudo}>Estudo</span>
            </Link>
          </div>
        </div>
      </header>

      <main className={estilo.corpo} aria-busy={estado.carregando}>
        <p className="sr-only">Você está no painel como {adminNome}.</p>
        {!dados && estado.carregando ? <Esqueleto tipo="painel" /> : null}
        {!dados && estado.erro ? <ErroCarga mensagem={estado.erro} tentar={recarregar} /> : null}
        {dados && estado.erro ? <p className="y-alerta y-aparece" data-nivel="erro" role="alert" style={{ marginBottom: 16 }}>Não deu para atualizar: {estado.erro} Os dados abaixo são da última leitura.</p> : null}
        {dados ? (
          <div key={aba}>
            {aba === "visao" ? <AbaVisao estado={dados} agora={agora} /> : null}
            {aba === "pessoas" ? <AbaPessoas adminId={adminId} aoMudar={recarregar} /> : null}
            {aba === "pagamentos" ? <AbaPagamentos estado={dados} agora={agora} aoMudar={recarregar} trocarPrecos={trocarPrecos} /> : null}
            {aba === "comunicacao" ? <AbaComunicacao estado={dados} aoMudar={recarregar} /> : null}
            {aba === "vestibular" ? <AbaVestibular /> : null}
            {aba === "livraria" ? <AbaLivraria /> : null}
            {aba === "sistema" ? <AbaSistema estado={dados} agora={agora} aoMudar={recarregar} /> : null}
            {aba === "registros" ? <AbaRegistros agora={agora} /> : null}
          </div>
        ) : null}
      </main>

      {buscando ? (
        <BuscaGlobal
          fechar={() => setBuscando(false)}
          escolher={(pessoa) => {
            setBuscando(false);
            setPessoaAberta(pessoa);
          }}
        />
      ) : null}
      {pessoaAberta ? (
        <DetalhePessoa key={pessoaAberta.id} pessoa={pessoaAberta} fechar={() => setPessoaAberta(null)} aoMudar={recarregar} />
      ) : null}
    </div>
  );
}
