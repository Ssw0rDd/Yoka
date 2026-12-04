"use client";

import { Eraser, Hand, Highlighter, PenLine, Trash2, Undo2, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import {
  LIMITE_PONTOS_TRACO,
  LIMITE_TRACOS,
  apagarPerto,
  arredondar,
  caminhoTraco,
  type Traco,
} from "@/lib/desenho/tracos";
import { atalhoDesfazerDesenho } from "@/lib/desenho/atalhos";
import { gravarEmOrdem } from "@/lib/desenho/fila";
import { navegarRadios } from "@/lib/cliente/radios";

export type Ferramenta = "mover" | "caneta" | "marca" | "borracha";

export type Cor = { nome: string; valor: string };

export const CORES_ESCURO: Cor[] = [
  { nome: "Branco", valor: "#ffffff" },
  { nome: "Roxo", valor: "#a78bfa" },
  { nome: "Rosa", valor: "#f472b6" },
  { nome: "Amarelo", valor: "#fbbc04" },
  { nome: "Azul", valor: "#4285f4" },
  { nome: "Verde", valor: "#34a853" },
];

export const CORES_PAPEL: Cor[] = [
  { nome: "Preto", valor: "#111111" },
  { nome: "Roxo", valor: "#7c3aed" },
  { nome: "Rosa", valor: "#db2777" },
  { nome: "Azul", valor: "#2563eb" },
  { nome: "Verde", valor: "#16a34a" },
];

export function larguraDe(ferramenta: Ferramenta, escala = 1) {
  return (ferramenta === "marca" ? 16 : 3) * escala;
}

export function novoTraco(ferramenta: Ferramenta, cor: string, pontos: number[], escala = 1): Traco {
  // Toque sem arrastar tem um ponto só, e um path de um ponto não aparece; vira um traço mínimo para desenhar o pingo.
  const fechado = pontos.length === 2 ? [pontos[0]!, pontos[1]!, pontos[0]! + 0.1, pontos[1]!] : pontos;
  return {
    cor,
    largura: larguraDe(ferramenta, escala),
    modo: ferramenta === "marca" ? "marca" : "caneta",
    pontos: fechado,
  };
}

export type EstadoSalvo = "salvo" | "salvando" | "erro";

// Último desenho de cada alvo nesta página. A folha e o mapa desmontam quando o aluno troca
// de aba do painel, e o chat no cliente ainda tem os desenhos de quando foi aberto.
const ultimos = new Map<string, Traco[]>();
// Desenho que recebeu o último toque ou foco; só ele responde ao Ctrl/⌘+Z quando há vários na página.
let desenhoAtivo: string | null = null;

// Estado de um desenho: traços, desfazer e gravação com pausa.
// O servidor recebe o desenho inteiro depois de quase um segundo sem mexer.
export function useTracos(chave: string, iniciais: Traco[], salvar: (tracos: Traco[]) => Promise<void>) {
  const [tracos, setTracos] = useState<Traco[]>(() => ultimos.get(chave) ?? iniciais);
  const [estado, setEstado] = useState<EstadoSalvo>("salvo");
  const [passos, setPassos] = useState(0);
  const atual = useRef<Traco[]>(tracos);
  const chaveRef = useRef(chave);
  const historico = useRef<Traco[][]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salvarRef = useRef(salvar);
  // Cada mudança ganha uma versão; só a resposta da gravação mais recente mexe no "Salvo"/"Não salvou".
  const versao = useRef(0);

  useEffect(() => {
    salvarRef.current = salvar;
    chaveRef.current = chave;
  }, [salvar, chave]);

  const agendar = useCallback((novos: Traco[]) => {
    const alvo = chaveRef.current;
    const destaVersao = ++versao.current;
    ultimos.set(alvo, novos);
    if (timer.current) clearTimeout(timer.current);
    setEstado("salvando");
    timer.current = setTimeout(() => {
      timer.current = null;
      gravarEmOrdem(alvo, novos, salvarRef.current).then(
        () => { if (versao.current === destaVersao) setEstado("salvo"); },
        () => { if (versao.current === destaVersao) setEstado("erro"); },
      );
    }, 900);
  }, []);

  useEffect(
    () => () => {
      // Saiu da aba com gravação pendente: grava agora.
      if (timer.current) {
        clearTimeout(timer.current);
        gravarEmOrdem(chaveRef.current, atual.current, salvarRef.current).catch(() => {});
      }
    },
    [],
  );

  const mudar = useCallback(
    (fazer: (anterior: Traco[]) => Traco[]) => {
      const anterior = atual.current;
      const novos = fazer(anterior);
      if (novos === anterior) return;
      // Desfazer guarda até 30 passos.
      historico.current = [...historico.current.slice(-29), anterior];
      atual.current = novos;
      setTracos(novos);
      setPassos(historico.current.length);
      agendar(novos);
    },
    [agendar],
  );

  const desfazer = useCallback(() => {
    const anterior = historico.current.pop();
    if (!anterior) return;
    atual.current = anterior;
    setTracos(anterior);
    setPassos(historico.current.length);
    agendar(anterior);
  }, [agendar]);

  const ativar = useCallback(() => { desenhoAtivo = chaveRef.current; }, []);

  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (desenhoAtivo !== chaveRef.current || !historico.current.length || !atalhoDesfazerDesenho(evento)) return;
      evento.preventDefault();
      desfazer();
    }
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [desfazer]);

  const limpar = useCallback(() => mudar((anterior) => (anterior.length ? [] : anterior)), [mudar]);

  return { tracos, mudar, desfazer, limpar, ativar, estado, podeDesfazer: passos > 0 };
}

