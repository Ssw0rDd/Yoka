"use client";

import { Cpu } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { Metricas } from "@/lib/admin/metricas";
import { useAvisos } from "@/app/ui/avisos";
import { BarrasDeitadas, GraficoBarras } from "@/app/ui/grafico-barras";
import { Interruptor } from "@/app/ui/interruptor";
import { mensagemAdmin, pedirAdmin, useRecurso } from "./api";
import { NOME_PLANO } from "./formato";
import { DialogoConfirmar, ErroCarga, Vazio } from "./partes";
import { latenciaDoPeriodo, usoPorModeloKafox } from "./series";
import type { ModeloAdmin, RespostaModelos } from "./tipos";
import estilo from "./admin.module.css";

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });

function taxaFalha(uso: ModeloAdmin["uso"]): string {
  if (!uso.chamadas) return "—";
  return `${Math.round((uso.falhas / uso.chamadas) * 1000) / 10}%`.replace(".", ",");
}

function nomePlano(id: string): string {
  return (NOME_PLANO as Record<string, string>)[id] ?? id;
}

// A rota pode responder o modelo direto ou embrulhado; o contrato diz "mesma forma do modelo".
function modeloDaResposta(resposta: unknown, id: string): ModeloAdmin | null {
  if (!resposta || typeof resposta !== "object") return null;
  const bruto = resposta as Partial<ModeloAdmin> & { modelo?: ModeloAdmin; modelos?: ModeloAdmin[] };
  if (bruto.id === id && typeof bruto.ligado === "boolean" && bruto.uso) return bruto as ModeloAdmin;
  if (bruto.modelo?.id === id) return bruto.modelo;
  return bruto.modelos?.find((item) => item.id === id) ?? null;
}

function CartaoModelo({ modelo, indice, mudando, alternar }: {
  modelo: ModeloAdmin;
  indice: number;
  mudando: boolean;
  alternar: (ligado: boolean) => void;
}) {
  const barras = usoPorModeloKafox(modelo.uso.porModelo);
  return (
    <article className={`${estilo.painelCartao} ${estilo.modelo} y-entra`} style={{ "--i": indice } as CSSProperties} data-ligado={modelo.ligado}>
      <div className={estilo.modeloTopo}>
        <span className={estilo.kpiIcone}><Cpu size={16} aria-hidden="true" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3>{modelo.nome}</h3>
          <code>{modelo.id}</code>
        </div>
        <span className="y-badge" data-cor={modelo.planoMinimo}>a partir do {nomePlano(modelo.planoMinimo)}</span>
      </div>
      <Interruptor
        ligado={modelo.ligado}
        mudar={alternar}
        desativado={mudando || (modelo.id === "yoka-leve" && modelo.ligado)}
        descricao={modelo.id === "yoka-leve"
          ? "Base de todos os planos: não desliga."
          : modelo.ligado ? "Disponível para quem tem o plano." : "Desligado: ninguém usa este modelo agora."}
      >
        {modelo.ligado ? "Ligado" : "Desligado"}
      </Interruptor>
      <dl className={estilo.modeloNumeros}>
        <div><dt>Chamadas</dt><dd>{inteiro.format(modelo.uso.chamadas)}</dd></div>
        <div><dt>Falhas</dt><dd data-ruim={modelo.uso.chamadas > 0 && modelo.uso.falhas / modelo.uso.chamadas >= 0.2}>{taxaFalha(modelo.uso)}</dd></div>
        <div><dt>Latência média</dt><dd>{modelo.uso.chamadas ? `${inteiro.format(modelo.uso.msMedio)} ms` : "—"}</dd></div>
      </dl>
      {modelo.cadeia.length ? (
        <p className={estilo.modeloCadeia}>
          <span>Cadeia:</span> {modelo.cadeia.map((item, i) => <span key={`${item}-${i}`}><code>{item}</code>{i < modelo.cadeia.length - 1 ? " → " : ""}</span>)}
        </p>
      ) : null}
      <BarrasDeitadas
        titulo="Por modelo Kafox"
        descricao="Chamadas, taxa de falha e latência de cada modelo da cadeia."
        dados={barras}
        vazio="Sem chamadas registradas."
      />
    </article>
  );
}

