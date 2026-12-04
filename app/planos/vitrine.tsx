"use client";

import { ArrowLeft, Check, CircleAlert, Crown, Gauge, Mic, Image as ImagemIcone, Play, RefreshCw, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { diaEmSaoPauloTexto, publicarPausa } from "@/lib/identidade/pausa";
import { avisoDaConciliacao, rotuloAssinar } from "@/lib/planos/vitrine-texto";
import { Contador } from "../ui/contador";
import { useAvisos } from "../ui/avisos";
import { TelaBloqueio } from "../tela-bloqueio";
import { usePausa } from "../usar-pausa";
import estilo from "./planos.module.css";

export type OpcaoPlano = {
  id: "livre" | "estudo" | "foco" | "tutor";
  nome: string;
  precoCentavos: number;
  perguntasDia: number;
  resumo: string;
  precoFinal: number;
  desconto: number;
  playground: boolean;
  figuras: boolean;
  voz: boolean;
  prioridade: number;
  inclui: string[];
};

export type Pendente = { id: string; plano: string; criadoEm: string; situacao?: "expired" | "failed" };

export type DadosPlanos = {
  atual: string;
  restantes: number;
  ate: string | null;
  teto: number;
  pendentes: Pendente[];
  opcoes: OpcaoPlano[];
};

type Resultado = NonNullable<ReturnType<typeof avisoDaConciliacao>>;

const RECOMENDADO = "foco";
// Só redireciona para o checkout se a URL devolvida for do provedor; qualquer outra coisa vira erro.
const URL_PAGAMENTO = "https://zpaysolution.com/";

const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Os itens do plano vêm como texto do servidor; o ícone sai de palavras-chave nele.
function iconeDo(item: string) {
  if (/playground/i.test(item)) return Play;
  if (/figura/i.test(item)) return ImagemIcone;
  if (/voz/i.test(item)) return Mic;
  if (/fila|prioridade/i.test(item)) return Zap;
  if (/pergunta/i.test(item)) return Gauge;
  return Check;
}

async function lerJson<T>(resposta: Response): Promise<T & { error?: { message?: string; code?: string } } | null> {
  return (await resposta.json().catch(() => null)) as (T & { error?: { message?: string; code?: string } }) | null;
}

export function CartaoPlano({
  plano,
  indice,
  atual,
  precoAtual,
  ocupado,
  travado,
  assinar,
}: {
  plano: OpcaoPlano;
  indice: number;
  atual: boolean;
  precoAtual: number;
  ocupado: boolean;
  travado: boolean;
  assinar: (id: string) => void;
}) {
  const rotulo = rotuloAssinar(ocupado, atual, plano.precoFinal === 0);
  const recomendado = plano.id === RECOMENDADO && !atual;
  const sobe = plano.precoFinal > precoAtual;
  return (
    <li
      className={`${estilo.plano} y-entra`}
      data-plano={plano.id}
      data-atual={atual}
      data-recomendado={recomendado}
      aria-current={atual ? "true" : undefined}
      style={{ "--i": indice + 2 } as CSSProperties}
    >
      {recomendado ? <span className={estilo.fita}><Sparkles size={13} aria-hidden="true" /> Mais escolhido</span> : null}
      {atual ? <span className={estilo.fita} data-tipo="atual"><Crown size={13} aria-hidden="true" /> Seu plano</span> : null}
      <header className={estilo.planoTopo}>
        <span className={estilo.planoPonto} aria-hidden="true" />
        <h2>{plano.nome}</h2>
      </header>
      <p className={estilo.resumo}>{plano.resumo}</p>
      <div className={estilo.preco}>
        <strong>
          {plano.precoFinal === 0 ? "R$ 0" : <Contador valor={plano.precoFinal} formatar={(n) => reais(Math.round(n))} duracao={900} />}
        </strong>
        {plano.desconto > 0 ? (
          <span className={estilo.precoAntigo}>
            <s>{reais(plano.precoCentavos)}</s>
            <span className={estilo.desconto}>−{plano.desconto}%</span>
          </span>
        ) : null}
      </div>
      <p className={estilo.por}>{plano.precoFinal === 0 ? "para começar" : "por 30 dias, pagamento único"}</p>
      <ul className={estilo.inclui}>
        {plano.inclui.map((item, posicao) => {
          const Icone = iconeDo(item);
          return (
            <li key={item} style={{ "--j": posicao } as CSSProperties}>
              <span className={estilo.incluiIcone} aria-hidden="true"><Icone size={13} /></span>
              {item}
            </li>
          );
        })}
      </ul>
      <div className={estilo.acao}>
        {atual ? (
          <span className={estilo.seu}><Check size={16} aria-hidden="true" /> Ativo agora</span>
        ) : rotulo ? (
          <button
            type="button"
            className={`y-btn y-btn--lg y-btn--bloco ${sobe ? "y-btn--primario" : ""}`}
            disabled={travado}
            data-carregando={ocupado}
            onClick={() => assinar(plano.id)}
          >
            {rotulo}
          </button>
        ) : (
          <span className={estilo.seu} data-sutil="true">Sempre disponível</span>
        )}
      </div>
    </li>
  );
}

function Esqueleto() {
  return (
    <div className={estilo.esqueleto} aria-hidden="true">
      {[0, 1, 2, 3].map((item) => <div key={item} className="y-esqueleto" />)}
    </div>
  );
}

// Página de planos. Preço e plano atual vêm sempre do servidor; o clique só pede um checkout e
// o plano muda quando o pagamento é conferido (webhook ou o botão "Conferir pagamento").
export function Vitrine({ liberacao, inicial = null }: { liberacao: number; inicial?: DadosPlanos | null }) {
  const [dados, setDados] = useState<DadosPlanos | null>(inicial);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState("");
  const [verificando, setVerificando] = useState("");
  const [resultados, setResultados] = useState<Record<string, Resultado>>({});
  const [visiveis, setVisiveis] = useState(6);
  // Uma ação de pagamento por vez (assinar ou conferir), contra clique duplo antes do re-render.
  const trava = useRef(false);
  const pausa = usePausa(liberacao);
  const avisar = useAvisos();

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/planos", { cache: "no-store", credentials: "same-origin" });
      if (resposta.status === 401) {
        window.location.replace(new URL("/entrar", window.location.origin).href);
        return;
      }
      const corpo = await lerJson<DadosPlanos>(resposta);
      if (!resposta.ok || !corpo?.opcoes) {
        // Se o erro for de conta bloqueada, publica a pausa e a tela de bloqueio assume.
        publicarPausa(corpo);
        setErro(corpo?.error?.message || "Não consegui carregar os planos.");
        return;
      }
      setDados(corpo);
      setErro("");
    } catch {
      setErro("Sem conexão com o servidor. Confira a internet e tente de novo.");
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void carregar(), 0);
    return () => window.clearTimeout(t);
  }, [carregar]);

  async function assinar(id: string) {
    if (trava.current) return;
    trava.current = true;
    setErro("");
    setOcupado(id);
    try {
      const resposta = await fetch("/api/planos/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ plano: id }),
      });
      const corpo = await lerJson<{ url?: string }>(resposta);
      if (!resposta.ok || !corpo?.url?.startsWith(URL_PAGAMENTO)) {
        publicarPausa(corpo);
        throw new Error(corpo?.error?.message || "Não consegui abrir o pagamento.");
      }
      // Sucesso sai da página; "ocupado" fica ligado de propósito até o navegador trocar de tela.
      window.location.assign(corpo.url);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não consegui abrir o pagamento.");
      setOcupado("");
    } finally {
      trava.current = false;
    }
  }

  async function verificar(checkoutId: string) {
    if (trava.current) return;
    trava.current = true;
    setErro("");
    setVerificando(checkoutId);
    try {
      const resposta = await fetch("/api/planos/conciliacao", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checkoutId }),
      });
      const corpo = await lerJson<{ status?: string }>(resposta);
      if (!resposta.ok) {
        publicarPausa(corpo);
        throw new Error(corpo?.error?.message || "Não consegui verificar o pagamento.");
      }
      const conciliacao = avisoDaConciliacao(corpo?.status);
      if (!conciliacao) throw new Error("A situação do pagamento não foi reconhecida. Tente de novo.");
      setResultados((anteriores) => ({ ...anteriores, [checkoutId]: conciliacao }));
      if (conciliacao.tipo === "pago") {
        avisar("Pagamento confirmado. Seu plano já mudou.", "ok");
        await carregar();
      }
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não consegui verificar o pagamento.");
    } finally {
      setVerificando("");
      trava.current = false;
    }
  }

  if (pausa) return <TelaBloqueio motivo={pausa.motivo} ate={pausa.ate} />;

  const precoAtual = dados?.opcoes.find((plano) => plano.id === dados.atual)?.precoFinal ?? 0;
  const usadas = dados ? Math.max(0, dados.teto - dados.restantes) : 0;
  const travado = ocupado !== "" || verificando !== "";

  return (
    <main className={estilo.loja}>
      <nav className={estilo.navegacao}>
        <Link href="/" className="y-btn y-btn--fantasma y-btn--sm">
          <ArrowLeft size={16} aria-hidden="true" /> Voltar ao estudo
        </Link>
      </nav>

      <header className={estilo.topo}>
        <div className={estilo.chamada}>
          <p className="y-kicker y-entra">Planos</p>
          <h1 className="y-entra" style={{ "--i": 1 } as CSSProperties}>Estude no seu ritmo.</h1>
          <p className="y-entra" style={{ "--i": 2 } as CSSProperties}>
            Pagamento único por 30 dias. Sem renovação automática. O preço vem do servidor e só muda o plano depois do pagamento conferido.
          </p>
        </div>
        <div className={`${estilo.cota} y-entra-escala`} style={{ "--i": 2 } as CSSProperties} aria-live="polite">
          {dados ? (
            <>
              <span className="y-kicker">Hoje</span>
              <p className={estilo.cotaNumero}>
                <Contador valor={dados.restantes} />
                <span>de {dados.teto} {dados.teto === 1 ? "pergunta" : "perguntas"}</span>
              </p>
              <div className="y-medidor" aria-hidden="true">
                <span style={{ "--valor": dados.teto ? dados.restantes / dados.teto : 0 } as CSSProperties} />
              </div>
              <p className={estilo.cotaDetalhe}>
                {usadas} {usadas === 1 ? "usada" : "usadas"} hoje
                {dados.ate ? ` · vale até ${diaEmSaoPauloTexto(dados.ate)}` : ""}
              </p>
            </>
          ) : (
            <div className={estilo.cotaCarregando}>
              <span className="y-esqueleto" style={{ height: 14, width: 60 }} />
              <span className="y-esqueleto" style={{ height: 34, width: 140 }} />
              <span className="y-esqueleto" style={{ height: 6 }} />
            </div>
          )}
        </div>
      </header>

      {erro ? (
        <p className="y-alerta" data-nivel="erro" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{erro}</span>
        </p>
      ) : null}

      {dados && dados.pendentes.length > 0 ? (
        <section className={`${estilo.pendentes} y-entra`} aria-labelledby="pendentes-titulo">
          <div>
            <h2 id="pendentes-titulo">Pagamentos iniciados</h2>
            <p>Pagou e o plano não mudou? Confira aqui.</p>
          </div>
          <ul>
            {dados.pendentes.slice(0, visiveis).map((item) => {
              const resultado = resultados[item.id] ?? avisoDaConciliacao(item.situacao);
              return (
                <li key={item.id} data-tipo={resultado?.tipo ?? "nenhum"}>
                  <span className={estilo.pendenteNome}>{dados.opcoes.find((opcao) => opcao.id === item.plano)?.nome || "Plano"}</span>
                  <span className={estilo.pendenteData}>{diaEmSaoPauloTexto(item.criadoEm)}</span>
                  <span className={estilo.pendenteSituacao} role="status" aria-live="polite">
                    {resultado?.texto ?? "Situação ainda não verificada"}
                  </span>
                  <button
                    type="button"
                    className="y-btn y-btn--sm"
                    disabled={travado}
                    data-carregando={verificando === item.id}
                    onClick={() => void verificar(item.id)}
                  >
                    <RefreshCw size={14} aria-hidden="true" /> Conferir pagamento
                  </button>
                </li>
              );
            })}
          </ul>
          {dados.pendentes.length > visiveis ? (
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => setVisiveis((total) => total + 6)}>
              Mostrar mais pagamentos
            </button>
          ) : null}
        </section>
      ) : null}

      {dados ? (
        <ol className={estilo.grade} aria-label="Planos">
          {dados.opcoes.map((plano, indice) => (
            <CartaoPlano
              key={plano.id}
              plano={plano}
              indice={indice}
              atual={plano.id === dados.atual}
              precoAtual={precoAtual}
              ocupado={ocupado === plano.id}
              travado={travado}
              assinar={(id) => void assinar(id)}
            />
          ))}
        </ol>
      ) : erro ? (
        <button type="button" className="y-btn" onClick={() => void carregar()}>
          <RefreshCw size={15} aria-hidden="true" /> Tentar de novo
        </button>
      ) : (
        <Esqueleto />
      )}
    </main>
  );
}
