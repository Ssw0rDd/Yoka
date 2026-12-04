"use client";

import { BadgePercent, Receipt, Save } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { precoComDesconto } from "@/lib/planos/planos";
import { useAvisos } from "@/app/ui/avisos";
import { Contador } from "@/app/ui/contador";
import { useContagem } from "@/app/ui/movimento";
import { mensagemAdmin, pedirAdmin } from "./api";
import { emReais, idCurto, NOME_PLANO, quando } from "./formato";
import { BotaoExportar } from "./partes";
import type { EstadoAdmin, PrecoAdmin } from "./tipos";
import estilo from "./admin.module.css";

// Piso do servidor, em centavos: nenhum plano sai por menos de R$ 2,00.
const PISO = 200;

// KPIs e lista saem do resumo do painel (os 40 pagamentos mais recentes).
export function AbaPagamentos({ estado, agora, aoMudar, trocarPrecos }: {
  estado: EstadoAdmin;
  agora: number;
  aoMudar: () => void;
  trocarPrecos: (precos: PrecoAdmin[]) => void;
}) {
  const pagamentos = estado.pagamentos.slice().sort((a, b) => Date.parse(b.em) - Date.parse(a.em));
  const total = pagamentos.reduce((soma, pagamento) => soma + pagamento.valorCentavos, 0);
  const medio = pagamentos.length ? Math.round(total / pagamentos.length) : 0;
  // Mês corrente em São Paulo como AAAA-MM, para comparar com a data de cada pagamento.
  const mesAtual = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(agora);
  const doMes = pagamentos
    .filter((pagamento) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(Date.parse(pagamento.em)) === mesAtual)
    .reduce((soma, pagamento) => soma + pagamento.valorCentavos, 0);

  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Pagamentos e descontos</h2>
          <p>Pagamentos confirmados pela ZPay (webhook ou conciliação). Preço e desconto valem só no servidor.</p>
        </div>
      </div>

      <section className={estilo.grade3}>
        {[
          { titulo: "Receita registrada", valor: total, nota: "nos últimos 40 pagamentos" },
          { titulo: "Este mês", valor: doMes, nota: "em São Paulo" },
          { titulo: "Ticket médio", valor: medio, nota: `${pagamentos.length} pagamentos` },
        ].map((kpi, indice) => (
          <article key={kpi.titulo} className={`${estilo.kpi} y-entra`} style={{ "--i": indice, "--kpi-cor": "var(--verde)" } as CSSProperties}>
            <div className={estilo.kpiTopo}><span>{kpi.titulo}</span><span className={estilo.kpiIcone}><Receipt size={16} aria-hidden="true" /></span></div>
            <Contador valor={kpi.valor} formatar={(n) => emReais(Math.round(n))} className={estilo.kpiValor} />
            <span className={estilo.kpiNota}>{kpi.nota}</span>
          </article>
        ))}
      </section>

      <section>
        <div className={estilo.secaoTitulo} style={{ marginBottom: 12 }}>
          <div>
            <h2>Descontos por plano</h2>
            <p>De 0 a 90%. O servidor recusa qualquer valor que deixe o plano abaixo de R$ 2,00.</p>
          </div>
        </div>
        <div className={estilo.grade3}>
          {estado.precos.map((preco, indice) => (
            <Desconto key={`${preco.id}-${preco.percentual}-${preco.ate ?? ""}`} preco={preco} indice={indice} aoSalvar={(precos) => { trocarPrecos(precos); aoMudar(); }} />
          ))}
        </div>
      </section>

      <section>
        <div className={estilo.secaoTitulo} style={{ marginBottom: 12 }}>
          <div>
            <h2>Últimos pagamentos</h2>
            <p>Os 40 mais recentes. O CSV traz o histórico inteiro guardado.</p>
          </div>
          <BotaoExportar recurso="pagamentos" />
        </div>
        <div className={estilo.tabelaCaixa}>
          <table className={estilo.tabela}>
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Pessoa</th>
                <th scope="col">Plano</th>
                <th scope="col">Valor</th>
                <th scope="col">Checkout</th>
              </tr>
            </thead>
            <tbody>
              {pagamentos.length === 0 ? (
                <tr><td colSpan={5} className={estilo.vazioLinha} data-rotulo="">Nenhum pagamento confirmado ainda.</td></tr>
              ) : null}
              {pagamentos.map((pagamento, indice) => {
                const nome = estado.nomes[pagamento.userId];
                return (
                  <tr key={pagamento.id} className={estilo.linha} style={{ "--i": Math.min(indice, 16) } as CSSProperties}>
                    <td data-rotulo="Quando" style={{ fontFamily: "var(--font-meta)", fontSize: 13 }}>{quando(pagamento.em)}</td>
                    <td data-rotulo="Pessoa">
                      <div className={estilo.pessoaTexto}>
                        <strong>{nome || "Conta removida"}</strong>
                        <span title={pagamento.userId}>{idCurto(pagamento.userId)}</span>
                      </div>
                    </td>
                    <td data-rotulo="Plano"><span className="y-badge" data-cor={pagamento.plano}>{NOME_PLANO[pagamento.plano]}</span></td>
                    <td data-rotulo="Valor" style={{ fontFamily: "var(--font-meta)" }}>{emReais(pagamento.valorCentavos)}</td>
                    <td data-rotulo="Checkout"><code style={{ fontFamily: "var(--font-meta)", fontSize: 12, color: "var(--t3)" }} title={pagamento.checkoutId ?? pagamento.id}>{idCurto(pagamento.checkoutId ?? pagamento.id)}</code></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// A key no pai inclui percentual e prazo: quando o servidor muda o desconto, o estado local recomeça.
function Desconto({ preco, indice, aoSalvar }: { preco: PrecoAdmin; indice: number; aoSalvar: (precos: PrecoAdmin[]) => void }) {
  const avisar = useAvisos();
  const [percentual, setPercentual] = useState(preco.percentual);
  const [horas, setHoras] = useState("");
  const [enviando, setEnviando] = useState(false);
  const previa = precoComDesconto(preco.precoCentavos, percentual);
  const animado = useContagem(previa, true, 380);
  const abaixo = percentual > 0 && previa < PISO;
  const horasNumero = horas.trim() ? Number(horas) : null;
  const horasRuins = horasNumero !== null && (!Number.isInteger(horasNumero) || horasNumero < 1 || horasNumero > 8760);
  const mudou = percentual !== preco.percentual || horas.trim() !== "";

  return (
    <article className={`${estilo.painelCartao} ${estilo.preco} y-entra`} style={{ "--i": indice } as CSSProperties}>
      <div className={estilo.precoTopo}>
        <span className="y-badge" data-cor={preco.id}>{preco.nome}</span>
        <h3 className="sr-only">{preco.nome}</h3>
        <span style={{ flex: 1 }} />
        {preco.percentual > 0 ? <span className="y-badge" data-cor="rosa">−{preco.percentual}% ativo{preco.ate ? ` até ${quando(preco.ate)}` : ""}</span> : null}
      </div>
      <div className={estilo.precoValores}>
        <span className={estilo.precoFinal} data-ruim={abaixo} key={abaixo ? "ruim" : "ok"} aria-live="polite">{emReais(Math.round(animado))}</span>
        {percentual > 0 ? <span className={estilo.precoBase}>{emReais(preco.precoCentavos)}</span> : null}
        <span className={estilo.precoPor}>por mês</span>
      </div>
      <div className={estilo.deslize}>
        <div className={estilo.deslizeTopo}>
          <label htmlFor={`desconto-${preco.id}`}>Desconto</label>
          <strong>{percentual}%</strong>
        </div>
        <div className={estilo.deslizeTrilho} style={{ "--pct": `${(percentual / 90) * 100}%` } as CSSProperties}>
          <span className={estilo.deslizeCheio} aria-hidden="true" />
          <input
            id={`desconto-${preco.id}`}
            type="range"
            min={0}
            max={90}
            step={5}
            value={percentual}
            aria-valuetext={`${percentual}%, ${emReais(previa)}`}
            onChange={(evento) => setPercentual(Number(evento.currentTarget.value))}
          />
        </div>
      </div>
      <div>
        <label className="y-rotulo" htmlFor={`desconto-horas-${preco.id}`}>Vale por (horas, opcional)</label>
        <input id={`desconto-horas-${preco.id}`} className="y-campo" type="number" min={1} max={8760} value={horas} aria-invalid={horasRuins}
          placeholder="Em branco: sem prazo" disabled={percentual === 0} onChange={(evento) => setHoras(evento.currentTarget.value)} />
      </div>
      <p className={estilo.precoAviso} role={abaixo ? "alert" : undefined}>
        {abaixo ? "Abaixo do piso de R$ 2,00: o servidor recusa." : horasRuins ? "Prazo entre 1 e 8760 horas." : ""}
      </p>
      <button
        type="button"
        className="y-btn y-btn--primario"
        data-carregando={enviando}
        disabled={!mudou || abaixo || horasRuins || enviando}
        onClick={async () => {
          setEnviando(true);
          try {
            const resposta = await pedirAdmin<{ precos: PrecoAdmin[] }>("/api/admin/descontos", {
              method: "PUT",
              corpo: { plano: preco.id, percentual, horas: percentual === 0 ? null : horasNumero },
            });
            const novo = resposta.precos.find((item) => item.id === preco.id);
            avisar(percentual === 0 ? `Desconto do ${preco.nome} removido.` : `${preco.nome} agora custa ${emReais(novo?.precoFinal ?? previa)}.`, "ok");
            aoSalvar(resposta.precos);
          } catch (erro) {
            avisar(mensagemAdmin(erro), "erro");
          } finally {
            setEnviando(false);
          }
        }}
      >
        {percentual === 0 ? <BadgePercent size={16} aria-hidden="true" /> : <Save size={16} aria-hidden="true" />}
        {percentual === 0 && preco.percentual > 0 ? "Remover desconto" : "Aplicar desconto"}
      </button>
    </article>
  );
}
