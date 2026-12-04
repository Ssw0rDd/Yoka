"use client";

import { BarChart3, Table2 } from "lucide-react";
import { useId, useMemo, useState, type CSSProperties } from "react";
import { useNaTela } from "./movimento";
import estilo from "./grafico.module.css";

export type Barra = {
  id: string;
  rotulo: string;
  valor: number;
  // Cor da marca. Texto nunca usa a cor da série.
  cor?: string;
  // Linha extra no balão, como "3 pagamentos".
  detalhe?: string;
};

type Comum = {
  dados: Barra[];
  titulo: string;
  descricao?: string;
  formatar?: (n: number) => string;
  vazio?: string;
};

const inteiro = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const formatoPadrao = (n: number) => inteiro.format(n);

// Teto redondo para o eixo: 1, 2, 2.5 ou 5 vezes uma potência de dez.
export function tetoRedondo(maximo: number): number {
  if (!Number.isFinite(maximo) || maximo <= 0) return 1;
  const base = Math.pow(10, Math.floor(Math.log10(maximo)));
  for (const passo of [1, 2, 2.5, 5, 10]) {
    if (passo * base >= maximo) return passo * base;
  }
  return 10 * base;
}

// A tabela está sempre no DOM: escondida (sr-only), é ela que o leitor de tela lê no lugar das barras.
function Tabela({ dados, titulo, formatar, visivel }: { dados: Barra[]; titulo: string; formatar: (n: number) => string; visivel: boolean }) {
  return (
    <table className={visivel ? estilo.tabela : "sr-only"}>
      <caption className="sr-only">{titulo}</caption>
      <thead>
        <tr><th scope="col">Item</th><th scope="col">Valor</th></tr>
      </thead>
      <tbody>
        {dados.map((barra) => (
          <tr key={barra.id}>
            <th scope="row">{barra.rotulo}</th>
            <td>{formatar(barra.valor)}{barra.detalhe ? ` · ${barra.detalhe}` : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cabecalho({ titulo, descricao, tabela, alternar, idTitulo }: { titulo: string; descricao?: string; tabela: boolean; alternar: () => void; idTitulo: string }) {
  return (
    <header className={estilo.topo}>
      <div>
        <h3 id={idTitulo} className={estilo.titulo}>{titulo}</h3>
        {descricao ? <p className={estilo.descricao}>{descricao}</p> : null}
      </div>
      <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={alternar} aria-pressed={tabela}>
        {tabela ? <BarChart3 size={15} aria-hidden="true" /> : <Table2 size={15} aria-hidden="true" />}
        {tabela ? "Gráfico" : "Tabela"}
      </button>
    </header>
  );
}

// Colunas que sobem do chão quando o gráfico aparece na tela.
export function GraficoBarras({ dados, titulo, descricao, formatar = formatoPadrao, vazio = "Sem dados ainda.", altura = 220 }: Comum & { altura?: number }) {
  const [ref, visto] = useNaTela<HTMLDivElement>();
  const [tabela, setTabela] = useState(false);
  const [foco, setFoco] = useState<string | null>(null);
  const idTitulo = useId();
  const maximo = Math.max(0, ...dados.map((barra) => barra.valor));
  const teto = tetoRedondo(maximo);
  const marcas = useMemo(() => [0, 0.25, 0.5, 0.75, 1].map((fracao) => fracao * teto), [teto]);
  const destaque = dados.reduce<Barra | null>((melhor, barra) => (!melhor || barra.valor > melhor.valor ? barra : melhor), null);
  const total = dados.reduce((soma, barra) => soma + barra.valor, 0);

  return (
    <figure className={estilo.grafico} aria-labelledby={idTitulo}>
      <Cabecalho titulo={titulo} descricao={descricao} tabela={tabela} alternar={() => setTabela((valor) => !valor)} idTitulo={idTitulo} />
      {tabela ? <Tabela dados={dados} titulo={titulo} formatar={formatar} visivel /> : null}
      {!tabela && (dados.length === 0 || total === 0) ? <p className={estilo.vazio}>{vazio}</p> : null}
      {!tabela && dados.length > 0 && total > 0 ? (
        <div
          ref={ref}
          className={estilo.area}
          style={{ "--altura": `${altura}px` } as CSSProperties}
          data-visto={visto}
          role="img"
          aria-label={`${titulo}. Maior valor: ${destaque ? `${destaque.rotulo}, ${formatar(destaque.valor)}` : "nenhum"}.`}
        >
          <div className={estilo.eixo} aria-hidden="true">
            {marcas.slice().reverse().map((marca) => (
              <span key={marca}>{formatar(marca)}</span>
            ))}
          </div>
          <div className={estilo.plano}>
            <div className={estilo.grade} aria-hidden="true">
              {marcas.map((marca) => <span key={marca} style={{ bottom: `${(marca / teto) * 100}%` }} />)}
            </div>
            <div className={estilo.colunas} onMouseLeave={() => setFoco(null)}>
              {dados.map((barra, indice) => {
                const fracao = teto ? barra.valor / teto : 0;
                const ativo = foco === barra.id;
                const mostrarValor = ativo || (foco === null && destaque?.id === barra.id);
                return (
                  <div
                    key={barra.id}
                    className={estilo.coluna}
                    data-ativo={ativo}
                    data-apagado={foco !== null && !ativo}
                    tabIndex={0}
                    aria-label={`${barra.rotulo}: ${formatar(barra.valor)}${barra.detalhe ? `, ${barra.detalhe}` : ""}`}
                    onMouseEnter={() => setFoco(barra.id)}
                    onFocus={() => setFoco(barra.id)}
                    onBlur={() => setFoco(null)}
                    style={{ "--i": indice, "--fracao": fracao, "--cor": barra.cor ?? "var(--roxo)" } as CSSProperties}
                  >
                    <div className={estilo.trilho}>
                      <span className={estilo.barra} />
                      <span className={estilo.valor} data-mostrar={mostrarValor} aria-hidden="true">{formatar(barra.valor)}</span>
                      {ativo ? (
                        <span className={estilo.balao} role="tooltip">
                          <strong>{barra.rotulo}</strong>
                          <span>{formatar(barra.valor)}</span>
                          {barra.detalhe ? <small>{barra.detalhe}</small> : null}
                        </span>
                      ) : null}
                    </div>
                    <span className={estilo.rotulo} aria-hidden="true">{barra.rotulo}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <Tabela dados={dados} titulo={titulo} formatar={formatar} visivel={false} />
        </div>
      ) : null}
    </figure>
  );
}

// Barras deitadas, para rótulos longos. O valor fica na ponta.
export function BarrasDeitadas({ dados, titulo, descricao, formatar = formatoPadrao, vazio = "Sem dados ainda." }: Comum) {
  const [ref, visto] = useNaTela<HTMLDivElement>();
  const [tabela, setTabela] = useState(false);
  const idTitulo = useId();
  const maximo = Math.max(0, ...dados.map((barra) => barra.valor));
  const total = dados.reduce((soma, barra) => soma + barra.valor, 0);

  return (
    <figure className={estilo.grafico} aria-labelledby={idTitulo}>
      <Cabecalho titulo={titulo} descricao={descricao} tabela={tabela} alternar={() => setTabela((valor) => !valor)} idTitulo={idTitulo} />
      {tabela ? <Tabela dados={dados} titulo={titulo} formatar={formatar} visivel /> : null}
      {!tabela && total === 0 ? <p className={estilo.vazio}>{vazio}</p> : null}
      {!tabela && total > 0 ? (
        <div ref={ref} className={estilo.deitadas} data-visto={visto}>
          {dados.map((barra, indice) => (
            <div
              key={barra.id}
              className={estilo.linha}
              style={{ "--i": indice, "--fracao": maximo ? barra.valor / maximo : 0, "--cor": barra.cor ?? "var(--roxo)" } as CSSProperties}
            >
              <span className={estilo.linhaRotulo}>{barra.rotulo}</span>
              <span className={estilo.linhaTrilho} aria-hidden="true">
                <span className={estilo.linhaBarra} />
              </span>
              <span className={estilo.linhaValor}>
                {formatar(barra.valor)}
                {barra.detalhe ? <small> · {barra.detalhe}</small> : null}
              </span>
            </div>
          ))}
        </div>
      ) : null}
    </figure>
  );
}
