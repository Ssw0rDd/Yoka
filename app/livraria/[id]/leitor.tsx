"use client";

import { ArrowLeft, ClipboardCheck, Minus, PenLine, Plus, ScrollText, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiLivraria, type DetalheLivraria } from "@/lib/cliente/livraria";
import type { EditalPublico } from "@/lib/livraria/publico";
import { MATERIAS } from "@/lib/vestibular/catalogo";
import { BarraDesenho, CORES_PAPEL, type Ferramenta } from "@/app/componentes/desenho";
import { Cartao } from "./cartao";
import { useRabiscos } from "./rabiscos";
import { VisorPdf, type AlvoPagina } from "./visor-pdf";
import css from "../livraria.module.css";

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5];

export function Leitor({ id, paginaInicial }: { id: string; paginaInicial: number }) {
  const [detalhe, setDetalhe] = useState<DetalheLivraria | null>(null);
  const [erro, setErro] = useState("");
  const [paginas, setPaginas] = useState(0);
  const [atual, setAtual] = useState(paginaInicial);
  const [zoom, setZoom] = useState(1);
  const [alvo, setAlvo] = useState<AlvoPagina | null>(paginaInicial > 1 ? { pagina: paginaInicial, n: 0 } : null);
  const [campo, setCampo] = useState(String(paginaInicial));
  const [gaveta, setGaveta] = useState(false);
  const [aviso, setAviso] = useState("");
  const [rabiscando, setRabiscando] = useState(false);
  const [ferramenta, setFerramenta] = useState<Ferramenta>("caneta");
  const [cor, setCor] = useState(CORES_PAPEL[1]!.valor);
  const rabiscos = useRabiscos(id, rabiscando);

  useEffect(() => {
    let vivo = true;
    apiLivraria.item(id)
      .then((dados) => vivo && setDetalhe(dados))
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir este item da Livraria.")));
    return () => {
      vivo = false;
    };
  }, [id]);

  useEffect(() => {
    if (!aviso) return;
    const tempo = window.setTimeout(() => setAviso(""), 5000);
    return () => window.clearTimeout(tempo);
  }, [aviso]);

  const irPara = useCallback((pagina: number) => {
    setAlvo((anterior) => ({ pagina, n: (anterior?.n ?? 0) + 1 }));
  }, []);
  const aoMudarPagina = useCallback((pagina: number) => {
    setAtual(pagina);
    setCampo(String(pagina));
  }, []);

  const mudarZoom = (passo: number) => {
    const indice = ZOOMS.findIndex((valor) => valor >= zoom - 0.001);
    setZoom(ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (indice < 0 ? 3 : indice) + passo))]!);
  };

  const item = detalhe?.item;
  const ehProva = item?.tipo === "prova";
  const temPainel = Boolean(detalhe && (detalhe.cartao || detalhe.edital));

  if (erro) {
    return (
      <main className={css.tela}>
        <div className={css.topo}>
          <Link href="/vestibular?s=livraria" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Voltar para a Livraria"><ArrowLeft size={18} aria-hidden="true" /></Link>
          <div className={css.titulo}><h1>Livraria</h1></div>
        </div>
        <div className={css.estado} role="alert"><p>{erro}</p><Link href="/vestibular?s=livraria" className="y-btn y-btn--primario y-btn--sm">Voltar para a Livraria</Link></div>
      </main>
    );
  }

  return (
    <main className={css.tela}>
      <div className={css.cabeca}>
        <header className={css.topo}>
          <Link href="/vestibular?s=livraria" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Voltar para a Livraria" title="Voltar para a Livraria">
            <ArrowLeft size={18} aria-hidden="true" />
          </Link>
          <div className={css.titulo}>
            <h1>{item?.titulo ?? "Livraria"}</h1>
            <span>
              {item ? (ehProva ? `${item.questoes} questões · prova original` : "Edital") : "Abrindo…"}
              {item ? (
                <>
                  {" · "}
                  <a href={apiLivraria.enderecoDoPdf(id)} target="_blank" rel="noopener noreferrer">Abrir o PDF original</a>
                </>
              ) : null}
              {item?.credito ? (
                <>
                  {" · "}
                  <a href={item.credito.url} target="_blank" rel="noopener noreferrer" title={item.credito.licenca ? `Publicada por ${item.credito.nome} (${item.credito.licenca})` : `Publicada por ${item.credito.nome}`}>
                    Fonte: {item.credito.nome}
                  </a>
                </>
              ) : null}
            </span>
          </div>
          <div className={css.controles}>
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Diminuir" title="Diminuir" disabled={zoom <= ZOOMS[0]!} onClick={() => mudarZoom(-1)}>
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className={css.zoom} aria-live="polite">{Math.round(zoom * 100)}%</span>
            <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Aumentar" title="Aumentar" disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => mudarZoom(1)}>
              <Plus size={16} aria-hidden="true" />
            </button>
            <form
              className={css.irPagina}
              onSubmit={(evento) => {
                evento.preventDefault();
                const pagina = Number(campo);
                if (Number.isInteger(pagina) && pagina >= 1 && pagina <= Math.max(1, paginas)) irPara(pagina);
                else setCampo(String(atual));
              }}
            >
              <label>
                <span className="sr-only">Página</span>
                <input inputMode="numeric" value={campo} onChange={(evento) => setCampo(evento.currentTarget.value.replace(/\D/g, "").slice(0, 3))} onBlur={() => setCampo(String(atual))} aria-label="Ir para a página" />
              </label>
              <span>de {paginas || "…"}</span>
            </form>
            <button
              type="button"
              className={`y-btn y-btn--sm ${rabiscando ? "y-btn--primario" : "y-btn--fantasma"} ${css.rabiscar}`}
              aria-pressed={rabiscando}
              aria-label="Rabiscar"
              title="Rabiscar na prova"
              onClick={() => setRabiscando((atual) => !atual)}
            >
              <PenLine size={16} aria-hidden="true" /> <span className={css.rabiscarTexto}>Rabiscar</span>
            </button>
          </div>
        </header>
        {rabiscando ? (
          <BarraDesenho
            ferramenta={ferramenta}
            setFerramenta={setFerramenta}
            cor={cor}
            setCor={setCor}
            cores={CORES_PAPEL}
            comMover
            onDesfazer={rabiscos.desfazer}
            onLimpar={rabiscos.limpar}
            podeDesfazer={rabiscos.podeDesfazer}
            podeLimpar={rabiscos.temRabisco}
            depois={
              <span className={css.rabiscoAjuda} data-erro={rabiscos.falhou} role="status">
                {rabiscos.falhou ? "Não salvou: rabisco demais para guardar neste navegador." : "Fica guardado neste navegador."}
              </span>
            }
          />
        ) : null}
      </div>

      <div className={css.corpo} data-sem-painel={!temPainel}>
        <VisorPdf
          url={apiLivraria.enderecoDoPdf(id)}
          zoom={zoom}
          alvo={alvo}
          aoCarregar={setPaginas}
          aoMudarPagina={aoMudarPagina}
          desenho={{ ativo: rabiscando && ferramenta !== "mover", ferramenta, cor, rabiscos: rabiscos.rabiscos, mudarPagina: rabiscos.mudarPagina }}
        />
        {detalhe && temPainel ? (
          <aside className={css.painel} data-aberto={gaveta} aria-label={ehProva ? "Cartão-resposta" : "O que o edital cobra"}>
            {detalhe.cartao ? (
              <Cartao
                id={id}
                cartao={detalhe.cartao}
                entregas={detalhe.entregas ?? []}
                ultima={detalhe.ultima ?? null}
                paginaAtual={atual}
                irPara={irPara}
                fechar={() => setGaveta(false)}
                avisar={setAviso}
              />
            ) : detalhe.edital ? (
              <Edital edital={detalhe.edital} fechar={() => setGaveta(false)} />
            ) : null}
          </aside>
        ) : null}
      </div>

      {temPainel && !gaveta ? (
        <button type="button" className={`y-btn y-btn--primario ${css.abrirCartao}`} onClick={() => setGaveta(true)}>
          {ehProva ? <ClipboardCheck size={17} aria-hidden="true" /> : <ScrollText size={17} aria-hidden="true" />}
          {ehProva ? "Cartão-resposta" : "O que cai"}
        </button>
      ) : null}
      <div className={css.avisos} role="status">
        {aviso ? <div className="y-aviso">{aviso}</div> : null}
      </div>
    </main>
  );
}

