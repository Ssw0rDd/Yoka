"use client";

import { BookX, ClipboardCheck, FileText, GraduationCap, PenLine, Square, Users, type LucideIcon } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import type { EstatisticasVestibular } from "@/lib/admin/vestibular";
import { useAvisos } from "@/app/ui/avisos";
import { Contador } from "@/app/ui/contador";
import { BarrasDeitadas } from "@/app/ui/grafico-barras";
import { mensagemAdmin, pedirAdmin, useRecurso } from "./api";
import { quando } from "./formato";
import { ErroCarga, Esqueleto } from "./partes";
import { DatasProvasAdmin, SimuladoAdmin } from "./preparatorio";
import estilo from "./admin.module.css";

type Dados = EstatisticasVestibular & { nomes: Record<string, string> };

const contar = (quantos: number, um: string, varios: string) => `${quantos} ${quantos === 1 ? um : varios}`;

function Numero({ indice, titulo, valor, Icone, nota, sufixo = "" }: { indice: number; titulo: string; valor: number | null; Icone: LucideIcon; nota: ReactNode; sufixo?: string }) {
  return (
    <article className={`${estilo.kpi} y-entra`} style={{ "--i": indice, "--kpi-cor": "var(--roxo)" } as CSSProperties}>
      <div className={estilo.kpiTopo}>
        <span>{titulo}</span>
        <span className={estilo.kpiIcone}><Icone size={16} aria-hidden="true" /></span>
      </div>
      {valor === null ? (
        <span className={estilo.kpiValor} title="Sem base ainda">—</span>
      ) : (
        <Contador valor={valor} formatar={(n) => `${Math.round(n)}${sufixo}`} className={estilo.kpiValor} />
      )}
      <span className={estilo.kpiNota}>{nota}</span>
    </article>
  );
}

