"use client";

import { Check, Copy } from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { lerInline, corDoFundo, lerMarkdown, type CorDestaque } from "@/lib/leitura/markdown";
import { svgComoImagem, tituloDoSvg } from "@/lib/tutor/artefato";
import { Pratica } from "./pratica";

// Fração e potência são desenhadas com spans; o leitor de tela ouve a versão por extenso ("3 dividido por 4").
function descricaoMatematica(texto: string): string {
  return lerInline(texto).map((parte) => {
    if (parte.tipo === "fracao") return `${descricaoMatematica(parte.num)} dividido por ${descricaoMatematica(parte.den)}`;
    if (parte.tipo === "potencia") return `${parte.base} elevado a ${parte.expoente}`;
    if (parte.tipo === "negrito" || parte.tipo === "italico" || parte.tipo === "cor") return descricaoMatematica(parte.texto);
    return parte.texto;
  }).join("");
}

// A cor nunca é o único sinal: alerta e acerto ganham um ícone na tela e uma palavra para o leitor de tela.
const SENTIDO: Record<CorDestaque, string | null> = {
  vermelho: "Atenção",
  verde: "Certo",
  azul: "Definição",
  amarelo: null,
  roxo: "Ideia-chave",
  rosa: "Atenção",
};

function Destaque({ cor, children }: { cor: CorDestaque; children: ReactNode }) {
  const sentido = SENTIDO[cor];
  return (
    <mark className={`destaque destaque-${cor}`}>
      {sentido ? <span className="sr-only">{sentido}: </span> : null}
      {children}
    </mark>
  );
}

// O SVG da IA só entra como <img src="data:...">: ali o navegador não roda script nem busca rede.
function DesenhoDaAula({ svg, chegando }: { svg: string; chegando: boolean }) {
  if (chegando) {
    return (
      <figure className="desenho-aula desenho-chegando" aria-busy="true">
        <span className="desenho-lapis" aria-hidden="true" />
        <figcaption>Desenhando…</figcaption>
      </figure>
    );
  }
  const src = svgComoImagem(svg);
  if (!src) return null;
  const titulo = tituloDoSvg(svg);
  return (
    <figure className="desenho-aula">
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL isolada; next/image não serve SVG inline. */}
      <img src={src} alt={titulo || "Desenho que acompanha a explicação"} loading="lazy" decoding="async" />
      {titulo ? <figcaption>{titulo}</figcaption> : null}
    </figure>
  );
}

function inline(texto: string, base: string): ReactNode[] {
  return lerInline(texto).map((parte, indice) => {
    const chave = `${base}-${indice}`;
    if (parte.tipo === "cor") return <Destaque key={chave} cor={parte.cor}>{inline(parte.texto, chave)}</Destaque>;
    if (parte.tipo === "fracao") {
      return (
        <span key={chave} className="fracao" role="math" aria-label={`${descricaoMatematica(parte.num)} dividido por ${descricaoMatematica(parte.den)}`}>
          <span className="fracao-num" aria-hidden="true">{inline(parte.num, `${chave}-n`)}</span>
          <span className="fracao-den" aria-hidden="true">{inline(parte.den, `${chave}-d`)}</span>
        </span>
      );
    }
    if (parte.tipo === "potencia") {
      return <span key={chave} className="potencia" role="math" aria-label={`${parte.base} elevado a ${parte.expoente}`}><span aria-hidden="true">{parte.base}</span><sup aria-hidden="true">{parte.expoente}</sup></span>;
    }
    if (parte.tipo === "negrito") return <strong key={chave}>{inline(parte.texto, chave)}</strong>;
    if (parte.tipo === "codigo") return <code key={chave}>{parte.texto}</code>;
    if (parte.tipo === "italico") return <em key={chave}>{inline(parte.texto, chave)}</em>;
    return <Fragment key={chave}>{parte.texto}</Fragment>;
  });
}

export function TextoInline({ texto }: { texto: string }) {
  return <>{inline(texto, "cartao")}</>;
}