// Modelos do tutor: liga/desliga por nível e mostra o uso. Se a rota ainda não existe, fica vazio.
export function SecaoModelos({ metricas }: { metricas: Metricas | null }) {
  const avisar = useAvisos();
  const recurso = useRecurso<RespostaModelos>("/api/admin/modelos");
  const { substituir } = recurso;
  const [mudando, setMudando] = useState<Record<string, boolean>>({});
  const [confirmar, setConfirmar] = useState<ModeloAdmin | null>(null);
  const dados = recurso.dados;
  const latencia = metricas ? latenciaDoPeriodo(metricas.modelos.porDia) : [];

  const trocar = (id: string, atualizar: (modelo: ModeloAdmin) => ModeloAdmin) =>
    substituir((atual) => ({ ...atual, modelos: atual.modelos.map((item) => (item.id === id ? atualizar(item) : item)) }));

  async function alternar(modelo: ModeloAdmin, ligado: boolean): Promise<boolean> {
    setMudando((atual) => ({ ...atual, [modelo.id]: true }));
    // Otimista: a chave muda na hora e volta se o servidor recusar.
    trocar(modelo.id, (item) => ({ ...item, ligado }));
    try {
      const resposta = await pedirAdmin<unknown>("/api/admin/modelos", { method: "PATCH", corpo: { id: modelo.id, ligado } });
      const novo = modeloDaResposta(resposta, modelo.id);
      if (novo) trocar(modelo.id, () => novo);
      avisar(`${modelo.nome} ${ligado ? "ligado" : "desligado"}.`, "ok");
      return true;
    } catch (erro) {
      trocar(modelo.id, (item) => ({ ...item, ligado: !ligado }));
      avisar(mensagemAdmin(erro), "erro");
      return false;
    } finally {
      setMudando((atual) => {
        const proximo = { ...atual };
        delete proximo[modelo.id];
        return proximo;
      });
    }
  }

  return (
    <section className={estilo.secaoModelos} aria-labelledby="titulo-modelos">
      <div className={estilo.secaoTitulo}>
        <div>
          <h2 id="titulo-modelos">Modelos do tutor</h2>
          <p>Ligue ou desligue cada nível. Uso dos últimos 7 dias, registrado pelo servidor; o Yoka Leve é a base e não desliga.</p>
        </div>
      </div>

      {!dados && recurso.carregando ? (
        <div className={estilo.grade2} aria-busy="true" aria-label="Carregando os modelos">
          <div className={`y-esqueleto ${estilo.esqueletoGrafico}`} />
          <div className={`y-esqueleto ${estilo.esqueletoGrafico}`} style={{ animationDelay: "150ms" }} />
        </div>
      ) : null}
      {!dados && recurso.erro && recurso.status === 404 ? (
        <div className={estilo.painelCartao}>
          <Vazio Icone={Cpu} titulo="Painel de modelos ainda não disponível" texto="Quando o servidor publicar a lista de modelos, eles aparecem aqui com o uso e a chave de liga/desliga." />
        </div>
      ) : null}
      {!dados && recurso.erro && recurso.status !== 404 ? <ErroCarga mensagem={recurso.erro} tentar={recurso.recarregar} /> : null}
      {dados && dados.modelos.length === 0 ? (
        <div className={estilo.painelCartao}><Vazio Icone={Cpu} titulo="Nenhum modelo configurado" /></div>
      ) : null}
      {dados && dados.modelos.length > 0 ? (
        <div className={estilo.grade2}>
          {dados.modelos.map((modelo, indice) => (
            <CartaoModelo
              key={modelo.id}
              modelo={modelo}
              indice={indice}
              mudando={Boolean(mudando[modelo.id])}
              alternar={(ligado) => {
                if (ligado) void alternar(modelo, true);
                else setConfirmar(modelo);
              }}
            />
          ))}
        </div>
      ) : null}

      {metricas && metricas.modelos.chamadas > 0 ? (
        <div className={`${estilo.painelCartao} y-entra`}>
          <GraficoBarras
            titulo="Latência média por dia"
            descricao={`${inteiro.format(metricas.modelos.chamadas)} chamadas no período · ${inteiro.format(metricas.modelos.msMedio)} ms em média.`}
            dados={latencia}
            formatar={(n) => `${inteiro.format(n)} ms`}
            altura={180}
            vazio="Sem chamadas de modelo no período."
          />
        </div>
      ) : null}

      {confirmar ? (
        <DialogoConfirmar
          titulo={`Desligar ${confirmar.nome}`}
          texto={`Quem usa o ${confirmar.nome} passa a não ter esse modelo até você ligar de novo. As conversas guardadas continuam.`}
          acao="Desligar"
          fechar={() => setConfirmar(null)}
          confirmar={() => alternar(confirmar, false)}
        />
      ) : null}
    </section>
  );
}