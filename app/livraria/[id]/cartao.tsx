"use client";

import { BookX, ClipboardCheck, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiLivraria, type DetalheLivraria, type EntregaCartao } from "@/lib/cliente/livraria";
import type { EntregaLivraria } from "@/lib/diario/preparo";
import type { ResultadoNumero } from "@/lib/livraria/entrega";
import type { Cartao as CartaoDados, NumeroDoCartao } from "@/lib/livraria/publico";
import type { Lingua } from "@/lib/livraria/tipos";
import { MATERIAS, ehMateria } from "@/lib/vestibular/catalogo";
import { Segmento } from "../../ui/segmento";
import css from "../livraria.module.css";

type Rascunho = { respostas: Record<string, string>; lingua: Lingua | null; segundos: number };
type Ultima = NonNullable<DetalheLivraria["ultima"]>;

const chave = (id: string) => `yoka-livraria-${id}`;
const nomeDaMateria = (id: string) => (ehMateria(id) ? MATERIAS[id].nome : "Outras");
const corDaMateria = (id: string) => (ehMateria(id) ? MATERIAS[id].cor : "var(--t3)");

function lerRascunho(id: string): Rascunho {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(chave(id)) ?? "null") as Partial<Rascunho> | null;
    if (!bruto || typeof bruto !== "object") return { respostas: {}, lingua: null, segundos: 0 };
    const respostas = Object.fromEntries(Object.entries(bruto.respostas ?? {}).filter(([numero, letra]) => /^\d{1,3}$/.test(numero) && /^[A-E]$/.test(String(letra))));
    return {
      respostas,
      lingua: bruto.lingua === "ingles" || bruto.lingua === "espanhol" ? bruto.lingua : null,
      segundos: Math.max(0, Math.floor(Number(bruto.segundos) || 0)),
    };
  } catch {
    return { respostas: {}, lingua: null, segundos: 0 };
  }
}

function guardarRascunho(id: string, rascunho: Rascunho) {
  try {
    if (!Object.keys(rascunho.respostas).length && !rascunho.lingua) window.localStorage.removeItem(chave(id));
    else window.localStorage.setItem(chave(id), JSON.stringify(rascunho));
  } catch {
  }
}

