"use client";

import { CircleAlert, Eraser, PenLine, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent as Toque } from "react";
import css from "./bolso.module.css";

type Ponto = [number, number];
type Traco = { cor: string; borracha: boolean; pontos: Ponto[] };

const ALTURA = 220;
const ESPESSURA = 2.4;
const ESPESSURA_BORRACHA = 18;
const TETO_GUARDADO = 180_000;
const CORES = [
  { nome: "Giz", valor: "giz" },
  { nome: "Roxo", valor: "#A78BFA" },
  { nome: "Rosa", valor: "#F472B6" },
  { nome: "Verde", valor: "#4ADE80" },
] as const;

function chaveQuadro(chave: string) {
  return `yoka-quadro:${chave}`;
}

function lerTracos(chave: string): Traco[] {
  try {
    const bruto = JSON.parse(window.localStorage.getItem(chaveQuadro(chave)) ?? "[]");
    if (!Array.isArray(bruto)) return [];
    return bruto.filter((traco): traco is Traco =>
      traco && typeof traco.cor === "string" && typeof traco.borracha === "boolean" && Array.isArray(traco.pontos),
    );
  } catch {
    return [];
  }
}

function guardarTracos(chave: string, tracos: Traco[]): boolean {
  try {
    const json = JSON.stringify(tracos);
    if (json.length > TETO_GUARDADO) return false;
    if (tracos.length) window.localStorage.setItem(chaveQuadro(chave), json);
    else window.localStorage.removeItem(chaveQuadro(chave));
  } catch {
  }
  return true;
}

