"use client";

import { ChevronDown, ScrollText, Search, ShieldCheck } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { ROTULO_ACAO, ROTULO_LOG, TIPOS_LOG, type Registro } from "@/lib/admin/log";
import type { Auditoria } from "@/lib/planos/pessoa";
import { useRecurso } from "./api";
import { haQuanto, idCurto, quando } from "./formato";
import { BotaoExportar, Esqueleto, ErroCarga, Paginacao } from "./partes";
import type { PaginaComNomes } from "./tipos";
import estilo from "./admin.module.css";

const TAMANHO = 15;


// Cor do selo por tipo de registro; tipo sem cor fica roxo.
export const COR_LOG: Record<string, string> = {
  gateway: "amarelo",
  "tutor-falha": "vermelho",
  "email-falha": "vermelho",
  login: "verde",
  "login-recusado": "rosa",
  cadastro: "verde",
  reset: "azul",
  turno: "roxo",
  cota: "amarelo",
  voz: "azul",
  checkout: "azul",
  pagamento: "verde",
  "webhook-recusado": "rosa",
  manutencao: "amarelo",
  "link-prova": "roxo",
  modelo: "azul",
  auditoria: "roxo",
};

// Busca com espera de 320 ms; termo novo volta para a página 1.
export function useBusca() {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [pagina, setPagina] = useState(1);
  useEffect(() => {
    const limpo = busca.trim().slice(0, 100);
    if (limpo === termo) return;
    const espera = window.setTimeout(() => {
      setTermo(limpo);
      setPagina(1);
    }, 320);
    return () => window.clearTimeout(espera);
  }, [busca, termo]);
  return { busca, setBusca, termo, pagina, setPagina };
}

export function Quando({ em, agora }: { em: string; agora: number }) {
  return (
    <span className={estilo.registroQuando}>
      <span>{haQuanto(em, agora)}</span>
      <small>{quando(em)}</small>
    </span>
  );
}

export function CampoBusca({ valor, mudar, rotulo }: { valor: string; mudar: (valor: string) => void; rotulo: string }) {
  return (
    <label className={estilo.busca}>
      <span className="sr-only">{rotulo}</span>
      <Search size={16} aria-hidden="true" />
      <input className="y-campo" type="search" placeholder={rotulo} value={valor} maxLength={100} onChange={(evento) => mudar(evento.currentTarget.value)} />
    </label>
  );
}

export function AbaRegistros({ agora }: { agora: number }) {
  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Registros e auditoria</h2>
          <p>Eventos sem conteúdo de conversa e cada ação da equipe. Guardamos até 20 mil registros por 90 dias e as 5 mil ações mais recentes.</p>
        </div>
      </div>
      <div className={estilo.grade2}>
        <ListaRegistros agora={agora} />
        <ListaAuditoria agora={agora} />
      </div>
    </div>
  );
}