function relogio(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  const dois = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`;
}

const dataCurta = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" });

type Props = {
  id: string;
  cartao: CartaoDados;
  entregas: EntregaLivraria[];
  ultima: Ultima | null;
  paginaAtual: number;
  irPara: (pagina: number) => void;
  fechar: () => void;
  avisar: (texto: string) => void;
};

export function Cartao({ id, cartao, entregas, ultima: ultimaInicial, paginaAtual, irPara, fechar, avisar }: Props) {
  const [rascunho, setRascunho] = useState<Rascunho>(() => lerRascunho(id));
  const [ultima, setUltima] = useState<Ultima | null>(ultimaInicial);
  const [vendo, setVendo] = useState<"cartao" | "resultado">(() => (ultimaInicial && !Object.keys(lerRascunho(id).respostas).length ? "resultado" : "cartao"));
  const [historico, setHistorico] = useState(entregas);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const tempo = useRef(rascunho.segundos);

  const lingua: Lingua = rascunho.lingua ?? "ingles";
  const marcadas = Object.keys(rascunho.respostas).length;
  const total = cartao.numeros.length;

  const mudar = (novo: Rascunho) => {
    setRascunho(novo);
    guardarRascunho(id, novo);
  };

  const contar = (segundos: number, guardar: boolean) => {
    tempo.current = segundos;
    if (guardar || segundos % 10 === 0) mudar({ ...rascunho, segundos });
  };

  const marcar = (numero: number, letra: string) => {
    const respostas = { ...rascunho.respostas };
    if (respostas[numero] === letra) delete respostas[numero];
    else respostas[numero] = letra;
    setConfirmando(false);
    mudar({ ...rascunho, respostas, segundos: tempo.current });
  };

  const paginaDe = (numero: NumeroDoCartao) => (lingua === "espanhol" && numero.paginaEspanhol ? numero.paginaEspanhol : numero.pagina);
  const naPagina = new Set(cartao.numeros.filter((numero) => paginaDe(numero) === paginaAtual).map((numero) => numero.numero));

  const entregar = async () => {
    if (enviando) return;
    if (marcadas < total && !confirmando) {
      setConfirmando(true);
      return;
    }
    setEnviando(true);
    const segundos = tempo.current || null;
    try {
      const resposta: EntregaCartao = await apiLivraria.entregar(
        id,
        Object.entries(rascunho.respostas).map(([numero, letra]) => ({ numero: Number(numero), letra })),
        cartao.linguas ? lingua : null,
        segundos,
      );
      setUltima({ entrega: resposta.entrega, resultados: resposta.resultados });
      setHistorico((lista) => [resposta.entrega, ...lista].slice(0, 10));
      tempo.current = 0;
      mudar({ respostas: {}, lingua: rascunho.lingua, segundos: 0 });
      setConfirmando(false);
      setVendo("resultado");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui entregar. Suas marcações continuam aqui."));
    } finally {
      setEnviando(false);
    }
  };

  if (vendo === "resultado" && ultima) {
    return (
      <Resultado
        ultima={ultima}
        historico={historico}
        cartao={cartao}
        irPara={irPara}
        fechar={fechar}
        refazer={() => {
          tempo.current = 0;
          mudar({ respostas: {}, lingua: rascunho.lingua, segundos: 0 });
          setVendo("cartao");
        }}
      />
    );
  }

  return (
    <>
      <div className={css.painelTopo}>
        <div className={css.painelTitulo}>
          <h2><ClipboardCheck size={17} aria-hidden="true" /> Cartão-resposta</h2>
          <Cronometro inicial={rascunho.segundos} contando={marcadas > 0 && !enviando} aoContar={contar} />
          <button type="button" className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.fecharGaveta}`} aria-label="Fechar o cartão" onClick={fechar}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {cartao.linguas ? (
          <Segmento
            rotulo="Língua estrangeira"
            valor={lingua}
            mudar={(valor) => mudar({ ...rascunho, lingua: valor, segundos: tempo.current })}
            opcoes={[{ valor: "ingles", rotulo: "Inglês" }, { valor: "espanhol", rotulo: "Espanhol" }]}
          />
        ) : null}
        <p className={css.ajuda}>
          Toque no número para ir à página da questão. {ultima ? (
            <button
              type="button"
              className="y-btn y-btn--fantasma y-btn--sm"
              style={{ minHeight: 0, padding: "0 4px", verticalAlign: "baseline" }}
              onClick={() => {
                mudar({ ...rascunho, segundos: tempo.current });
                setVendo("resultado");
              }}
            >
              Ver o último resultado
            </button>
          ) : "O relógio começa na primeira marcação."}
        </p>
      </div>
      <div className={css.painelLista} role="list" aria-label="Questões" style={{ "--letras": cartao.letras.length } as CSSProperties}>
        {cartao.numeros.map((numero) => (
          <div key={numero.numero} role="listitem" className={css.linha} data-atual={naPagina.has(numero.numero)}>
            <button type="button" className={css.numero} onClick={() => irPara(paginaDe(numero) ?? 1)} title={`${nomeDaMateria(numero.materia)}${paginaDe(numero) ? `, página ${paginaDe(numero)}` : ""}`}>
              <span className={css.ponto} style={{ "--cor": corDaMateria(numero.materia) } as CSSProperties} aria-hidden="true" />
              {numero.numero}
            </button>
            {cartao.letras.map((letra) => (
              <button
                key={letra}
                type="button"
                className={css.bolha}
                aria-pressed={rascunho.respostas[numero.numero] === letra}
                aria-label={`Questão ${numero.numero}, letra ${letra}`}
                onClick={() => marcar(numero.numero, letra)}
              >
                {letra}
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className={css.painelRodape}>
        {confirmando ? (
          <div className={css.confirmar} role="alert">
            <span>
              {total - marcadas === 1 ? "Falta 1 questão." : `Faltam ${total - marcadas} questões.`} Em branco conta como erro na nota
              {marcadas * 2 >= total ? " e vai para o caderno" : " (no caderno entram só as que você errou)"}. Entregar mesmo assim?
            </span>
            <div>
              <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => setConfirmando(false)}>Continuar marcando</button>
              <button type="button" className="y-btn y-btn--primario y-btn--sm" disabled={enviando} data-carregando={enviando} onClick={() => void entregar()}>Entregar</button>
            </div>
          </div>
        ) : (
          <>
            <span className={css.contaRespostas}><strong>{marcadas}</strong> de {total} marcadas</span>
            <button type="button" className="y-btn y-btn--primario y-btn--sm" disabled={enviando || !marcadas} data-carregando={enviando} onClick={() => void entregar()}>
              Entregar
            </button>
          </>
        )}
      </div>
    </>
  );
}

function Cronometro({ inicial, contando, aoContar }: { inicial: number; contando: boolean; aoContar: (segundos: number, guardar: boolean) => void }) {
  const [segundos, setSegundos] = useState(inicial);
  const conta = useRef(inicial);
  const avisar = useRef(aoContar);
  useEffect(() => {
    avisar.current = aoContar;
  }, [aoContar]);

  useEffect(() => {
    if (!contando) return;
    const passo = window.setInterval(() => {
      if (document.visibilityState === "hidden") return;
      conta.current += 1;
      setSegundos(conta.current);
      avisar.current(conta.current, false);
    }, 1000);
    const guardar = () => avisar.current(conta.current, true);
    const aoMudarVisibilidade = () => {
      if (document.visibilityState === "hidden") guardar();
    };
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    window.addEventListener("pagehide", guardar);
    return () => {
      window.clearInterval(passo);
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      window.removeEventListener("pagehide", guardar);
    };
  }, [contando]);

  return <span className={css.relogio} aria-label="Tempo de prova">{relogio(segundos)}</span>;
}

const ROTULO: Record<ResultadoNumero["status"], string> = { certa: "Certa", errada: "Errada", branco: "Em branco", anulada: "Anulada" };
const TETO_CADERNO = 40;

function Resultado({ ultima, historico, cartao, irPara, fechar, refazer }: {
  ultima: Ultima;
  historico: EntregaLivraria[];
  cartao: CartaoDados;
  irPara: (pagina: number) => void;
  fechar: () => void;
  refazer: () => void;
}) {
  const { entrega, resultados } = ultima;
  const pct = entrega.total ? Math.round((entrega.acertos / entrega.total) * 100) : 0;
  const erradas = resultados.filter((resultado) => resultado.status === "errada" || resultado.status === "branco").length;
  const contaveis = resultados.filter((resultado) => resultado.status !== "anulada");
  const errou = contaveis.filter((resultado) => resultado.status === "errada").length;
  const emBranco = contaveis.filter((resultado) => resultado.status === "branco").length;
  const fezAProva = 2 * contaveis.filter((resultado) => resultado.marcada).length >= contaveis.length;
  const brancosNoCaderno = fezAProva ? Math.min(emBranco, Math.max(0, TETO_CADERNO - errou)) : 0;
  const quaisBrancos = brancosNoCaderno < emBranco ? `${brancosNoCaderno} das em branco, repartidas por matéria,` : "As em branco";
  const paginaDe = (resultado: ResultadoNumero) => {
    const numero = cartao.numeros.find((item) => item.numero === resultado.numero);
    return (entrega.lingua === "espanhol" && numero?.paginaEspanhol) || resultado.pagina || numero?.pagina || 1;
  };
  return (
    <>
      <div className={css.painelTopo}>
        <div className={css.painelTitulo}>
          <h2><ClipboardCheck size={17} aria-hidden="true" /> Resultado</h2>
          <button type="button" className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.fecharGaveta}`} aria-label="Fechar o resultado" onClick={fechar}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className={css.painelLista}>
        <div className={css.resultado}>
          <div className={css.placar}>
            <span className={css.placarNumero}>{entrega.acertos}<small>de {entrega.total}</small></span>
            <span className={css.placarTexto}>
              <strong style={{ color: "var(--t1)" }}>{pct}% de acerto</strong>
              <span>
                {dataCurta(entrega.entregueEm)}{entrega.segundos ? ` · ${relogio(entrega.segundos)}` : ""}
                {entrega.anuladas ? ` · ${entrega.anuladas} anulada${entrega.anuladas > 1 ? "s" : ""}` : ""}
                {entrega.lingua ? ` · ${entrega.lingua === "ingles" ? "inglês" : "espanhol"}` : ""}
              </span>
            </span>
          </div>

          {entrega.porMateria.length > 1 ? (
            <div className={css.materias}>
              {entrega.porMateria.map((item) => (
                <div key={item.materia} className={css.materia}>
                  <span>{nomeDaMateria(item.materia)}</span>
                  <strong>{item.acertos}/{item.total}</strong>
                  <span className={css.barra} role="presentation">
                    <span style={{ "--p": item.total ? (item.acertos / item.total) * 100 : 0, "--cor": corDaMateria(item.materia) } as CSSProperties} />
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          <div className={css.legenda} aria-hidden="true">
            <span><span className={css.amostra} style={{ "--cor": "var(--cor-certa)" } as CSSProperties} /> certa</span>
            <span><span className={css.amostra} style={{ "--cor": "var(--cor-errada)" } as CSSProperties} /> errada</span>
            <span><span className={css.amostra} style={{ "--cor": "var(--s3)" } as CSSProperties} /> em branco</span>
          </div>
          <div className={css.grade} role="list" aria-label="Gabarito">
            {resultados.map((resultado) => (
              <button
                key={resultado.numero}
                type="button"
                role="listitem"
                className={css.celula}
                data-status={resultado.status}
                title={`${ROTULO[resultado.status]}${resultado.marcada ? ` · você marcou ${resultado.marcada}` : ""}${resultado.certa ? ` · gabarito ${resultado.certa}` : ""}`}
                aria-label={`Questão ${resultado.numero}: ${ROTULO[resultado.status]}${resultado.marcada ? `, você marcou ${resultado.marcada}` : ""}${resultado.certa ? `, gabarito ${resultado.certa}` : ""}`}
                onClick={() => irPara(paginaDe(resultado))}
              >
                {resultado.numero}
                <small>{resultado.status === "anulada" ? "anul." : resultado.status === "certa" ? resultado.certa : `${resultado.marcada || "–"}→${resultado.certa}`}</small>
              </button>
            ))}
          </div>

          {errou || brancosNoCaderno ? (
            <p className={css.ajuda}>
              <BookX size={13} aria-hidden="true" style={{ display: "inline-block", verticalAlign: -2 }} />{" "}
              {errou > TETO_CADERNO ? `${TETO_CADERNO} das que você errou, repartidas por matéria,` : errou ? "As que você errou" : quaisBrancos} foram para o caderno de erros, com o link da página
              {errou && brancosNoCaderno ? (brancosNoCaderno < emBranco ? " (e parte das em branco)" : " (e as em branco também)") : ""}.
            </p>
          ) : null}
          <div className={css.acoes}>
            {erradas ? <Link href="/vestibular?s=erros" className="y-btn y-btn--primario y-btn--sm">Abrir o caderno de erros</Link> : null}
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={refazer}><RotateCcw size={15} aria-hidden="true" /> Refazer a prova</button>
          </div>

          {historico.length > 1 ? (
            <div>
              <p className={css.ajuda} style={{ marginBottom: 6 }}>Suas entregas</p>
              <ul className={css.historico}>
                {historico.map((item) => (
                  <li key={item.entregueEm}>
                    {dataCurta(item.entregueEm)}: <strong>{item.acertos}/{item.total}</strong>{item.segundos ? ` em ${relogio(item.segundos)}` : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
