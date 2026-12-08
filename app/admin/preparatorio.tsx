"use client";

import { CalendarClock, ClipboardCheck, RefreshCw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useAvisos } from "@/app/ui/avisos";
import { mensagemAdmin, pedirAdmin } from "./api";
import estilo from "./admin.module.css";

type EstadoSimulado = {
  dia: string;
  gerando: boolean;
  geradoEm: string | null;
  provas: { tamanho: number; status: string; questoes: number; entregas: number }[];
  redacao: string | null;
  temas: { tema: string; pessoas: number }[];
};

type DataProva = { data: string; situacao: "confirmada" | "prevista"; fase?: string } | null;
type ExameAdmin = { id: string; sigla: string; nome: string; catalogo: DataProva; ajuste: DataProva; vale: DataProva };

const STATUS: Record<string, string> = { pronta: "pronta", gerando: "montando", falhou: "falhou" };

export function SimuladoAdmin() {
  const avisar = useAvisos();
  const [estado, setEstado] = useState<EstadoSimulado | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    let vivo = true;
    pedirAdmin<EstadoSimulado>("/api/admin/simulado").then((dados) => vivo && setEstado(dados)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [versao]);

  useEffect(() => {
    if (!estado?.gerando) return;
    const timer = window.setTimeout(() => setVersao((valor) => valor + 1), 5000);
    return () => window.clearTimeout(timer);
  }, [estado]);

  const gerar = async (tudo: boolean) => {
    try {
      await pedirAdmin("/api/admin/simulado", { method: "POST", corpo: { tudo } });
      avisar(tudo ? "Refazendo as três provas e o tema de redação." : "Refazendo o que faltou.", "ok");
      setVersao((valor) => valor + 1);
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    }
  };

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 1 } as CSSProperties}>
      <div className={estilo.manutencao} data-ligada={false}>
        <span className={estilo.manutencaoIcone}><ClipboardCheck size={22} aria-hidden="true" /></span>
        <div>
          <h3>Simulado do dia {estado ? `(${estado.dia.split("-").reverse().join("/")})` : ""}</h3>
          <p>
            {estado
              ? estado.provas.length
                ? estado.provas.map((prova) => `${prova.tamanho}: ${STATUS[prova.status] ?? prova.status}${prova.status === "pronta" ? `, ${prova.entregas} ${prova.entregas === 1 ? "entrega" : "entregas"}` : ""}`).join(" · ")
                : "Ainda não gerado hoje. Sai no primeiro acesso ou às 04:00 com o agendador."
              : "Carregando…"}
            {estado?.redacao ? ` · Redação: ${estado.redacao}` : ""}
          </p>
          {estado?.temas.length ? (
            <p style={{ marginTop: 6 }}>Resumo geral: {estado.temas.slice(0, 10).map((tema) => `${tema.tema} (${tema.pessoas})`).join(", ")}</p>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="y-btn y-btn--sm" disabled={!estado || estado.gerando} onClick={() => void gerar(false)}>
            <RefreshCw size={14} aria-hidden="true" /> Completar
          </button>
          <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={!estado || estado.gerando} onClick={() => void gerar(true)}>
            Refazer tudo
          </button>
        </div>
      </div>
    </section>
  );
}

export function DatasProvasAdmin() {
  const avisar = useAvisos();
  const [exames, setExames] = useState<ExameAdmin[] | null>(null);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    if (!aberto || exames) return;
    let vivo = true;
    pedirAdmin<{ exames: ExameAdmin[] }>("/api/admin/vestibulares").then((dados) => vivo && setExames(dados.exames)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [aberto, exames]);

  const salvar = async (id: string, data: string | null, situacao: "confirmada" | "prevista") => {
    try {
      const { vale } = await pedirAdmin<{ vale: DataProva }>("/api/admin/vestibulares", { method: "PUT", corpo: { id, data, situacao } });
      setExames((lista) => lista?.map((exame) => (exame.id === id ? { ...exame, vale, ajuste: data ? { data, situacao } : null } : exame)) ?? null);
      avisar("Data guardada.", "ok");
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    }
  };

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 2 } as CSSProperties}>
      <details open={aberto} onToggle={(evento) => setAberto((evento.currentTarget as HTMLDetailsElement).open)}>
        <summary style={{ cursor: "pointer", display: "flex", alignItems: "center", gap: 10, fontWeight: 700 }}>
          <CalendarClock size={18} aria-hidden="true" /> Datas das provas (contagem regressiva)
        </summary>
        {exames ? (
          <div style={{ display: "grid", gap: 8, marginTop: 12 }}>
            {exames.map((exame) => <LinhaData key={exame.id} exame={exame} salvar={salvar} />)}
          </div>
        ) : aberto ? <span className="y-girador" /> : null}
      </details>
    </section>
  );
}

function LinhaData({ exame, salvar }: { exame: ExameAdmin; salvar: (id: string, data: string | null, situacao: "confirmada" | "prevista") => Promise<void> }) {
  const [data, setData] = useState(exame.vale?.data ?? "");
  const [situacao, setSituacao] = useState<"confirmada" | "prevista">(exame.vale?.situacao ?? "prevista");
  const mudou = data !== (exame.vale?.data ?? "") || situacao !== (exame.vale?.situacao ?? "prevista");
  return (
    <div style={{ display: "grid", gridTemplateColumns: "90px minmax(0,1fr) 150px 130px auto", gap: 8, alignItems: "center", fontSize: 13 }}>
      <strong title={exame.nome}>{exame.sigla}</strong>
      <span style={{ color: "var(--t3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {exame.ajuste ? "corrigida no painel" : "do catálogo"}{exame.catalogo?.fase ? ` · ${exame.catalogo.fase}` : ""}
      </span>
      <input className="y-campo" type="date" value={data} aria-label={`Data ${exame.sigla}`} onChange={(evento) => setData(evento.currentTarget.value)} />
      <select className="y-campo" value={situacao} aria-label={`Situação ${exame.sigla}`} onChange={(evento) => setSituacao(evento.currentTarget.value as "confirmada" | "prevista")}>
        <option value="prevista">Prevista</option>
        <option value="confirmada">Confirmada</option>
      </select>
      <span style={{ display: "flex", gap: 4 }}>
        <button type="button" className="y-btn y-btn--sm" disabled={!mudou || !data} onClick={() => void salvar(exame.id, data, situacao)}>Salvar</button>
        {exame.ajuste ? <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={() => void salvar(exame.id, null, "prevista")}>Catálogo</button> : null}
      </span>
    </div>
  );
}