function ListaRegistros({ agora }: { agora: number }) {
  const { busca, setBusca, termo, pagina, setPagina } = useBusca();
  const [tipo, setTipo] = useState("");
  const url = `/api/admin/registros?pagina=${pagina}&tamanho=${TAMANHO}${termo ? `&q=${encodeURIComponent(termo)}` : ""}${tipo ? `&tipo=${tipo}` : ""}`;
  const lista = useRecurso<PaginaComNomes<Registro>>(url);
  const dados = lista.dados;

  return (
    <section className={`${estilo.tabelaCaixa} y-entra`} style={{ "--i": 0 } as CSSProperties} aria-labelledby="titulo-registros">
      <div style={{ padding: 14, display: "grid", gap: 10, borderBottom: "1px solid var(--linha)" }}>
        <h3 id="titulo-registros" style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}><ScrollText size={17} aria-hidden="true" /> Registros técnicos</h3>
        <div className={estilo.barraFerramentas}>
          <CampoBusca valor={busca} mudar={setBusca} rotulo="Buscar nos registros" />
          <label className="y-select" style={{ minWidth: 170 }}>
            <span className="sr-only">Tipo</span>
            <select className="y-campo" value={tipo} onChange={(evento) => { setTipo(evento.currentTarget.value); setPagina(1); }}>
              <option value="">Todos os tipos</option>
              {TIPOS_LOG.map((item) => <option key={item} value={item}>{ROTULO_LOG[item]}</option>)}
            </select>
            <ChevronDown size={14} aria-hidden="true" />
          </label>
          <BotaoExportar recurso="registros" termo={termo} tipo={tipo} />
        </div>
      </div>
      {!dados && lista.carregando ? <Esqueleto linhas={5} /> : null}
      {!dados && lista.erro ? <ErroCarga mensagem={lista.erro} tentar={lista.recarregar} /> : null}
      {dados ? (
        <>
          <ol className={estilo.registros} aria-busy={lista.carregando} style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {dados.itens.length === 0 ? <li className={estilo.vazioLinha}>Nada por aqui{tipo || termo ? " com esse filtro" : ""}.</li> : null}
            {dados.itens.map((registro, indice) => (
              <li key={registro.id} className={estilo.registro} style={{ "--i": indice } as CSSProperties}>
                <span className="y-badge" data-cor={COR_LOG[registro.tipo] ?? "roxo"}>{ROTULO_LOG[registro.tipo] ?? registro.tipo}</span>
                <p>
                  <code>{registro.detalhe || "—"}</code>
                  {registro.userId ? <><br /><code title={registro.userId}>{dados.nomes?.[registro.userId] ?? idCurto(registro.userId)}</code></> : null}
                </p>
                <Quando em={registro.em} agora={agora} />
              </li>
            ))}
          </ol>
          <Paginacao pagina={dados.pagina} paginas={dados.paginas} total={dados.total} mudar={setPagina} rotulo="registros" />
        </>
      ) : null}
    </section>
  );
}

function ListaAuditoria({ agora }: { agora: number }) {
  const { busca, setBusca, termo, pagina, setPagina } = useBusca();
  const url = `/api/admin/auditoria?pagina=${pagina}&tamanho=${TAMANHO}${termo ? `&q=${encodeURIComponent(termo)}` : ""}`;
  const lista = useRecurso<PaginaComNomes<Auditoria>>(url);
  const dados = lista.dados;
  const nomes = dados?.nomes ?? {};
  // O alvo pode vir como id:extra; o nome sai do ID antes dos dois-pontos.
  const nomeDe = (id: string) => nomes[id.split(":")[0] ?? id];

  return (
    <section className={`${estilo.tabelaCaixa} y-entra`} style={{ "--i": 1 } as CSSProperties} aria-labelledby="titulo-auditoria">
      <div style={{ padding: 14, display: "grid", gap: 10, borderBottom: "1px solid var(--linha)" }}>
        <h3 id="titulo-auditoria" style={{ fontSize: 15, display: "flex", alignItems: "center", gap: 8 }}><ShieldCheck size={17} aria-hidden="true" /> Auditoria da equipe</h3>
        <CampoBusca valor={busca} mudar={setBusca} rotulo="Buscar por ação, alvo ou ID" />
      </div>
      {!dados && lista.carregando ? <Esqueleto linhas={5} /> : null}
      {!dados && lista.erro ? <ErroCarga mensagem={lista.erro} tentar={lista.recarregar} /> : null}
      {dados ? (
        <>
          <ol className={estilo.registros} aria-busy={lista.carregando} style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {dados.itens.length === 0 ? <li className={estilo.vazioLinha}>Nenhuma ação registrada{termo ? " com essa busca" : ""}.</li> : null}
            {dados.itens.map((item, indice) => (
              <li key={item.id} className={estilo.registro} style={{ "--i": indice } as CSSProperties}>
                <span className="y-badge" data-cor="roxo">{ROTULO_ACAO[item.acao] ?? item.acao}</span>
                <p>
                  {nomeDe(item.alvo) ?? <code title={item.alvo}>{item.alvo.length > 24 ? idCurto(item.alvo) : item.alvo}</code>}
                  <br />
                  <code>por {nomes[item.adminId] ?? idCurto(item.adminId)}</code>
                </p>
                <Quando em={item.em} agora={agora} />
              </li>
            ))}
          </ol>
          <Paginacao pagina={dados.pagina} paginas={dados.paginas} total={dados.total} mudar={setPagina} rotulo="auditoria" />
        </>
      ) : null}
    </section>
  );
}
