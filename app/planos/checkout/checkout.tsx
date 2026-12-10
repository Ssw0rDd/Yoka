"use client";

import { ArrowLeft, Check, CircleAlert, CircleCheck, Copy, QrCode, RefreshCw, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { json, mensagemDe, pedir } from "@/lib/cliente/api";
import { diaEmSaoPauloTexto, publicarPausa } from "@/lib/identidade/pausa";
import type { DadosPlanos } from "@/lib/planos/dados";
import { useAvisos } from "../../ui/avisos";
import { prefereMenosMovimento } from "../../ui/movimento";
import { TelaBloqueio } from "../../tela-bloqueio";
import { usePausa } from "../../usar-pausa";
import estilo from "./checkout.module.css";

export type PixAberto = {
  id: string;
  plano: string;
  valorCentavos: number;
  criadoEm: string;
  copiaECola: string;
  qrCode: string;
};

type Fase = "resumo" | "gerando" | "pix" | "pago" | "expirado" | "falhou";

const INTERVALO_MS = 4_000;
const CONFERE_NA_ZPAY_A_CADA = 8;

const reais = (centavos: number) => (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

async function lerJson<T>(resposta: Response): Promise<(T & { error?: { message?: string } }) | null> {
  return (await resposta.json().catch(() => null)) as (T & { error?: { message?: string } }) | null;
}

export function Checkout({ plano, liberacao, inicial = null }: { plano: string; liberacao: number; inicial?: DadosPlanos | null }) {
  const [dados, setDados] = useState<DadosPlanos | null>(inicial);
  const [erro, setErro] = useState("");
  const [fase, setFase] = useState<Fase>("resumo");
  const [pix, setPix] = useState<PixAberto | null>(null);
  const [copiado, setCopiado] = useState(false);
  const [conferindo, setConferindo] = useState(false);
  const [ainda, setAinda] = useState(false);
  const trava = useRef(false);
  const pago = useRef(false);
  const codigo = useRef<HTMLElement>(null);
  const secaoPagamento = useRef<HTMLElement>(null);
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
        publicarPausa(corpo);
        setErro(corpo?.error?.message || "Não consegui carregar o pedido.");
        return;
      }
      setDados(corpo);
      setErro("");
    } catch {
      setErro("Sem conexão com o servidor. Confira a internet e tente de novo.");
    }
  }, []);

  useEffect(() => {
    if (inicial) return;
    const t = window.setTimeout(() => void carregar(), 0);
    return () => window.clearTimeout(t);
  }, [carregar, inicial]);

  useEffect(() => {
    if (fase !== "pix" || !window.matchMedia?.("(max-width: 859px)").matches) return;
    secaoPagamento.current?.scrollIntoView({ behavior: prefereMenosMovimento() ? "auto" : "smooth", block: "start" });
  }, [fase]);

  const aplicar = useCallback((status: unknown) => {
    if (status === "paid") {
      if (!pago.current) {
        pago.current = true;
        avisar("Pagamento confirmado. Seu plano já mudou.", "ok");
        void carregar();
      }
      setFase("pago");
      return true;
    }
    if (status === "expired" || status === "failed") {
      setFase(status === "expired" ? "expirado" : "falhou");
      return true;
    }
    return false;
  }, [avisar, carregar]);

  async function gerar() {
    if (trava.current) return;
    trava.current = true;
    setErro("");
    setAinda(false);
    setFase("gerando");
    try {
      const corpo = await pedir<PixAberto | null>("/api/planos/checkout", json("POST", { plano }));
      if (!corpo?.id || !corpo.copiaECola) throw new Error("Pix sem código");
      setPix(corpo);
      setFase("pix");
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui gerar o Pix. Nada foi cobrado."));
      setFase("resumo");
    } finally {
      trava.current = false;
    }
  }

  const conferir = useCallback(async (id: string, manual: boolean) => {
    if (manual) {
      setConferindo(true);
      setErro("");
      setAinda(false);
    }
    try {
      const resposta = await fetch("/api/planos/conciliacao", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ checkoutId: id }),
      });
      const corpo = await lerJson<{ status?: string }>(resposta);
      if (!resposta.ok) {
        if (manual) setErro(corpo?.error?.message || "Não consegui conferir o pagamento.");
        return;
      }
      if (!aplicar(corpo?.status) && manual) setAinda(true);
    } catch {
      if (manual) setErro("Sem conexão com o servidor. Confira a internet e tente de novo.");
    } finally {
      if (manual) setConferindo(false);
    }
  }, [aplicar]);

  const pixId = pix?.id ?? "";
  useEffect(() => {
    if (fase !== "pix" || !pixId) return;
    let rodada = 0;
    let ativo = true;
    const timer = window.setInterval(async () => {
      if (document.visibilityState === "hidden") return;
      rodada += 1;
      if (rodada % CONFERE_NA_ZPAY_A_CADA === 0) {
        await conferir(pixId, false);
        return;
      }
      try {
        const resposta = await fetch(`/api/planos/checkout?id=${encodeURIComponent(pixId)}`, { cache: "no-store" });
        const corpo = await lerJson<{ status?: string }>(resposta);
        if (ativo && resposta.ok) aplicar(corpo?.status);
      } catch {
      }
    }, INTERVALO_MS);
    return () => {
      ativo = false;
      window.clearInterval(timer);
    };
  }, [fase, pixId, aplicar, conferir]);

  async function copiar() {
    if (!pix) return;
    try {
      await navigator.clipboard.writeText(pix.copiaECola);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2_000);
    } catch {
      const alvo = codigo.current;
      if (alvo) window.getSelection()?.selectAllChildren(alvo);
      setErro("Não consegui copiar sozinho. O código está selecionado: copie com Ctrl+C.");
    }
  }

  if (pausa) return <TelaBloqueio motivo={pausa.motivo} ate={pausa.ate} />;

  const opcao = dados?.opcoes.find((item) => item.id === plano) ?? null;
  const total = pix?.valorCentavos ?? opcao?.precoFinal ?? 0;
  const jaEhSeu = Boolean(dados && dados.atual === plano && fase !== "pago");
  const anuncio =
    fase === "pago" && opcao ? `Pagamento confirmado. Seu plano ${opcao.nome} já está ativo.`
      : fase === "expirado" ? "Esse Pix expirou. Nada foi cobrado."
        : fase === "falhou" ? "Esse Pix não foi aceito."
          : "";

  return (
    <main className={estilo.pagina}>
      <nav>
        <Link href="/planos" className="y-btn y-btn--fantasma y-btn--sm">
          <ArrowLeft size={16} aria-hidden="true" /> Voltar aos planos
        </Link>
      </nav>

      <header className={estilo.topo}>
        <p className="y-kicker y-entra">Checkout</p>
        <h1 className="y-entra" style={{ "--i": 1 } as CSSProperties}>Pague com Pix.</h1>
        <p className="y-entra" style={{ "--i": 2 } as CSSProperties}>
          Sem sair da Yoka. O plano muda sozinho assim que o pagamento cai.
        </p>
      </header>

      {erro ? (
        <p className="y-alerta" data-nivel="erro" role="alert">
          <CircleAlert size={18} aria-hidden="true" />
          <span>{erro}</span>
        </p>
      ) : null}

      {!opcao ? (
        dados ? (
          <p className="y-alerta" role="alert">
            <CircleAlert size={18} aria-hidden="true" />
            <span>Esse plano não está à venda agora.</span>
          </p>
        ) : erro ? (
          <button type="button" className="y-btn" onClick={() => void carregar()}>
            <RefreshCw size={15} aria-hidden="true" /> Tentar de novo
          </button>
        ) : (
          <div className={estilo.grade} aria-hidden="true">
            <div className={`${estilo.esqueleto} y-esqueleto`} />
            <div className={`${estilo.esqueleto} y-esqueleto`} />
          </div>
        )
      ) : (
        <div className={estilo.grade}>
          <section className={`${estilo.pedido} y-entra-escala`} data-plano={plano} aria-labelledby="pedido-titulo">
            <p className="y-kicker">Seu pedido</p>
            <h2 id="pedido-titulo" className={estilo.pedidoNome}>
              <span className={estilo.ponto} aria-hidden="true" /> Yoka {opcao.nome}
            </h2>
            <p className={estilo.pedidoResumo}>{opcao.resumo}</p>
            <ul className={estilo.inclui}>
              {opcao.inclui.map((item) => (
                <li key={item}>
                  <Check size={14} aria-hidden="true" /> {item}
                </li>
              ))}
            </ul>
            <dl className={estilo.conta}>
              <div>
                <dt>30 dias de {opcao.nome}</dt>
                <dd>{reais(opcao.precoCentavos)}</dd>
              </div>
              {opcao.precoCentavos > total ? (
                <div data-tipo="desconto">
                  <dt>Desconto</dt>
                  <dd>−{reais(opcao.precoCentavos - total)}</dd>
                </div>
              ) : null}
              <div data-tipo="total">
                <dt>Total</dt>
                <dd>{reais(total)}</dd>
              </div>
            </dl>
            <p className={estilo.nota}>
              <ShieldCheck size={15} aria-hidden="true" /> Pagamento único. Sem renovação automática.
            </p>
          </section>

          <section
            ref={secaoPagamento}
            className={`${estilo.pagamento} y-entra-escala`}
            style={{ "--i": 1 } as CSSProperties}
            aria-labelledby="pagamento-titulo"
            data-fase={fase}
          >
            <p className="sr-only" role="status">{anuncio}</p>
            {fase === "pago" ? (
              <div className={estilo.final}>
                <span className={estilo.finalIcone} data-tipo="pago" aria-hidden="true"><CircleCheck size={34} /></span>
                <h2 id="pagamento-titulo">Pagamento confirmado</h2>
                <p>
                  Seu plano {opcao.nome} já está ativo
                  {dados?.atual === plano && dados.ate ? ` até ${diaEmSaoPauloTexto(dados.ate)}` : ""}.
                </p>
                <Link href="/" className="y-btn y-btn--primario y-btn--lg y-btn--bloco">Voltar ao estudo</Link>
              </div>
            ) : fase === "expirado" || fase === "falhou" ? (
              <div className={estilo.final}>
                <span className={estilo.finalIcone} aria-hidden="true"><CircleAlert size={34} /></span>
                <h2 id="pagamento-titulo">{fase === "expirado" ? "Esse Pix expirou" : "Esse Pix não foi aceito"}</h2>
                <p>Nada foi cobrado. Gere um novo código para tentar de novo.</p>
                <button type="button" className="y-btn y-btn--primario y-btn--lg y-btn--bloco" onClick={() => void gerar()}>
                  Gerar outro Pix
                </button>
              </div>
            ) : fase === "pix" && pix ? (
              <>
                <h2 id="pagamento-titulo" className={estilo.pagamentoTitulo}>Escaneie ou copie o código</h2>
                <div className={estilo.qr}>
                  {pix.qrCode ? (
                    <Image src={pix.qrCode} alt={`QR code do Pix de ${reais(pix.valorCentavos)}`} width={220} height={220} unoptimized />
                  ) : (
                    <span className={estilo.semQr}>
                      <QrCode size={40} aria-hidden="true" />
                      Use o código copia e cola abaixo.
                    </span>
                  )}
                </div>
                <ol className={estilo.passos}>
                  <li>Abra o app do seu banco e entre em Pix.</li>
                  <li>Escolha ler QR code ou Pix copia e cola.</li>
                  <li>Confira {reais(pix.valorCentavos)} e confirme.</li>
                </ol>
                <div className={estilo.copia}>
                  <span className="y-rotulo">Pix copia e cola</span>
                  <code ref={codigo} className={estilo.codigo}>{pix.copiaECola}</code>
                  <button type="button" className="y-btn y-btn--bloco" onClick={() => void copiar()} data-copiado={copiado}>
                    {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                    {copiado ? "Código copiado" : "Copiar código"}
                  </button>
                </div>
                <div className={estilo.espera}>
                  <p role="status" aria-live="polite">
                    <span className="y-girador" aria-hidden="true" />
                    {ainda ? "Ainda não caiu. Pode levar alguns segundos." : "Esperando o pagamento…"}
                  </p>
                  <button
                    type="button"
                    className="y-btn y-btn--fantasma y-btn--sm"
                    disabled={conferindo}
                    data-carregando={conferindo}
                    onClick={() => void conferir(pix.id, true)}
                  >
                    Já paguei
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 id="pagamento-titulo" className={estilo.pagamentoTitulo}>Forma de pagamento</h2>
                <div className={estilo.metodo}>
                  <span className={estilo.metodoIcone} aria-hidden="true"><QrCode size={20} /></span>
                  <span>
                    <strong>Pix</strong>
                    <span>Cai na hora, de qualquer banco.</span>
                  </span>
                  <Check size={18} aria-hidden="true" className={estilo.metodoMarca} />
                </div>
                {jaEhSeu ? (
                  <p className={estilo.aviso}>Esse já é o seu plano. Ele vale até o fim do período que você pagou.</p>
                ) : (
                  <button
                    type="button"
                    className="y-btn y-btn--primario y-btn--lg y-btn--bloco"
                    disabled={fase === "gerando"}
                    data-carregando={fase === "gerando"}
                    onClick={() => void gerar()}
                  >
                    Gerar Pix de {reais(total)}
                  </button>
                )}
                <p className={estilo.miudo}>O código vale por alguns minutos. Se expirar, é só gerar outro.</p>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
