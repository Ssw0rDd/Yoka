"use client";

import { ChevronDown, History, LoaderCircle } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { GraficoBarras } from "@/app/ui/grafico-barras";
import { Modal } from "@/app/ui/modal";
import { TIPOS_LOG } from "@/lib/admin/log";
import { rotuloDaEntrada, type EntradaLinha, type TipoLinha } from "@/lib/admin/linha";
import { mensagemAdmin, pedirAdmin, useRecurso } from "./api";
import { idCurto, NOME_PLANO, quando, quandoCompleto } from "./formato";
import { ErroCarga, Esqueleto } from "./partes";
import { GestaoPessoa } from "./pessoa-gestao";
import { CampoBusca, COR_LOG, Quando, useBusca } from "./registros";
import { resumoDaEntrada } from "./resumo";
import { atividadeDaPessoa } from "./series";
import type { LinhaDoTempo, PessoaAdmin } from "./tipos";
import estilo from "./admin.module.css";

const TAMANHO = 25;
const TIPOS: TipoLinha[] = [...TIPOS_LOG, "auditoria"];

type Extras = { chave: string; pagina: number; itens: EntradaLinha[]; nomes: Record<string, string> };

function rotuloDoTipo(tipo: TipoLinha): string {
  return tipo === "auditoria" ? "Ações da equipe" : rotuloDaEntrada({ tipo });
}