function Edital({ edital, fechar }: { edital: EditalPublico; fechar: () => void }) {
  return (
    <>
      <div className={css.painelTopo}>
        <div className={css.painelTitulo}>
          <h2><ScrollText size={17} aria-hidden="true" /> O que cai</h2>
          <button type="button" className={`y-btn y-btn--fantasma y-btn--icone y-btn--sm ${css.fecharGaveta}`} aria-label="Fechar" onClick={fechar}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <p className={css.ajuda}>Conteúdo programático lido do edital. A Yoka usa esta lista ao montar as suas provas deste vestibular.</p>
      </div>
      <div className={css.painelLista}>
        <div className={css.edital}>
          {!edital.temas.length && !edital.obras.length ? <p className={css.ajuda}>A equipe ainda não organizou o conteúdo deste edital. O PDF ao lado está completo.</p> : null}
          {edital.obras.length ? (
            <section>
              <h3>Obras de leitura obrigatória</h3>
              <ul>{edital.obras.map((obra) => <li key={obra}>{obra}</li>)}</ul>
            </section>
          ) : null}
          {edital.temas.map((grupo) => (
            <section key={grupo.materia}>
              <h3><span style={{ width: 8, height: 8, borderRadius: "50%", background: MATERIAS[grupo.materia].cor, display: "inline-block" }} aria-hidden="true" /> {grupo.nome}</h3>
              <ul>{grupo.temas.map((tema) => <li key={tema}>{tema}</li>)}</ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
