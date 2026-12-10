"use client";

import { MessageSquareText, Minus, Plus, Scan, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useAvisos } from "@/app/ui/avisos";
import { api, mensagemDe } from "@/lib/cliente/api";
import { ALTURA_NO, montarMapa, type NoPosicionado } from "@/lib/mapa/layout";
import type { NoMapa } from "@/lib/tutor/types";
import type { PainelProps } from "../contrato";
import { Vazio } from "./comum";
import estilo from "./painel.module.css";

type Vista = { x: number; y: number; k: number };

const DOMINIO: Record<NoMapa["mastery"], string> = { novo: "Novo", estudando: "Estudando", firme: "Firme" };
const K_MIN = 0.3;
const K_MAX = 2.6;
const K_LEITURA = 0.75;
const MARGEM = 40;
const limitar = (k: number) => Math.min(K_MAX, Math.max(K_MIN, k));
const DIRECOES = {
  ArrowLeft: { eixo: "x", sinal: -1 },
  ArrowRight: { eixo: "x", sinal: 1 },
  ArrowUp: { eixo: "y", sinal: -1 },
  ArrowDown: { eixo: "y", sinal: 1 },
} as const;

function cortar(titulo: string) {
  return titulo.length > 28 ? `${titulo.slice(0, 27)}…` : titulo;
}

function medir(nos: NoPosicionado[], largura: number, altura: number) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const no of nos) {
    minX = Math.min(minX, no.x - no.largura / 2);
    maxX = Math.max(maxX, no.x + no.largura / 2);
    minY = Math.min(minY, no.y - ALTURA_NO / 2);
    maxY = Math.max(maxY, no.y + ALTURA_NO / 2);
  }
  return {
    cabe: Math.min(largura / (maxX - minX + MARGEM * 2), altura / (maxY - minY + MARGEM * 2)),
    centro: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 },
  };
}

export function enquadrar(nos: NoPosicionado[], largura: number, altura: number, piso = K_MIN, foco?: NoPosicionado): Vista {
  if (!nos.length || !largura || !altura) return { k: 1, x: largura / 2, y: altura / 2 };
  const { cabe, centro } = medir(nos, largura, altura);
  const k = limitar(Math.max(piso, Math.min(1.25, cabe)));
  const alvo = foco && k > cabe ? foco : centro;
  return { k, x: largura / 2 - alvo.x * k, y: altura / 2 - alvo.y * k };
}

export function mapaCortado(nos: NoPosicionado[], largura: number, altura: number, k: number): boolean {
  if (!nos.length || !largura || !altura) return false;
  return k > Math.max(K_MIN, medir(nos, largura, altura).cabe) + 0.001;
}