// Detalhe de uma pessoa: atividade de 14 dias e a linha do tempo dos registros dela.
export function DetalhePessoa({ pessoa, fechar, aoMudar }: { pessoa: PessoaAdmin; fechar: () => void; aoMudar?: () => void }) {
  const { busca, setBusca, termo } = useBusca();
  const [tipo, setTipo] = useState<TipoLinha | "">("");
  const [extras, setExtras] = useState<Extras | null>(null);
  const [carregandoMais, setCarregandoMais] = useState(false);
  const [erroMais, setErroMais] = useState<string | null>(null);

  const base = `/api/admin/pessoas/${encodeURIComponent(pessoa.id)}/registros?tamanho=${TAMANHO}${termo ? `&q=${encodeURIComponent(termo)}` : ""}${tipo ? `&tipo=${tipo}` : ""}`;
  const linha = useRecurso<LinhaDoTempo>(`${base}&pagina=1`);
  const dados = linha.dados;
  const agora = linha.em ?? 0;
  // Páginas extras só valem para o filtro atual; trocar o filtro volta à primeira página.
  const extrasValidos = extras?.chave === base ? extras : null;
  const nomes = { ...(dados?.nomes ?? {}), ...(extrasValidos?.nomes ?? {}) };
  // Registro novo no meio da paginação empurra itens para a página seguinte; tira os repetidos.
  const vistos = new Set<string>();
  const itens = [...(dados?.itens ?? []), ...(extrasValidos?.itens ?? [])].filter((item) => {
    if (vistos.has(item.id)) return false;
    vistos.add(item.id);
    return true;
  });
  const paginaAtual = extrasValidos?.pagina ?? 1;
  const temMais = Boolean(dados && paginaAtual < dados.paginas);
  const tiposComDados = TIPOS.filter((item) => (dados?.porTipo[item] ?? 0) > 0 || item === tipo);
  const totalGeral = dados ? Object.values(dados.porTipo).reduce((soma, n) => soma + (n ?? 0), 0) : 0;

  async function carregarMais() {
    const proxima = paginaAtual + 1;
    // Guarda o filtro do pedido: se ele mudar antes da resposta, o resultado é descartado.
    const chave = base;
    setCarregandoMais(true);
    setErroMais(null);
    try {
      const resposta = await pedirAdmin<LinhaDoTempo>(`${chave}&pagina=${proxima}`);
      setExtras((atual) => {
        const anteriores = atual?.chave === chave ? atual : null;
        return {
          chave,
          pagina: proxima,
          itens: [...(anteriores?.itens ?? []), ...resposta.itens],
          nomes: { ...(anteriores?.nomes ?? {}), ...resposta.nomes },
        };
      });
    } catch (erro) {
      setErroMais(mensagemAdmin(erro));
    } finally {
      setCarregandoMais(false);
    }
  }

  return (
    <Modal aberto fechar={fechar} tamanho="largo" titulo={pessoa.nome || pessoa.email || "Pessoa"} icone={<History size={20} aria-hidden="true" />}>
      <div className={estilo.detalhe}>
        <div className={estilo.detalheTopo}>
          <span>{pessoa.email || "sem e-mail"}</span>
          <span className="y-badge" data-cor={pessoa.planoAtual}>{NOME_PLANO[pessoa.planoAtual]}</span>
          {pessoa.bloqueada ? <span className="y-badge" data-cor="vermelho">Pausada</span> : <span className="y-badge" data-cor="verde">Ativa</span>}
          <span>Cota hoje {pessoa.usadasHoje}/{pessoa.tetoHoje}</span>
          {pessoa.planoAtual !== "livre" ? <span>Plano até {quando(pessoa.planoAte)}</span> : null}
          <code title={pessoa.id}>{idCurto(pessoa.id)}</code>
        </div>

        <GestaoPessoa pessoa={pessoa} aoMudar={aoMudar} />

        <section className={estilo.painelCartao} aria-label="Atividade dos últimos 14 dias">
          {dados ? (
            <GraficoBarras
              titulo="Atividade nos últimos 14 dias"
              descricao="Eventos por dia em São Paulo · passe o cursor numa barra para ver perguntas e alertas."
              dados={atividadeDaPessoa(dados.atividade)}
              altura={150}
              vazio="Nada registrado nos últimos 14 dias."
            />
          ) : (
            <div className={`y-esqueleto ${estilo.esqueletoGraficoPequeno}`} />
          )}
        </section>

        <section className={estilo.detalheRegistros} aria-labelledby="titulo-registros-pessoa">
          <div className={estilo.detalheCabeca}>
            <h3 id="titulo-registros-pessoa">Registros</h3>
            {dados ? <span className={estilo.contagem}>{dados.total} de {totalGeral} {totalGeral === 1 ? "evento" : "eventos"}</span> : null}
          </div>
          <div className={estilo.barraFerramentas}>
            <CampoBusca valor={busca} mudar={setBusca} rotulo="Buscar nos registros desta pessoa" />
            <label className="y-select" style={{ minWidth: 190 }}>
              <span className="sr-only">Tipo de registro</span>
              <select className="y-campo" value={tipo} onChange={(evento) => setTipo(evento.currentTarget.value as TipoLinha | "")}>
                <option value="">Todos os tipos</option>
                {tiposComDados.map((item) => (
                  <option key={item} value={item}>{rotuloDoTipo(item)} ({dados?.porTipo[item] ?? 0})</option>
                ))}
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
          </div>

          {!dados && linha.carregando ? <Esqueleto linhas={5} /> : null}
          {!dados && linha.erro ? <ErroCarga mensagem={linha.erro} tentar={linha.recarregar} /> : null}
          {dados ? (
            <>
              <ol className={estilo.linhaTempo} aria-busy={linha.carregando}>
                {itens.length === 0 ? <li className={estilo.vazioLinha}>Nada por aqui{tipo || termo ? " com esse filtro" : ""}.</li> : null}
                {itens.map((entrada, indice) => (
                  <li key={entrada.id} className={estilo.linhaItem} style={{ "--i": Math.min(indice % TAMANHO, 12) } as CSSProperties}>
                    <details>
                      <summary>
                        <span className="y-badge" data-cor={COR_LOG[entrada.tipo] ?? "roxo"}>{rotuloDaEntrada(entrada)}</span>
                        <span className={estilo.linhaResumo}>{resumoDaEntrada(entrada, nomes)}</span>
                        <Quando em={entrada.em} agora={agora} />
                        <ChevronDown size={15} className={estilo.linhaSeta} aria-hidden="true" />
                      </summary>
                      <dl className={estilo.linhaDados}>
                        <dt>Quando</dt>
                        <dd>{quandoCompleto(entrada.em)}</dd>
                        <dt>Origem</dt>
                        <dd>{entrada.origem === "auditoria" ? "Ação da equipe (auditoria)" : "Registro do sistema"}</dd>
                        <dt>Código</dt>
                        <dd><code>{entrada.origem === "auditoria" ? entrada.acao : entrada.tipo}</code></dd>
                        <dt>Detalhe</dt>
                        <dd><code>{entrada.detalhe || "—"}</code></dd>
                        {entrada.adminId ? (
                          <>
                            <dt>Feita por</dt>
                            <dd>{nomes[entrada.adminId] ?? "Admin"} <code title={entrada.adminId}>{idCurto(entrada.adminId)}</code></dd>
                          </>
                        ) : null}
                        <dt>ID</dt>
                        <dd><code>{entrada.id}</code></dd>
                      </dl>
                    </details>
                  </li>
                ))}
              </ol>
              {erroMais ? <p className="y-alerta" data-nivel="erro" role="alert">Não deu para carregar mais: {erroMais}</p> : null}
              {temMais ? (
                <div className={estilo.carregarMais}>
                  <button type="button" className="y-btn y-btn--sm" data-carregando={carregandoMais} disabled={carregandoMais} onClick={() => void carregarMais()}>
                    {carregandoMais ? <LoaderCircle size={15} className={estilo.girandoIcone} aria-hidden="true" /> : null}
                    Carregar mais ({itens.length} de {dados.total})
                  </button>
                </div>
              ) : itens.length > 0 ? (
                <p className={estilo.fimLista}>{itens.length === 1 ? "1 evento" : `${itens.length} eventos`} · fim da linha do tempo guardada (90 dias).</p>
              ) : null}
            </>
          ) : null}
        </section>
      </div>
    </Modal>
  );
}
