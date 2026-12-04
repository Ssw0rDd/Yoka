"use client";

import { Activity, ArrowLeft, CreditCard, LayoutDashboard, Megaphone, RotateCw, ScrollText, Search, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { IconeYoka } from "@/app/componentes/marca";
import { AvisosProvider } from "@/app/ui/avisos";
import { Segmento } from "@/app/ui/segmento";
import { useRecurso } from "./api";
import { BuscaGlobal } from "./busca-global";
import { AbaComunicacao } from "./comunicacao";
import { FUSO } from "./formato";
import { AbaPagamentos } from "./pagamentos";
import { ErroCarga, Esqueleto } from "./partes";
import { DetalhePessoa } from "./pessoa-detalhe";
import { AbaPessoas } from "./pessoas";
import { AbaRegistros } from "./registros";
import { AbaSistema } from "./sistema";
import type { EstadoAdmin, PessoaAdmin, PrecoAdmin } from "./tipos";
import { AbaVisao } from "./visao";
import estilo from "./admin.module.css";

type Aba = "visao" | "pessoas" | "pagamentos" | "comunicacao" | "sistema" | "registros";

const ABAS: { valor: Aba; rotulo: string; Icone: typeof Users }[] = [
  { valor: "visao", rotulo: "Visão geral", Icone: LayoutDashboard },
  { valor: "pessoas", rotulo: "Pessoas", Icone: Users },
  { valor: "pagamentos", rotulo: "Pagamentos", Icone: CreditCard },
  { valor: "comunicacao", rotulo: "Comunicação", Icone: Megaphone },
  { valor: "sistema", rotulo: "Sistema", Icone: Activity },
  { valor: "registros", rotulo: "Registros", Icone: ScrollText },
];

const hora = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: FUSO });

// Painel da equipe. O resumo vem de /api/admin; pessoas e registros buscam as próprias páginas.
export function PainelAdmin({ adminId, adminNome }: { adminId: string; adminNome: string }) {
  return (
    <AvisosProvider>
      <Painel adminId={adminId} adminNome={adminNome} />
    </AvisosProvider>
  );
}

function Painel({ adminId, adminNome }: { adminId: string; adminNome: string }) {
  const [aba, setAba] = useState<Aba>("visao");
  const estado = useRecurso<EstadoAdmin>("/api/admin");
  const { recarregar, substituir } = estado;
  const dados = estado.dados;
  // Hora da última leitura: as abas calculam prazos e "há quanto" com o mesmo relógio.
  const agora = estado.em ?? 0;
  // Desconto salvo troca só os preços no estado, sem esperar a releitura.
  const trocarPrecos = useCallback((precos: PrecoAdmin[]) => substituir((atual) => ({ ...atual, precos })), [substituir]);
  const [buscando, setBuscando] = useState(false);
  const [pessoaAberta, setPessoaAberta] = useState<PessoaAdmin | null>(null);

  // Ctrl+K (ou Cmd+K no Mac) abre a busca de pessoas de qualquer aba.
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

  return (
    <div className={estilo.raiz}>
      <header className={estilo.topo}>
        <div className={estilo.topoMiolo}>
          <div className={estilo.topoLinha}>
            <div className={estilo.marcaBloco}>
              <span className={estilo.marcaIcone}><IconeYoka tamanho={34} /></span>
              <div style={{ minWidth: 0 }}>
                <p className="y-kicker" style={{ fontSize: 10.5 }}>YOKA · ADMIN</p>
                <h1>Painel da equipe</h1>
              </div>
            </div>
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
                className={`y-btn y-btn--sm ${estado.carregando ? estilo.girando : ""}`}
                onClick={recarregar}
                disabled={estado.carregando}
                aria-label="Atualizar dados"
                title="Atualizar dados"
              >
                <RotateCw size={15} aria-hidden="true" />
                <span className="sr-only">Atualizar</span>
              </button>
              <Link href="/" className="y-btn y-btn--fantasma y-btn--sm" prefetch={false}>
                <ArrowLeft size={15} aria-hidden="true" /> Estudo
              </Link>
            </div>
          </div>
          <nav className={estilo.abas} aria-label="Seções do painel">
            <Segmento
              rotulo="Seções do painel"
              valor={aba}
              mudar={setAba}
              opcoes={ABAS.map(({ valor, rotulo, Icone }) => ({ valor, rotulo: <><Icone size={15} aria-hidden="true" />{rotulo}</> }))}
            />
          </nav>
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