export function AbaMapa({ chat, ocupado, aplicarChat, perguntar }: Pick<PainelProps, "chat" | "ocupado" | "aplicarChat" | "perguntar">) {
  const avisar = useAvisos();
  const titulo = chat.memory.subject || chat.title;
  const layout = useMemo(() => montarMapa(chat.mindMap, titulo), [chat.mindMap, titulo]);
  const porId = useMemo(() => new Map(layout.nos.map((no) => [no.id, no])), [layout]);
  const raiz = layout.nos.find((no) => no.profundidade === 0);
  const [vista, setVista] = useState<Vista>({ x: 0, y: 0, k: 1 });
  const [quadro, setQuadro] = useState({ largura: 0, altura: 0 });
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [focadoId, setFocadoId] = useState<string | null>(null);
  const [novoRamo, setNovoRamo] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [operando, setOperando] = useState<"adicionar" | "remover" | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const [anuncioZoom, setAnuncioZoom] = useState("");
  const palco = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const enquadrado = useRef(false);
  const idsVistos = useRef<Set<string> | null>(null);
  const arraste = useRef<{ x0: number; y0: number; vx: number; vy: number; moveu: boolean; alvo: string | null } | null>(null);
  const ponteiros = useRef(new Map<number, { x: number; y: number }>());
  const pinca = useRef<{ d0: number; k0: number; cx: number; cy: number; vx: number; vy: number } | null>(null);
  const idCampo = useId();

  const escolhido = selecionado ? porId.get(selecionado) : undefined;
  const primeiro = layout.nos.find((no) => !no.virtual)?.id;
  const ramoTab = focadoId && porId.get(focadoId)?.virtual === false ? focadoId : primeiro;

  const ajustar = useCallback(() => {
    const el = palco.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const nova = enquadrar(layout.nos, r.width, r.height);
    setVista(nova);
    setAnuncioZoom(`Zoom em ${Math.round(nova.k * 100)}%`);
  }, [layout]);

  useEffect(() => {
    const el = palco.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observador = new ResizeObserver((entradas) => {
      const caixa = entradas[0]?.contentRect;
      if (!caixa) return;
      setQuadro({ largura: caixa.width, altura: caixa.height });
      if (!enquadrado.current && caixa.width > 0) {
        enquadrado.current = true;
        setVista(enquadrar(layout.nos, caixa.width, caixa.height, K_LEITURA, layout.nos.find((no) => no.profundidade === 0)));
      }
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, [layout]);

  useEffect(() => {
    const antes = idsVistos.current;
    idsVistos.current = new Set(layout.nos.map((no) => no.id));
    if (!enquadrado.current || !antes || antes.size === layout.nos.length) return;
    const foco = layout.nos.find((no) => !antes.has(no.id)) ?? layout.nos.find((no) => no.profundidade === 0);
    requestAnimationFrame(() => {
      const el = palco.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setVista(enquadrar(layout.nos, r.width, r.height, K_LEITURA, foco));
    });
  }, [layout]);

  const quantos = layout.nos.length;

  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const aoRolar = (evento: WheelEvent) => {
      evento.preventDefault();
      const r = el.getBoundingClientRect();
      const px = evento.clientX - r.left;
      const py = evento.clientY - r.top;
      const fator = Math.exp(-evento.deltaY * 0.0015);
      setVista((v) => {
        const k = limitar(v.k * fator);
        return { k, x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k) };
      });
    };
    el.addEventListener("wheel", aoRolar, { passive: false });
    return () => el.removeEventListener("wheel", aoRolar);
  }, [quantos]);

  function zoom(fator: number) {
    const el = palco.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = r.width / 2;
    const py = r.height / 2;
    setVista((v) => {
      const k = limitar(v.k * fator);
      return { k, x: px - (px - v.x) * (k / v.k), y: py - (py - v.y) * (k / v.k) };
    });
    setAnuncioZoom(`Zoom em ${Math.round(limitar(vista.k * fator) * 100)}%`);
  }

  const selecionar = useCallback((id: string | null) => {
    setSelecionado(id);
    setConfirmando(false);
    setNovoRamo("");
    if (id) setFocadoId(id);
  }, []);

  function aoBaixar(evento: PointerEvent<SVGSVGElement>) {
    try {
      evento.currentTarget.setPointerCapture(evento.pointerId);
    } catch {
    }
    ponteiros.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    if (ponteiros.current.size === 2) {
      const [a, b] = [...ponteiros.current.values()];
      const r = evento.currentTarget.getBoundingClientRect();
      pinca.current = {
        d0: Math.hypot(a!.x - b!.x, a!.y - b!.y) || 1,
        k0: vista.k,
        cx: (a!.x + b!.x) / 2 - r.left,
        cy: (a!.y + b!.y) / 2 - r.top,
        vx: vista.x,
        vy: vista.y,
      };
      arraste.current = null;
      return;
    }
    const alvo = (evento.target as Element).closest?.("[data-no]")?.getAttribute("data-no") ?? null;
    arraste.current = { x0: evento.clientX, y0: evento.clientY, vx: vista.x, vy: vista.y, moveu: false, alvo };
  }

  function aoMover(evento: PointerEvent<SVGSVGElement>) {
    if (!ponteiros.current.has(evento.pointerId)) return;
    ponteiros.current.set(evento.pointerId, { x: evento.clientX, y: evento.clientY });
    const p2 = pinca.current;
    if (p2 && ponteiros.current.size >= 2) {
      const [a, b] = [...ponteiros.current.values()];
      const k = limitar((p2.k0 * Math.hypot(a!.x - b!.x, a!.y - b!.y)) / p2.d0);
      setVista({ k, x: p2.cx - (p2.cx - p2.vx) * (k / p2.k0), y: p2.cy - (p2.cy - p2.vy) * (k / p2.k0) });
      return;
    }
    const base = arraste.current;
    if (!base) return;
    const dx = evento.clientX - base.x0;
    const dy = evento.clientY - base.y0;
    if (!base.moveu && Math.hypot(dx, dy) < 4) return;
    if (!base.moveu) setArrastando(true);
    base.moveu = true;
    setVista((v) => ({ ...v, x: base.vx + dx, y: base.vy + dy }));
  }

  function aoSoltar(evento: PointerEvent<SVGSVGElement>) {
    ponteiros.current.delete(evento.pointerId);
    if (pinca.current) {
      if (ponteiros.current.size < 2) pinca.current = null;
      return;
    }
    const base = arraste.current;
    arraste.current = null;
    setArrastando(false);
    if (base && !base.moveu) selecionar(base.alvo && porId.get(base.alvo)?.virtual === false ? base.alvo : null);
  }

  function aoTeclarFundo(evento: KeyboardEvent<SVGSVGElement>) {
    if (evento.target !== evento.currentTarget) return;
    const passo = 48;
    const mapa: Record<string, () => void> = {
      ArrowLeft: () => setVista((v) => ({ ...v, x: v.x + passo })),
      ArrowRight: () => setVista((v) => ({ ...v, x: v.x - passo })),
      ArrowUp: () => setVista((v) => ({ ...v, y: v.y + passo })),
      ArrowDown: () => setVista((v) => ({ ...v, y: v.y - passo })),
      "+": () => zoom(1.2),
      "=": () => zoom(1.2),
      "-": () => zoom(1 / 1.2),
      "0": ajustar,
      Escape: () => selecionar(null),
    };
    const acao = mapa[evento.key];
    if (acao) {
      evento.preventDefault();
      acao();
    }
  }

  const navegar = useCallback((atual: NoPosicionado, tecla: keyof typeof DIRECOES) => {
    const { eixo, sinal } = DIRECOES[tecla];
    const candidatos = layout.nos
      .filter((no) => !no.virtual && no.id !== atual.id)
      .map((no) => ({
        no,
        paralelo: (eixo === "x" ? no.x - atual.x : no.y - atual.y) * sinal,
        transversal: Math.abs(eixo === "x" ? no.y - atual.y : no.x - atual.x),
      }))
      .filter(({ paralelo }) => paralelo > 0)
      .sort((a, b) => a.paralelo + a.transversal * 2 - (b.paralelo + b.transversal * 2));
    const proximo = candidatos[0]?.no;
    if (!proximo) return;
    svg.current?.querySelector<SVGGElement>(`[data-no="${CSS.escape(proximo.id)}"]`)?.focus();
  }, [layout]);

  const desenho = useMemo(() => (
    <>
      {layout.arestas.map((aresta) => {
        const de = porId.get(aresta.de);
        const para = porId.get(aresta.para);
        if (!de || !para) return null;
        const sinal = para.lado || 1;
        const x1 = de.x + (sinal * de.largura) / 2;
        const x2 = para.x - (sinal * para.largura) / 2;
        const mx = (x1 + x2) / 2;
        return (
          <path
            key={`${aresta.de}-${aresta.para}`}
            className={estilo.aresta}
            data-dominio={para.mastery}
            pathLength={1}
            style={{ "--p": para.profundidade } as CSSProperties}
            d={`M ${x1} ${de.y} C ${mx} ${de.y} ${mx} ${para.y} ${x2} ${para.y}`}
          />
        );
      })}
      {layout.nos.map((no, indice) => {
        const ativo = selecionado === no.id;
        return (
          <g key={no.id} transform={`translate(${no.x - no.largura / 2} ${no.y - ALTURA_NO / 2})`}>
            <g
              data-no={no.id}
              className={estilo.no}
              data-dominio={no.virtual ? "raiz" : no.mastery}
              data-raiz={no.profundidade === 0}
              data-manual={no.manual}
              data-ativo={ativo}
              style={{ "--p": no.profundidade, "--i": Math.min(indice, 24) } as CSSProperties}
              role={no.virtual ? undefined : "button"}
              tabIndex={no.virtual ? undefined : no.id === ramoTab ? 0 : -1}
              aria-label={no.virtual ? undefined : `${no.title}, ${DOMINIO[no.mastery]}${no.manual ? ", seu ramo" : ""}`}
              aria-pressed={no.virtual ? undefined : ativo}
              onFocus={() => {
                if (!no.virtual) setFocadoId(no.id);
              }}
              onKeyDown={(evento) => {
                if (no.virtual) return;
                if (evento.key in DIRECOES) {
                  evento.preventDefault();
                  evento.stopPropagation();
                  navegar(no, evento.key as keyof typeof DIRECOES);
                } else if (evento.key === "Enter" || evento.key === " ") {
                  evento.preventDefault();
                  evento.stopPropagation();
                  selecionar(ativo ? null : no.id);
                } else if (evento.key === "Escape") {
                  evento.stopPropagation();
                  selecionar(null);
                }
              }}
            >
              <title>{no.title}</title>
              <rect width={no.largura} height={ALTURA_NO} rx={ALTURA_NO / 2} />
              {no.profundidade > 0 ? <circle className={estilo.noPonto} cx={16} cy={ALTURA_NO / 2} r={4} /> : null}
              <text x={no.profundidade > 0 ? no.largura / 2 + 6 : no.largura / 2} y={ALTURA_NO / 2 + 5} textAnchor="middle">
                {cortar(no.title)}
              </text>
            </g>
          </g>
        );
      })}
    </>
  ), [layout, porId, selecionado, ramoTab, navegar, selecionar]);

  async function adicionar(parentId: string | null) {
    const nome = novoRamo.trim();
    if (!nome || operando) return;
    setOperando("adicionar");
    try {
      const { chat: novo } = await api.adicionarNo(chat.id, nome.slice(0, 60), parentId);
      aplicarChat(novo);
      setNovoRamo("");
      avisar(`Ramo “${cortar(nome)}” adicionado.`, "ok");
    } catch (erro) {
      avisar(mensagemDe(erro, "Não deu para adicionar o ramo."), "erro");
    } finally {
      setOperando(null);
    }
  }

  async function remover(id: string) {
    if (operando) return;
    setOperando("remover");
    try {
      const { chat: novo } = await api.removerNo(chat.id, id);
      aplicarChat(novo);
      selecionar(null);
      svg.current?.focus();
      avisar("Ramo removido.", "ok");
    } catch (erro) {
      avisar(mensagemDe(erro, "Não deu para remover o ramo."), "erro");
    } finally {
      setOperando(null);
    }
  }

  const formNovo = (parentId: string | null, rotulo: string) => (
    <form
      className={estilo.mapaForm}
      onSubmit={(evento) => {
        evento.preventDefault();
        void adicionar(parentId);
      }}
    >
      <label htmlFor={idCampo} className="sr-only">{rotulo}</label>
      <input
        id={idCampo}
        className="y-campo"
        value={novoRamo}
        maxLength={60}
        autoComplete="off"
        placeholder={rotulo}
        disabled={operando !== null}
        onChange={(evento) => setNovoRamo(evento.target.value)}
      />
      <button type="submit" className="y-btn y-btn--suave y-btn--icone" aria-label="Adicionar" disabled={!novoRamo.trim()} data-carregando={operando === "adicionar"}>
        <Plus size={17} aria-hidden="true" />
      </button>
    </form>
  );

  if (!layout.nos.length) {
    return (
      <Vazio
        ferramenta="mapa"
        titulo="O mapa nasce com a aula"
        acao={formNovo(null, "Primeiro ramo, ex.: Fotossíntese")}
      >
        Cada explicação acrescenta ramos. Você também pode começar o seu.
      </Vazio>
    );
  }

  const cortado = mapaCortado(layout.nos, quadro.largura, quadro.altura, vista.k);

  let balao: CSSProperties | null = null;
  if (escolhido && quadro.largura) {
    const largura = Math.min(300, quadro.largura - 16);
    const cx = escolhido.x * vista.k + vista.x;
    const base = (escolhido.y + ALTURA_NO / 2) * vista.k + vista.y + 10;
    const acima = base + 190 > quadro.altura;
    const left = Math.min(Math.max(8, cx - largura / 2), quadro.largura - largura - 8);
    balao = acima
      ? { left, width: largura, bottom: Math.max(8, quadro.altura - ((escolhido.y - ALTURA_NO / 2) * vista.k + vista.y) + 10) }
      : { left, width: largura, top: Math.max(8, base) };
  }

  return (
    <div className={estilo.mapa}>
      <div className={estilo.mapaBarra}>
        <ul className={estilo.legenda} aria-label="Legenda">
          <li data-dominio="firme">Firme</li>
          <li data-dominio="estudando">Estudando</li>
          <li data-dominio="novo">Novo</li>
          <li data-dominio="manual">Seu</li>
        </ul>
        <div className={estilo.zoom}>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Afastar" title="Afastar" onClick={() => zoom(1 / 1.2)}>
            <Minus size={16} aria-hidden="true" />
          </button>
          <span className={estilo.zoomValor}>{Math.round(vista.k * 100)}%</span>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Aproximar" title="Aproximar" onClick={() => zoom(1.2)}>
            <Plus size={16} aria-hidden="true" />
          </button>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Centralizar" title="Centralizar" onClick={ajustar}>
            <Scan size={16} aria-hidden="true" />
          </button>
          <span className="sr-only" aria-live="polite">{anuncioZoom}</span>
        </div>
      </div>

      <div ref={palco} className={estilo.palco} data-arrastando={arrastando}>
        <svg
          ref={svg}
          className={estilo.mapaSvg}
          tabIndex={0}
          role="application"
          aria-label="Mapa mental. Tab entra nos ramos e as setas percorrem os ramos; Enter abre as ações. Com foco no fundo, setas movem, mais e menos aproximam, zero centraliza."
          onPointerDown={aoBaixar}
          onPointerMove={aoMover}
          onPointerUp={aoSoltar}
          onPointerCancel={aoSoltar}
          onKeyDown={aoTeclarFundo}
        >
          <defs>
            <pattern id={`pontos-${chat.id}`} width="22" height="22" patternUnits="userSpaceOnUse" patternTransform={`translate(${vista.x} ${vista.y}) scale(${vista.k})`}>
              <circle cx="1" cy="1" r="1" className={estilo.pontinho} />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#pontos-${chat.id})`} />
          <g transform={`translate(${vista.x} ${vista.y}) scale(${vista.k})`}>{desenho}</g>
        </svg>

        {escolhido && balao ? (
          <div
            className={estilo.balaoMapa}
            style={balao}
            role="dialog"
            aria-label={`Ações para ${escolhido.title}`}
            onKeyDown={(evento) => {
              if (evento.key !== "Escape") return;
              evento.preventDefault();
              evento.stopPropagation();
              selecionar(null);
              svg.current?.querySelector<SVGGElement>(`[data-no="${CSS.escape(escolhido.id)}"]`)?.focus();
            }}
          >
            <div className={estilo.balaoTopo}>
              <span className={estilo.balaoSelo} data-dominio={escolhido.mastery}>{DOMINIO[escolhido.mastery]}</span>
              <strong>{escolhido.title}</strong>
              <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Fechar" onClick={() => selecionar(null)}>
                <X size={15} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className="y-btn y-btn--primario y-btn--sm y-btn--bloco"
              disabled={ocupado}
              onClick={() => {
                perguntar(`Explique melhor este ponto: ${escolhido.title}`);
                selecionar(null);
              }}
            >
              <MessageSquareText size={15} aria-hidden="true" /> Explicar no chat
            </button>
            {formNovo(escolhido.id, "Adicionar subtópico")}
            {escolhido.manual ? (
              confirmando ? (
                <div className={estilo.confirmar}>
                  <span>Remover este ramo?</span>
                  <button type="button" className="y-btn y-btn--rosa y-btn--sm" onClick={() => void remover(escolhido.id)} data-carregando={operando === "remover"}>
                    Remover
                  </button>
                  <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => setConfirmando(false)}>
                    Cancelar
                  </button>
                </div>
              ) : (
                <button type="button" className="y-btn y-btn--perigo y-btn--sm y-btn--bloco" onClick={() => setConfirmando(true)}>
                  <Trash2 size={15} aria-hidden="true" /> Remover ramo
                </button>
              )
            ) : null}
          </div>
        ) : null}
      </div>

      {!escolhido ? (
        <div className={estilo.mapaRodape}>
          {formNovo(raiz && !raiz.virtual ? raiz.id : null, `Novo ramo em “${cortar(titulo || "Estudo")}”`)}
          {cortado ? <p className={estilo.nota}>Arraste ou use − para ver o mapa todo</p> : null}
        </div>
      ) : null}
    </div>
  );
}