const FERRAMENTAS: { id: Ferramenta; nome: string; Icone: LucideIcon }[] = [
  { id: "mover", nome: "Mover", Icone: Hand },
  { id: "caneta", nome: "Caneta", Icone: PenLine },
  { id: "marca", nome: "Marca-texto", Icone: Highlighter },
  { id: "borracha", nome: "Borracha", Icone: Eraser },
];

export function BarraDesenho({
  ferramenta,
  setFerramenta,
  cor,
  setCor,
  cores,
  comMover = false,
  onDesfazer,
  onLimpar,
  podeDesfazer,
  podeLimpar,
  estado,
  antes,
  depois,
}: {
  ferramenta: Ferramenta;
  setFerramenta: (ferramenta: Ferramenta) => void;
  cor: string;
  setCor: (cor: string) => void;
  cores: Cor[];
  comMover?: boolean;
  onDesfazer?: () => void;
  onLimpar?: () => void;
  podeDesfazer?: boolean;
  podeLimpar?: boolean;
  estado?: EstadoSalvo;
  antes?: ReactNode;
  depois?: ReactNode;
}) {
  return (
    <div className="barra-desenho" role="group" aria-label="Ferramentas de desenho">
      {antes}
      <div className="grupo" role="radiogroup" aria-label="Ferramenta" onKeyDown={navegarRadios}>
        {FERRAMENTAS.filter((item) => comMover || item.id !== "mover").map(({ id, nome, Icone }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={ferramenta === id}
            tabIndex={ferramenta === id ? 0 : -1}
            aria-label={nome}
            title={nome}
            className="ferramenta-botao"
            onClick={() => setFerramenta(id)}
          >
            <Icone size={17} strokeWidth={2} aria-hidden="true" />
          </button>
        ))}
      </div>
      {ferramenta !== "mover" && ferramenta !== "borracha" ? (
        <div className="grupo cores" role="radiogroup" aria-label="Cor" onKeyDown={navegarRadios}>
          {cores.map((item) => (
            <button
              key={item.valor}
              type="button"
              role="radio"
              aria-checked={cor === item.valor}
              tabIndex={cor === item.valor ? 0 : -1}
              aria-label={item.nome}
              title={item.nome}
              className="cor-botao"
              style={{ "--cor": item.valor } as CSSProperties}
              onClick={() => setCor(item.valor)}
            />
          ))}
        </div>
      ) : null}
      {onDesfazer || onLimpar ? (
        <div className="grupo">
          {onDesfazer ? (
            <button
              type="button"
              className="ferramenta-botao"
              aria-label="Desfazer"
              title="Desfazer (Ctrl/⌘+Z)"
              disabled={!podeDesfazer}
              onClick={onDesfazer}
            >
              <Undo2 size={17} strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
          {onLimpar ? (
            <button
              type="button"
              className="ferramenta-botao"
              aria-label="Limpar desenho"
              title="Limpar desenho"
              disabled={!podeLimpar}
              onClick={() => {
                if (window.confirm("Apagar todo o desenho daqui? Dá para desfazer depois.")) onLimpar();
              }}
            >
              <Trash2 size={17} strokeWidth={2} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
      {depois}
      {estado ? (
        <span className={`estado-salvo ${estado}`} aria-live="polite">
          {estado === "salvando" ? "Salvando…" : estado === "erro" ? "Não salvou" : "Salvo"}
        </span>
      ) : null}
    </div>
  );
}

export function TracosSvg({ tracos }: { tracos: Traco[] }) {
  return (
    <>
      {tracos.map((traco, indice) => (
        <path
          key={indice}
          d={caminhoTraco(traco.pontos)}
          stroke={traco.cor}
          strokeWidth={traco.largura}
          strokeOpacity={traco.modo === "marca" ? 0.35 : 1}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </>
  );
}

// Camada de desenho por cima de um bloco da folha. As coordenadas valem para uma largura de 1000,
// então o desenho acompanha a folha quando a tela muda de tamanho.
export function AreaDesenho({
  ativo,
  ferramenta,
  cor,
  tracos,
  mudar,
  onAtivar,
  children,
}: {
  ativo: boolean;
  ferramenta: Ferramenta;
  cor: string;
  tracos: Traco[];
  mudar: (fazer: (anterior: Traco[]) => Traco[]) => void;
  onAtivar?: () => void;
  children: ReactNode;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const [proporcao, setProporcao] = useState(0.6);
  // O traço em andamento vive no ref (pontos) e é espelhado em estado (rabisco) só para desenhar;
  // entra na lista de traços, e no histórico, uma vez só ao soltar.
  const [rabisco, setRabisco] = useState<number[] | null>(null);
  const pontos = useRef<number[] | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const observador = new ResizeObserver(([entrada]) => {
      const { width, height } = entrada!.contentRect;
      if (width > 0) setProporcao(height / width);
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  function local(evento: PointerEvent) {
    const r = caixa.current!.getBoundingClientRect();
    const fator = 1000 / r.width;
    return { x: arredondar((evento.clientX - r.left) * fator), y: arredondar((evento.clientY - r.top) * fator) };
  }

  function apagar(x: number, y: number) {
    mudar((anterior) => apagarPerto(anterior, x, y, 14) ?? anterior);
  }

  function aoBaixar(evento: PointerEvent<SVGSVGElement>) {
    if (!ativo) return;
    try {
      evento.currentTarget.setPointerCapture(evento.pointerId);
    } catch {
      // O ponteiro já soltou; segue sem captura.
    }
    const p = local(evento);
    if (ferramenta === "borracha") {
      pontos.current = [];
      apagar(p.x, p.y);
      return;
    }
    pontos.current = [p.x, p.y];
    setRabisco([p.x, p.y]);
  }

  function aoMover(evento: PointerEvent<SVGSVGElement>) {
    const lista = pontos.current;
    if (!lista) return;
    const p = local(evento);
    if (ferramenta === "borracha") {
      apagar(p.x, p.y);
      return;
    }
    const n = lista.length;
    // Ignora ponto a menos de 2 unidades do anterior e corta no limite de pontos por traço.
    if ((p.x - lista[n - 2]!) ** 2 + (p.y - lista[n - 1]!) ** 2 < 4 || n >= LIMITE_PONTOS_TRACO) return;
    lista.push(p.x, p.y);
    setRabisco([...lista]);
  }

  function aoSoltar() {
    const lista = pontos.current;
    pontos.current = null;
    setRabisco(null);
    if (!lista || ferramenta === "borracha" || lista.length < 2) return;
    mudar((anterior) => [...anterior, novoTraco(ferramenta, cor, lista)].slice(-LIMITE_TRACOS));
  }

  return (
    <div ref={caixa} className="area-desenho" onPointerDown={onAtivar} onFocusCapture={onAtivar}>
      {children}
      <svg
        className={ativo ? `camada-desenho ativa ${ferramenta}` : "camada-desenho"}
        viewBox={`0 0 1000 ${Math.max(1, Math.round(proporcao * 1000))}`}
        preserveAspectRatio="xMinYMin meet"
        aria-hidden="true"
        onPointerDown={aoBaixar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
      >
        <TracosSvg tracos={tracos} />
        {rabisco ? (
          <path
            d={caminhoTraco(rabisco)}
            stroke={cor}
            strokeWidth={larguraDe(ferramenta)}
            strokeOpacity={ferramenta === "marca" ? 0.35 : 1}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}
      </svg>
    </div>
  );
}
