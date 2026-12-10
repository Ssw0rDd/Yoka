"use client";

import { CalendarClock, ClipboardCheck, PenLine, RefreshCw } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { useAvisos } from "@/app/ui/avisos";
import { diaMes, fimDaSemana, rotuloDaTroca } from "@/lib/redacao/semana";
import { mensagemAdmin, pedirAdmin } from "./api";
import { DialogoConfirmar } from "./partes";
import estilo from "./admin.module.css";

type EstadoSimulado = {
  dia: string;
  gerando: boolean;
  geradoEm: string | null;
  provas: { tamanho: number; status: string; questoes: number; entregas: number }[];
  redacao: { semana: string; titulo: string | null; dias: number; proxima: string | null };
  temas: { tema: string; pessoas: number }[];
};

type DataProva = { data: string; situacao: "confirmada" | "prevista"; fase?: string } | null;
type ExameAdmin = { id: string; sigla: string; nome: string; catalogo: DataProva; ajuste: DataProva; vale: DataProva };

const STATUS: Record<string, string> = { pronta: "pronta", gerando: "montando", falhou: "falhou" };

export function SimuladoAdmin() {
  const avisar = useAvisos();
  const [estado, setEstado] = useState<EstadoSimulado | null>(null);
  const [versao, setVersao] = useState(0);
  const [confirmarTema, setConfirmarTema] = useState(false);
  const [trocando, setTrocando] = useState<{ de: string | null; restam: number } | null>(null);
  const esperandoTema = Boolean(estado && trocando && trocando.restam > 0 && estado.redacao.titulo === trocando.de);

  useEffect(() => {
    let vivo = true;
    pedirAdmin<EstadoSimulado>("/api/admin/simulado").then((dados) => vivo && setEstado(dados)).catch(() => {});
    return () => {
      vivo = false;
    };
  }, [versao]);

  useEffect(() => {
    if (!estado?.gerando && !esperandoTema) return;
    const timer = window.setTimeout(() => {
      if (esperandoTema) setTrocando((atual) => atual && { ...atual, restam: atual.restam - 1 });
      setVersao((valor) => valor + 1);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [estado, esperandoTema]);

  const gerar = async (tudo: boolean) => {
    try {
      await pedirAdmin("/api/admin/simulado", { method: "POST", corpo: { tudo } });
      avisar(tudo ? "Refazendo as três provas." : "Refazendo o que faltou.", "ok");
      setVersao((valor) => valor + 1);
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    }
  };

  const trocarTema = async () => {
    try {
      await pedirAdmin("/api/admin/simulado", { method: "POST", corpo: { tema: true } });
      avisar("Trocando o tema da semana. As redações já enviadas ficam com o tema delas.", "ok");
      setTrocando({ de: estado?.redacao.titulo ?? null, restam: 24 });
      setVersao((valor) => valor + 1);
      return true;
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
      return false;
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
          </p>
          {estado ? (
            <p style={{ marginTop: 6 }}>
              <PenLine size={13} aria-hidden="true" style={{ display: "inline-block", verticalAlign: -2, marginRight: 5 }} />
              Redação da semana ({diaMes(estado.redacao.semana)} a {diaMes(fimDaSemana(estado.redacao.semana))}): {estado.redacao.titulo ?? "ainda não saiu"}
              {` · ${rotuloDaTroca(estado.redacao.dias)} · próxima: ${estado.redacao.proxima ?? (estado.redacao.dias === 1 ? "ainda não saiu" : "sai na sexta")}`}
            </p>
          ) : null}
          {estado?.temas.length ? (
            <p style={{ marginTop: 6 }}>Resumo geral: {estado.temas.slice(0, 10).map((tema) => `${tema.tema} (${tema.pessoas})`).join(", ")}</p>
          ) : null}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" className="y-btn y-btn--sm" disabled={!estado || estado.gerando} onClick={() => void gerar(false)}>
            <RefreshCw size={14} aria-hidden="true" /> Completar
          </button>
          <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={!estado || estado.gerando} title="Refaz as três provas de hoje. O tema da semana fica." onClick={() => void gerar(true)}>
            Refazer tudo
          </button>
          <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={!estado || esperandoTema} data-carregando={esperandoTema} onClick={() => setConfirmarTema(true)}>
            <PenLine size={14} aria-hidden="true" /> Trocar tema da semana
          </button>
        </div>
      </div>
      {confirmarTema ? (
        <DialogoConfirmar
          titulo="Trocar o tema da semana"
          texto="A IA escreve outro tema para esta semana, diferente dos anteriores, e ele aparece para todo mundo. Quem já começou continua com o tema do rascunho, e as redações enviadas ficam com o tema delas."
          acao="Trocar tema"
          tom="primario"
          fechar={() => setConfirmarTema(false)}
          confirmar={trocarTema}
        />
      ) : null}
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
          <div className={estilo.listaLinhas} style={{ marginTop: 12 }}>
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
    <div className={estilo.linhaData}>
      <strong title={exame.nome}>{exame.sigla}</strong>
      <span className={`${estilo.cortar} ${estilo.textoFraco}`}>
        {exame.ajuste ? "corrigida no painel" : "do catálogo"}{exame.catalogo?.fase ? ` · ${exame.catalogo.fase}` : ""}
      </span>
      <input className="y-campo" type="date" value={data} aria-label={`Data ${exame.sigla}`} onChange={(evento) => setData(evento.currentTarget.value)} />
      <select className="y-campo" value={situacao} aria-label={`Situação ${exame.sigla}`} onChange={(evento) => setSituacao(evento.currentTarget.value as "confirmada" | "prevista")}>
        <option value="prevista">Prevista</option>
        <option value="confirmada">Confirmada</option>
      </select>
      <span className={estilo.linhaDataAcoes}>
        <button type="button" className="y-btn y-btn--sm" disabled={!mudou || !data} onClick={() => void salvar(exame.id, data, situacao)}>Salvar</button>
        {exame.ajuste ? <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={() => void salvar(exame.id, null, "prevista")}>Catálogo</button> : null}
      </span>
    </div>
  );
}
