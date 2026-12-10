"use client";

import { CircleCheck, ClipboardList, Layers, Library, ScrollText, TrendingUp, Waypoints } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { IconeGoogle, Marca } from "../componentes/marca";
import { entrarGoogle } from "./acoes";
import { enderecoDoCodigo, LinkCodigoFonte } from "../componentes/codigo-fonte";
import { CenaEstudo } from "./cena";
import { FormularioConta, type Modo } from "./formulario";
import estilo from "./entrar.module.css";

const LADRILHOS = [
  { Icone: ScrollText, cor: "var(--c-resumo)", tinta: "#000", nome: "Resumo" },
  { Icone: Library, cor: "var(--c-fontes)", tinta: "#fff", nome: "Fontes" },
  { Icone: Waypoints, cor: "var(--c-mapa)", tinta: "#fff", nome: "Mapa" },
  { Icone: ClipboardList, cor: "var(--c-prova)", tinta: "#fff", nome: "Prova" },
  { Icone: Layers, cor: "var(--c-cartoes)", tinta: "#fff", nome: "Cartões" },
  { Icone: TrendingUp, cor: "var(--c-progresso)", tinta: "#fff", nome: "Progresso" },
];

export type Oferta = { perguntasDia: number; aPartirDe: string };

export function TelaEntrar({
  google,
  googleBloqueado = false,
  modoInicial = "entrar",
  recuperacao,
  oferta,
}: {
  google: boolean;
  googleBloqueado?: boolean;
  modoInicial?: Modo;
  recuperacao: boolean;
  oferta: Oferta;
}) {
  const [pausada, setPausada] = useState(false);
  const [modo, setModo] = useState<Modo>(modoInicial);
  const pausar = () => setPausada(true);
  const criando = modo === "criar";
  const vantagens = [
    "Tire qualquer dúvida, com a fonte citada.",
    "Simulado do dia, redação e provas do ENEM e vestibulares.",
    `Grátis para começar: ${oferta.perguntasDia} perguntas por dia.`,
  ];

  return (
    <main className={estilo.tela}>
      <section className={estilo.vitrine} aria-labelledby="entrar-chamada">
        <div className={estilo.vitrineTopo}>
          <Marca tamanho={36} animacao="entrada" />
        </div>
        <div className={estilo.vitrineMiolo}>
          <p className="y-kicker y-entra" style={{ "--i": 0 } as CSSProperties}>Tutor de IA para ENEM e vestibular</p>
          <h1 id="entrar-chamada" className={estilo.chamada}>
            Pergunte. A Yoka <span className={estilo.chamadaRoxo}>explica</span>.
          </h1>
          <p className={estilo.descricao}>
            Um tutor que pergunta o recorte quando a dúvida é ampla e transforma cada conversa em aula, prova e revisão.
          </p>
          <ul className={`${estilo.vantagens} y-entra`} style={{ "--i": 3 } as CSSProperties}>
            {vantagens.map((texto) => (
              <li key={texto}>
                <CircleCheck size={18} aria-hidden="true" />
                <span>{texto}</span>
              </li>
            ))}
          </ul>
          <div className={`${estilo.cenaCaixa} y-entra`} style={{ "--i": 4 } as CSSProperties}>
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
        <div className={estilo.cartao}>
          <header className={estilo.cartaoTopo}>
            <p className="y-kicker">Yoka · Estudo profundo</p>
            <h2 id="entrar-titulo" className={estilo.titulo}>{criando ? "Crie sua conta grátis" : "Acesse seu espaço de estudo"}</h2>
            <p className={estilo.subtitulo}>
              {criando
                ? `${oferta.perguntasDia} perguntas por dia sem pagar nada. Seus chats e provas ficam guardados.`
                : "Seus chats, provas e revisões ficam guardados aqui."}
            </p>
          </header>
          {google ? (
            <form action={entrarGoogle}>
              <button type="submit" className={estilo.google}>
                <IconeGoogle /> Continuar com Google
              </button>
            </form>
          ) : null}
          <FormularioConta google={google} modo={modo} aoTrocarModo={setModo} recuperacao={recuperacao} />
          {googleBloqueado ? <p className={estilo.privacidade}>Entrar com Google: em breve.</p> : null}
          <p className={estilo.oferta}>{`Grátis: ${oferta.perguntasDia} perguntas por dia · planos a partir de ${oferta.aPartirDe}`}</p>
          <p className={estilo.privacidade}>Seus chats ficam só na sua conta. Dá para apagar tudo nas configurações.</p>
          {enderecoDoCodigo() ? <p className={estilo.privacidade}><LinkCodigoFonte className={estilo.codigoFonte} /></p> : null}
        </div>
      </section>
    </main>
  );
}