function Fundo({ texto, cor }: { texto: string; cor: "roxo" | "rosa" | "branco" | "amarelo" }) {
  return (
    <aside className={`fundo fundo-${cor}`}>
      {texto.split("\n").map((linha, indice) => (
        <p key={indice}>{inline(linha, `f${indice}`)}</p>
      ))}
    </aside>
  );
}

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <button
      type="button"
      className="conta-copiar"
      onClick={() => {
        void navigator.clipboard?.writeText(texto).then(() => {
          setCopiado(true);
          window.setTimeout(() => setCopiado(false), 1600);
        });
      }}
    >
      {copiado ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {copiado ? "Copiado" : rotulo}
    </button>
  );
}

function FolhaConta({ texto }: { texto: string }) {
  return (
    <figure className="conta">
      <figcaption>
        <span>Conta</span>
        <Copiar texto={texto} rotulo="Copiar" />
      </figcaption>
      <pre>{texto.split("\n").map((linha, indice) => <Fragment key={indice}>{indice > 0 ? "\n" : null}{inline(linha, `conta-${indice}`)}</Fragment>)}</pre>
    </figure>
  );
}

function linhasRicas(texto: string, base: string): ReactNode {
  return texto.split("\n").map((linha, indice) => (
    <Fragment key={indice}>
      {indice > 0 ? <br /> : null}
      {inline(linha, `${base}-${indice}`)}
    </Fragment>
  ));
}

// Markdown próprio da Yoka, sem dangerouslySetInnerHTML: tudo vira elemento React.
// Blocos de código com linguagem especial (desenho, pratica, conta, cores de fundo) viram componentes.
// Bloco ainda aberto no streaming mostra um marcador de espera em vez do conteúdo pela metade.
export function TextoRico({ texto, className }: { texto: string; className?: string }) {
  return (
    <div className={className ? `texto-rico ${className}` : "texto-rico"}>
      {lerMarkdown(texto).map((bloco, i) => {
        if (bloco.tipo === "codigo" && bloco.linguagem.toLowerCase() === "desenho") {
          return <DesenhoDaAula key={i} svg={bloco.texto} chegando={bloco.aberto === true} />;
        }
        if (bloco.tipo === "pratica") {
          return (
            <Pratica
              key={i}
              chave={bloco.pergunta}
              pergunta={inline(bloco.pergunta, `pr${i}`)}
              resposta={bloco.resposta}
              dica={bloco.dica ? linhasRicas(bloco.dica, `prd${i}`) : undefined}
              explicacao={bloco.explicacao ? linhasRicas(bloco.explicacao, `pre${i}`) : undefined}
            />
          );
        }
        // Bloco "pratica" que ainda veio como código: a cerca não fechou no streaming (ou não deu para ler o exercício).
        if (bloco.tipo === "codigo" && bloco.linguagem === "pratica") {
          return (
            <div key={i} className="pratica pratica-chegando" aria-busy="true">
              <span className="pratica-kicker">Preparando um exercício para você…</span>
            </div>
          );
        }
        if (bloco.tipo === "codigo" && bloco.linguagem === "conta") return <FolhaConta key={i} texto={bloco.texto} />;
        if (bloco.tipo === "codigo" && corDoFundo(bloco.linguagem)) {
          return <Fundo key={i} texto={bloco.texto} cor={corDoFundo(bloco.linguagem)!} />;
        }
        if (bloco.tipo === "codigo") {
          return (
            <pre key={i}>
              {bloco.linguagem ? <span className="codigo-lingua">{bloco.linguagem}</span> : null}
              <code>{bloco.texto}</code>
            </pre>
          );
        }
        if (bloco.tipo === "h") return <h3 key={i}>{inline(bloco.texto, `h${i}`)}</h3>;
        if (bloco.tipo === "ul" || bloco.tipo === "ol") {
          const itens = bloco.itens.map((item, j) => <li key={j}>{inline(item, `l${i}-${j}`)}</li>);
          return bloco.tipo === "ul" ? <ul key={i}>{itens}</ul> : <ol key={i}>{itens}</ol>;
        }
        return (
          <p key={i}>
            {bloco.linhas.map((linha, j) => (
              <Fragment key={j}>
                {j > 0 ? <br /> : null}
                {inline(linha, `p${i}-${j}`)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