export function AbaVestibular() {
  const avisar = useAvisos();
  const { dados, erro, carregando, recarregar } = useRecurso<Dados>("/api/admin/vestibular");
  const [parando, setParando] = useState<string | null>(null);

  const parar = async (id: string) => {
    setParando(id);
    try {
      await pedirAdmin("/api/admin/vestibular", { method: "POST", corpo: { acao: "parar", provaId: id } });
      avisar("Montagem parada. A pessoa pode continuar depois.", "ok");
      recarregar();
    } catch (falha) {
      avisar(mensagemAdmin(falha), "erro");
    } finally {
      setParando(null);
    }
  };

  if (erro) return <ErroCarga mensagem={erro} tentar={recarregar} />;

  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Vestibular</h2>
          <p>A área /vestibular: provas escolhidas, simulados, provas montadas pela IA, redações e erros. Só números e títulos, nunca o texto de ninguém.</p>
        </div>
        <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={carregando} onClick={recarregar}>Atualizar</button>
      </div>

      {!dados ? <Esqueleto linhas={4} /> : (
        <>
          <section className={estilo.kpisAuto} aria-label="Números da área">
            <Numero indice={0} titulo="Pessoas com prova" valor={dados.area.comProva} Icone={Users} nota={`${contar(dados.area.visitaram, "abriu", "abriram")} a área · ${contar(dados.area.consentem, "cede", "cedem")} temas à pesquisa`} />
            <Numero indice={1} titulo="Conversas de vestibular" valor={dados.area.chats} Icone={GraduationCap} nota={dados.porProva.length === 1 ? "1 prova" : `${dados.porProva.length} provas diferentes`} />
            <Numero indice={2} titulo="Simulados entregues (30 dias)" valor={dados.simulado.mes} Icone={ClipboardCheck} nota={`${dados.simulado.hoje} hoje · ${contar(dados.simulado.pessoasMes, "pessoa", "pessoas")} · média ${dados.simulado.mediaMes ?? "—"}${dados.simulado.mediaMes === null ? "" : "%"}`} />
            <Numero indice={3} titulo="Provas pessoais" valor={dados.provasPessoais.total} Icone={FileText} nota={`${contar(dados.provasPessoais.entregues, "entregue", "entregues")} · ${contar(dados.provasPessoais.questoes, "questão gerada", "questões geradas")} · média ${dados.provasPessoais.media ?? "—"}${dados.provasPessoais.media === null ? "" : "%"}`} />
            <Numero indice={4} titulo="Redações (30 dias)" valor={dados.redacoes.mes} Icone={PenLine} nota={`${dados.redacoes.total} no total · média ${dados.redacoes.mediaMes ?? "—"}`} />
            <Numero indice={5} titulo="Erros para refazer" valor={dados.erros.pendentes} Icone={BookX} nota={`${contar(dados.erros.revisadas, "revisado", "revisados")} com a Yoka · ${contar(dados.erros.dominadas, "dominado", "dominados")}`} />
          </section>

          <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 6 } as CSSProperties} aria-label="Provas pessoais em andamento">
            <h3 style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <FileText size={17} aria-hidden="true" /> Provas pessoais em andamento
            </h3>
            <p style={{ color: "var(--t3)", fontSize: 13, marginBottom: 12 }}>
              {dados.provasPessoais.montando} montando agora · {contar(dados.provasPessoais.paradas, "parada", "paradas")} · {contar(dados.provasPessoais.prontas, "pronta", "prontas")} sem entrega · {contar(dados.provasPessoais.falharam, "falhou", "falharam")}
            </p>
            {dados.provasPessoais.emAndamento.length ? (
              <div style={{ display: "grid", gap: 6 }}>
                {dados.provasPessoais.emAndamento.map((prova) => (
                  <div key={prova.id} className={estilo.sistemaLinha} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) 110px 120px auto", gap: 10, alignItems: "center", fontSize: 13 }}>
                    <strong style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={prova.titulo}>{prova.titulo}</strong>
                    <span style={{ color: "var(--t2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{dados.nomes[prova.userId] ?? prova.userId}</span>
                    <span style={{ fontVariantNumeric: "tabular-nums" }}>{prova.prontas} de {prova.tamanho}</span>
                    <span style={{ color: "var(--t3)" }} title={prova.atualizadaEm}>{prova.estado === "montando" ? "montando" : "parada"} · {quando(prova.atualizadaEm)}</span>
                    {prova.estado === "montando" ? (
                      <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={parando === prova.id} data-carregando={parando === prova.id} onClick={() => void parar(prova.id)}>
                        <Square size={13} aria-hidden="true" /> Parar
                      </button>
                    ) : <span />}
                  </div>
                ))}
              </div>
            ) : <p style={{ color: "var(--t3)", fontSize: 13 }}>Nenhuma prova montando ou parada agora.</p>}
          </section>

          <div className={estilo.grade}>
            <div className={`${estilo.painelCartao} y-entra`} style={{ "--i": 7 } as CSSProperties}>
              <BarrasDeitadas
                titulo="Provas escolhidas"
                descricao="Pessoas por prova (cada pessoa conta uma vez por prova). Concursos livres somam juntos, sem o nome."
                dados={dados.porProva.map((prova) => ({ id: prova.chave, rotulo: prova.nome, valor: prova.pessoas, detalhe: `${prova.chats} ${prova.chats === 1 ? "conversa" : "conversas"}` }))}
                vazio="Ninguém escolheu prova ainda."
              />
            </div>
            <div className={`${estilo.painelCartao} y-entra`} style={{ "--i": 8 } as CSSProperties}>
              <BarrasDeitadas
                titulo="Matérias com mais erros"
                descricao="Questões erradas que ainda estão no caderno de erros (pendentes e revisadas)."
                dados={dados.erros.porMateria.map((item) => ({ id: item.materia, rotulo: item.nome, valor: item.quantos }))}
                vazio="Nenhum erro guardado."
              />
            </div>
          </div>
        </>
      )}

      <SimuladoAdmin />
      <DatasProvasAdmin />
    </div>
  );
}
