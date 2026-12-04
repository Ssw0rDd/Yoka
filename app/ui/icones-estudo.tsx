import type { Ferramenta } from "./ferramentas";

// Ícones próprios das ferramentas de estudo. Cada parte tem classe para animar (globals.css, bloco .ie):
// a animação roda ao passar o mouse no botão que contém o ícone, e uma vez quando ele fica ativo.
const TRACO = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Partes({ ferramenta }: { ferramenta: Ferramenta }) {
  switch (ferramenta) {
    case "resumo":
      return (
        <>
          <g className="ie-folha">
            <path d="M6 3h9l4 4v14H6z" />
            <path d="M15 3v4h4" />
          </g>
          <path className="ie-linha" pathLength={1} d="M9 11h7" />
          <path className="ie-linha" pathLength={1} d="M9 14h7" />
          <path className="ie-linha" pathLength={1} d="M9 17h4" />
        </>
      );
    case "fontes":
      return (
        <>
          <rect x="4" y="6" width="4" height="14" rx="1" />
          <rect className="ie-livro-puxa" x="9.5" y="3" width="4" height="17" rx="1" />
          <g className="ie-livro-tomba">
            <rect x="15" y="6" width="4" height="14" rx="1" transform="rotate(14 17 20)" />
          </g>
          <path d="M3 21h18" />
        </>
      );
    case "mapa":
      return (
        <>
          <path className="ie-traco" pathLength={1} d="M7.2 6.4l9.6 2" />
          <path className="ie-traco" pathLength={1} d="M17.4 10.9l-6.5 5.5" />
          <path className="ie-traco" pathLength={1} d="M5.7 8.2l2.6 7.6" />
          <circle className="ie-no" cx="5" cy="6" r="2.2" />
          <circle className="ie-no" cx="19" cy="9" r="2.2" />
          <circle className="ie-no" cx="9" cy="18" r="2.2" />
        </>
      );
    case "prova":
      return (
        <>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <rect className="ie-clipe" x="9" y="2" width="6" height="4" rx="1" />
          <path className="ie-check" pathLength={1} d="M8.5 13.5l2.5 2.5 4.5-5" />
        </>
      );
    case "cartoes":
      return (
        <>
          <path className="ie-carta-tras" d="M8 6V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-2" />
          <rect className="ie-carta-frente" x="4" y="6" width="12" height="15" rx="2" />
        </>
      );
    case "progresso":
      return (
        <>
          <path d="M4 4v16h16" />
          <path className="ie-tendencia" pathLength={1} d="M7.5 15.5l3.5-4 3 3 5-6.5" />
          <path className="ie-seta" d="M15.5 8h3.5v3.5" />
        </>
      );
    case "desafio":
      return (
        <>
          <g className="ie-taca">
            <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
            <path d="M8 6H5.5a2.5 2.5 0 0 0 2.6 4.2" />
            <path d="M16 6h2.5a2.5 2.5 0 0 1-2.6 4.2" />
            <path d="M12 13v4" />
            <path d="M8.5 20.5h7M10 17h4v3.5h-4z" />
          </g>
          <path className="ie-estrela" d="M20.5 1l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7z" fill="currentColor" stroke="none" />
        </>
      );
  }
}

export function IconeEstudo({ ferramenta, tamanho = 18, ativo = false }: { ferramenta: Ferramenta; tamanho?: number; ativo?: boolean }) {
  return (
    <svg
      className="ie"
      data-ferramenta={ferramenta}
      data-ativo={ativo}
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...TRACO}
    >
      <Partes ferramenta={ferramenta} />
    </svg>
  );
}
