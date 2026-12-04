"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, Download, Inbox, Info, Siren, RotateCw, type LucideIcon } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useAvisos } from "@/app/ui/avisos";
import { Modal } from "@/app/ui/modal";
import { baixarArquivo, mensagemAdmin } from "./api";
import { NIVEIS, rotuloDoNivel, type Nivel } from "@/lib/admin/nivel";
import { Segmento } from "@/app/ui/segmento";
import estilo from "./admin.module.css";

export const ICONE_NIVEL = { info: Info, aviso: AlertTriangle, urgente: Siren } as const;

export function EscolhaNivel({ valor, mudar }: { valor: Nivel; mudar: (nivel: Nivel) => void }) {
  return (
    <Segmento
      rotulo="Nível"
      valor={valor}
      mudar={mudar}
      opcoes={NIVEIS.map((nivel) => {
        const Icone = ICONE_NIVEL[nivel];
        return { valor: nivel, rotulo: <><Icone size={14} aria-hidden="true" />{rotuloDoNivel(nivel)}</> };
      })}
    />
  );
}

export function Paginacao({ pagina, paginas, total, mudar, rotulo }: {
  pagina: number;
  paginas: number;
  total: number;
  mudar: (pagina: number) => void;
  rotulo: string;
}) {
  if (total === 0) return null;
  return (
    <nav className={estilo.paginacao} aria-label={`Páginas de ${rotulo}`}>
      <span>Página {pagina} de {Math.max(1, paginas)} · {total} {total === 1 ? "item" : "itens"}</span>
      <div>
        <button type="button" className="y-btn y-btn--sm y-btn--icone" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => mudar(pagina - 1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button type="button" className="y-btn y-btn--sm y-btn--icone" aria-label="Próxima página" disabled={pagina >= paginas} onClick={() => mudar(pagina + 1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

export function ErroCarga({ mensagem, tentar }: { mensagem: string; tentar: () => void }) {
  return (
    <div className={`${estilo.erroCaixa} y-aparece`} role="alert">
      <AlertTriangle size={32} aria-hidden="true" />
      <p>{mensagem}</p>
      <button type="button" className="y-btn y-btn--primario" onClick={tentar}>
        <RotateCw size={16} aria-hidden="true" /> Tentar de novo
      </button>
    </div>
  );
}

export function Esqueleto({ linhas = 6, tipo = "linha" }: { linhas?: number; tipo?: "linha" | "painel" }) {
  if (tipo === "painel") {
    return (
      <div className={estilo.aba} aria-busy="true" aria-label="Carregando o painel">
        <div className={estilo.kpisAuto}>
          {Array.from({ length: 7 }, (_, i) => <div key={i} className={`y-esqueleto ${estilo.esqueletoKpi}`} style={{ animationDelay: `${i * 90}ms` } as CSSProperties} />)}
        </div>
        <div className={estilo.grade2}>
          <div className={`y-esqueleto ${estilo.esqueletoGrafico}`} />
          <div className={`y-esqueleto ${estilo.esqueletoGrafico}`} style={{ animationDelay: "150ms" }} />
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "grid", gap: 8, padding: 14 }} aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => <div key={i} className={`y-esqueleto ${estilo.esqueletoLinha}`} style={{ animationDelay: `${i * 70}ms` }} />)}
    </div>
  );
}

export function ContadorCaracteres({ texto, minimo, maximo }: { texto: string; minimo: number; maximo: number }) {
  const n = texto.trim().length;
  const ruim = (n > 0 && n < minimo) || n > maximo;
  return <p className={estilo.contador} data-ruim={ruim} aria-live="polite">{n}/{maximo}</p>;
}

// Estado vazio padrão do painel: ícone, frase curta e, se houver, o que fazer.
export function Vazio({ titulo, texto, Icone = Inbox, children }: { titulo: string; texto?: string; Icone?: LucideIcon; children?: ReactNode }) {
  return (
    <div className="y-vazio y-aparece">
      <span className="y-vazio-icone"><Icone size={24} aria-hidden="true" /></span>
      <h3>{titulo}</h3>
      {texto ? <p style={{ maxWidth: 420, fontSize: 13.5 }}>{texto}</p> : null}
      {children}
    </div>
  );
}

// Baixa o CSV do recurso com o filtro da tela. A exportação fica na auditoria.
export function BotaoExportar({ recurso, termo = "", tipo = "" }: { recurso: "pessoas" | "pagamentos" | "registros"; termo?: string; tipo?: string }) {
  const avisar = useAvisos();
  const [baixando, setBaixando] = useState(false);
  const busca = new URLSearchParams({ recurso });
  if (termo) busca.set("q", termo);
  if (tipo) busca.set("tipo", tipo);
  return (
    <button
      type="button"
      className="y-btn y-btn--sm"
      data-carregando={baixando}
      disabled={baixando}
      title={termo || tipo ? "Exportar o que o filtro mostra" : "Exportar tudo"}
      onClick={async () => {
        setBaixando(true);
        try {
          const nome = await baixarArquivo(`/api/admin/exportar?${busca.toString()}`);
          avisar(`CSV pronto: ${nome}`, "ok");
        } catch (erro) {
          avisar(mensagemAdmin(erro), "erro");
        } finally {
          setBaixando(false);
        }
      }}
    >
      <Download size={14} aria-hidden="true" /> CSV
    </button>
  );
}

// Confirmação simples de uma ação (com botão ocupado enquanto o servidor responde).
export function DialogoConfirmar({ titulo, texto, acao, fechar, confirmar, tom = "perigo" }: {
  titulo: string;
  texto: string;
  acao: string;
  fechar: () => void;
  confirmar: () => Promise<boolean>;
  tom?: "perigo" | "primario";
}) {
  // confirmar() devolve false na falha, e o diálogo continua aberto para tentar de novo.
  const [enviando, setEnviando] = useState(false);
  return (
    <Modal
      aberto
      fechar={fechar}
      titulo={titulo}
      rodape={(
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={fechar}>Cancelar</button>
          <button
            type="button"
            className={tom === "perigo" ? "y-btn y-btn--rosa" : "y-btn y-btn--primario"}
            data-carregando={enviando}
            disabled={enviando}
            onClick={async () => {
              setEnviando(true);
              const ok = await confirmar();
              setEnviando(false);
              if (ok) fechar();
            }}
          >
            {acao}
          </button>
        </>
      )}
    >
      <p className={estilo.modalTexto} style={{ marginBottom: 0 }}>{texto}</p>
    </Modal>
  );
}
