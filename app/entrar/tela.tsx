"use client";

import { ClipboardList, Layers, Library, ScrollText, TrendingUp, Trophy, Waypoints } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { IconeGoogle, Marca } from "../componentes/marca";
import { entrarGoogle } from "./acoes";
import { enderecoDoCodigo, LinkCodigoFonte } from "../componentes/codigo-fonte";
import { CenaEstudo } from "./cena";
import { FormularioConta } from "./formulario";
import estilo from "./entrar.module.css";

const LADRILHOS = [
  { Icone: ScrollText, cor: "var(--c-resumo)", tinta: "#000", nome: "Resumo" },
  { Icone: Library, cor: "var(--c-fontes)", tinta: "#fff", nome: "Fontes" },
  { Icone: Waypoints, cor: "var(--c-mapa)", tinta: "#fff", nome: "Mapa" },
  { Icone: ClipboardList, cor: "var(--c-prova)", tinta: "#fff", nome: "Prova" },
  { Icone: Layers, cor: "var(--c-cartoes)", tinta: "#fff", nome: "Cartões" },
  { Icone: TrendingUp, cor: "var(--c-progresso)", tinta: "#fff", nome: "Progresso" },
  { Icone: Trophy, cor: "var(--c-desafio)", tinta: "#fff", nome: "Desafio" },
];

// Login: vitrine animada à esquerda, cartão de entrada à direita. Foco ou mouse no cartão pausa a cena (de vez).
export function TelaEntrar({ google, googleBloqueado = false }: { google: boolean; googleBloqueado?: boolean }) {
  const [pausada, setPausada] = useState(false);
  const pausar = () => setPausada(true);

  return (
    <main className={estilo.tela}>
      <section className={estilo.vitrine} aria-labelledby="entrar-chamada">
        <div className={estilo.vitrineTopo}>
          <Marca tamanho={36} animacao="entrada" />
        </div>
        <div className={estilo.vitrineMiolo}>
          <p className="y-kicker y-entra" style={{ "--i": 0 } as CSSProperties}>Pergunte · Entenda · Pratique</p>
          <h1 id="entrar-chamada" className={`${estilo.chamada} y-entra`} style={{ "--i": 1 } as CSSProperties}>
            Pergunte. A Yoka <span className={estilo.chamadaRoxo}>explica</span>.
          </h1>
          <p className={`${estilo.descricao} y-entra`} style={{ "--i": 2 } as CSSProperties}>
            Um tutor que pergunta antes de explicar e transforma cada dúvida em aula, prova e revisão.
          </p>
          <div className="y-entra" style={{ "--i": 3 } as CSSProperties}>
            <CenaEstudo pausada={pausada} />
          </div>
          <ul className={estilo.ladrilhos} aria-label="Ferramentas de estudo">
            {LADRILHOS.map(({ Icone, cor, tinta, nome }, indice) => (
              <li key={nome} className="y-entra-escala" style={{ "--i": indice + 5 } as CSSProperties}>
                <span className={estilo.ladrilho} style={{ background: cor, color: tinta }} aria-hidden="true">
                  <Icone size={16} />
                </span>
                <span>{nome}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section
        className={estilo.lado}
        aria-labelledby="entrar-titulo"
        onFocusCapture={pausar}
        onPointerEnter={pausar}
      >
        <div className={`${estilo.cartao} y-entra`} style={{ "--i": 1 } as CSSProperties}>
          <div className={estilo.marcaCelular}><Marca tamanho={32} /></div>
          <header className={estilo.cartaoTopo}>
            <p className="y-kicker">Yoka · Estudo profundo</p>
            <h2 id="entrar-titulo" className={estilo.titulo}>Acesse seu espaço de estudo</h2>
            <p className={estilo.subtitulo}>Seus chats, provas e revisões ficam guardados aqui.</p>
          </header>
          {google ? (
            <form action={entrarGoogle}>
              <button type="submit" className={estilo.google}>
                <IconeGoogle /> Continuar com Google
              </button>
            </form>
          ) : googleBloqueado ? (
            <button type="button" className={estilo.google} disabled title="Login com Google ainda não está liberado">
              <IconeGoogle /> Google em breve
            </button>
          ) : null}
          <FormularioConta google={google || googleBloqueado} />
          <p className={estilo.privacidade}>Seus chats ficam só na sua conta. Dá para apagar tudo nas configurações.</p>
          {enderecoDoCodigo() ? <p className={estilo.privacidade}><LinkCodigoFonte className={estilo.codigoFonte} /></p> : null}
        </div>
      </section>
    </main>
  );
}