export function Quadro({ chave }: { chave: string }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const tracos = useRef<Traco[]>([]);
  const atual = useRef<Traco | null>(null);
  const [cor, setCor] = useState<string>("giz");
  const [borracha, setBorracha] = useState(false);
  const [total, setTotal] = useState(0);
  const [apagados, setApagados] = useState<Traco[] | null>(null);
  const [grande, setGrande] = useState(false);

  const corReal = useCallback((valor: string) => {
    if (valor !== "giz") return valor;
    return tela.current ? getComputedStyle(tela.current).color || "#fafafa" : "#fafafa";
  }, []);

  const riscar = useCallback((contexto: CanvasRenderingContext2D, traco: Traco, desde = 1) => {
    contexto.globalCompositeOperation = traco.borracha ? "destination-out" : "source-over";
    contexto.strokeStyle = corReal(traco.cor);
    contexto.fillStyle = corReal(traco.cor);
    contexto.lineWidth = traco.borracha ? ESPESSURA_BORRACHA : ESPESSURA;
    contexto.lineCap = "round";
    contexto.lineJoin = "round";
    const pontos = traco.pontos;
    if (pontos.length === 1) {
      contexto.beginPath();
      contexto.arc(pontos[0]![0], pontos[0]![1], contexto.lineWidth / 2, 0, Math.PI * 2);
      contexto.fill();
      return;
    }
    contexto.beginPath();
    const inicio = Math.max(1, desde);
    contexto.moveTo(pontos[inicio - 1]![0], pontos[inicio - 1]![1]);
    for (let i = inicio; i < pontos.length; i++) contexto.lineTo(pontos[i]![0], pontos[i]![1]);
    contexto.stroke();
  }, [corReal]);

  const redesenhar = useCallback(() => {
    const canvas = tela.current;
    const contexto = canvas?.getContext("2d");
    if (!canvas || !contexto) return;
    const escala = window.devicePixelRatio || 1;
    const largura = canvas.clientWidth;
    if (canvas.width !== Math.round(largura * escala) || canvas.height !== Math.round(ALTURA * escala)) {
      canvas.width = Math.round(largura * escala);
      canvas.height = Math.round(ALTURA * escala);
    }
    contexto.setTransform(escala, 0, 0, escala, 0, 0);
    contexto.clearRect(0, 0, largura, ALTURA);
    for (const traco of tracos.current) riscar(contexto, traco);
  }, [riscar]);

  useEffect(() => {
    tracos.current = lerTracos(chave);
    const quadro = window.requestAnimationFrame(() => {
      setTotal(tracos.current.length);
      setApagados(null);
      setGrande(false);
      redesenhar();
    });
    const canvas = tela.current;
    const observador = typeof ResizeObserver === "function" && canvas ? new ResizeObserver(() => redesenhar()) : null;
    if (canvas) observador?.observe(canvas);
    return () => {
      window.cancelAnimationFrame(quadro);
      observador?.disconnect();
    };
  }, [chave, redesenhar]);

  function ponto(evento: Toque<HTMLCanvasElement>): Ponto {
    const caixa = evento.currentTarget.getBoundingClientRect();
    return [Math.round((evento.clientX - caixa.left) * 10) / 10, Math.round((evento.clientY - caixa.top) * 10) / 10];
  }

  function comecar(evento: Toque<HTMLCanvasElement>) {
    if (evento.button !== 0 && evento.pointerType === "mouse") return;
    evento.currentTarget.setPointerCapture(evento.pointerId);
    atual.current = { cor, borracha, pontos: [ponto(evento)] };
    const contexto = evento.currentTarget.getContext("2d");
    if (contexto) riscar(contexto, atual.current);
  }

  function mover(evento: Toque<HTMLCanvasElement>) {
    const traco = atual.current;
    if (!traco) return;
    const novo = ponto(evento);
    const ultimo = traco.pontos.at(-1)!;
    if (Math.abs(novo[0] - ultimo[0]) + Math.abs(novo[1] - ultimo[1]) < 1.5) return;
    traco.pontos.push(novo);
    const contexto = evento.currentTarget.getContext("2d");
    if (contexto) riscar(contexto, traco, traco.pontos.length - 1);
  }

  function guardar() {
    setGrande(!guardarTracos(chave, tracos.current));
  }

  function terminar() {
    const traco = atual.current;
    atual.current = null;
    if (!traco) return;
    tracos.current = [...tracos.current, traco];
    setTotal(tracos.current.length);
    setApagados(null);
    guardar();
  }

  function desfazer() {
    if (!tracos.current.length && apagados) {
      tracos.current = apagados;
      setApagados(null);
    } else {
      tracos.current = tracos.current.slice(0, -1);
    }
    setTotal(tracos.current.length);
    guardar();
    redesenhar();
  }

  function limpar() {
    setApagados(tracos.current);
    tracos.current = [];
    setTotal(0);
    guardar();
    redesenhar();
  }

  return (
    <div className={css.quadro}>
      <div className={css.ferramentas} role="toolbar" aria-label="Ferramentas do quadro">
        <button type="button" className={css.ferramenta} aria-pressed={!borracha} aria-label="Caneta" title="Caneta" onClick={() => setBorracha(false)}>
          <PenLine size={15} aria-hidden="true" />
        </button>
        <button type="button" className={css.ferramenta} aria-pressed={borracha} aria-label="Borracha" title="Borracha" onClick={() => setBorracha(true)}>
          <Eraser size={15} aria-hidden="true" />
        </button>
        <span className={css.cores}>
          {CORES.map((opcao) => (
            <button
              key={opcao.valor}
              type="button"
              className={css.corTinta}
              data-cor={opcao.valor}
              style={opcao.valor === "giz" ? undefined : { background: opcao.valor }}
              aria-pressed={!borracha && cor === opcao.valor}
              aria-label={`Tinta ${opcao.nome.toLowerCase()}`}
              title={opcao.nome}
              onClick={() => {
                setCor(opcao.valor);
                setBorracha(false);
              }}
            />
          ))}
        </span>
        <button type="button" className={css.ferramenta} aria-label="Desfazer o último traço" title="Desfazer" disabled={total === 0 && !apagados} onClick={desfazer}>
          <Undo2 size={15} aria-hidden="true" />
        </button>
        <button type="button" className={css.ferramenta} aria-label="Limpar o quadro" title="Limpar" disabled={total === 0} onClick={limpar}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
      <canvas
        ref={tela}
        className={css.tela}
        style={{ height: ALTURA }}
        data-borracha={borracha}
        aria-label="Quadro de rascunho: rabisque com o mouse, o dedo ou a caneta"
        role="img"
        onPointerDown={comecar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={terminar}
      />
      {grande ? (
        <p className="y-alerta" data-nivel="aviso" role="status">
          <CircleAlert size={16} aria-hidden="true" />
          <span>Rascunho grande demais para guardar neste navegador; o que passar daqui some ao fechar.</span>
        </p>
      ) : null}
    </div>
  );
}
