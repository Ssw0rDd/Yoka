"use client";

import {
  AudioLines,
  Bell,
  Camera,
  Check,
  CircleAlert,
  Crown,
  LogOut,
  Mail,
  Moon,
  Palette,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, type CSSProperties, type ReactNode } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import { apagarPerguntaDaPausaNoNavegador } from "@/lib/cliente/pergunta-pausa";
import type { Letra, Perfil, Tema } from "@/lib/diario/perfil";
import { exclusaoConfirmada, PALAVRA_EXCLUSAO } from "@/lib/identidade/exclusao";
import { DIAS, rotuloDoDia, type Dia } from "@/lib/rotina/dias";
import type { Tom } from "@/lib/tutor/tom";
import { apagarRascunhos } from "../componentes/rascunho-prova";
import { sair } from "../entrar/acoes";
import { useAvisos } from "../ui/avisos";
import { Interruptor } from "../ui/interruptor";
import { Modal } from "../ui/modal";
import { Segmento } from "../ui/segmento";
import type { ConfiguracaoProps } from "./contrato";
import estilo from "./configuracao.module.css";

export type Secao = "perfil" | "aparencia" | "tutor" | "voz" | "rotina" | "conta";

export const SECOES: { id: Secao; rotulo: string; descricao: string; Icone: LucideIcon }[] = [
  { id: "perfil", rotulo: "Você", descricao: "Nome e foto", Icone: UserRound },
  { id: "aparencia", rotulo: "Aparência", descricao: "Tema e letra", Icone: Palette },
  { id: "tutor", rotulo: "Tutor", descricao: "Jeito de explicar", Icone: Sparkles },
  { id: "voz", rotulo: "Voz", descricao: "Ouvir e falar", Icone: AudioLines },
  { id: "rotina", rotulo: "Rotina", descricao: "Dias de estudo", Icone: Bell },
  { id: "conta", rotulo: "Conta", descricao: "Plano e dados", Icone: Mail },
];

export const TONS_ROTULO: { id: Tom; rotulo: string; exemplo: string }[] = [
  { id: "padrao", rotulo: "Padrão", exemplo: "Explica com calma, na forma que a leitura pede." },
  { id: "resumido", rotulo: "Resumido", exemplo: "Vai direto ao ponto, em poucas linhas." },
  { id: "emoji", rotulo: "Com emoji", exemplo: "Marca a ideia com um ou dois emojis. 🌱" },
  { id: "sarcastico", rotulo: "Sarcástico", exemplo: "Seco e irônico, sem humilhar." },
  { id: "serio", rotulo: "Sério", exemplo: "Formal e direto, sem piada." },
];

const TETO_FOTO = 1_500_000;

class ErroImagem extends Error {}

async function reduzirFoto(arquivo: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    throw new ErroImagem("Não consegui abrir essa imagem. Use JPEG, PNG ou WebP.");
  }
  const tela = document.createElement("canvas");
  try {
    const escala = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height));
    const largura = Math.max(1, Math.round(bitmap.width * escala));
    const altura = Math.max(1, Math.round(bitmap.height * escala));
    tela.width = largura;
    tela.height = altura;
    const contexto = tela.getContext("2d");
    if (!contexto) throw new ErroImagem("Não consegui preparar a foto neste navegador.");
    contexto.fillStyle = "#fff";
    contexto.fillRect(0, 0, largura, altura);
    contexto.drawImage(bitmap, 0, 0, largura, altura);
  } finally {
    bitmap.close();
  }
  const blob = await new Promise<Blob | null>((resolver) => tela.toBlob(resolver, "image/jpeg", 0.85));
  if (!blob) throw new ErroImagem("Não consegui reduzir a foto.");
  return blob;
}

function aplicarNaPagina(perfil: Pick<Perfil, "tema" | "letra">) {
  document.documentElement.dataset.tema = perfil.tema;
  document.documentElement.dataset.letra = perfil.letra;
}

function Bloco({ titulo, descricao, children }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className={estilo.bloco}>
      <header>
        <h3>{titulo}</h3>
        {descricao ? <p>{descricao}</p> : null}
      </header>
      {children}
    </section>
  );
}

function Conteudo({ perfil, plano, usuario, smtpConfigurado, aoSalvar }: Omit<ConfiguracaoProps, "aberta" | "fechar">) {
  const avisar = useAvisos();
  const [secao, setSecao] = useState<Secao>("perfil");
  const [atual, setAtual] = useState<Perfil>(perfil);
  const [salvando, setSalvando] = useState<string>("");
  const [nome, setNome] = useState(perfil.nome || usuario.nome);
  const [jeito, setJeito] = useState(perfil.jeito);
  const [rotinaTexto, setRotinaTexto] = useState(perfil.rotinaTexto);
  const [fotoVersao, setFotoVersao] = useState(0);
  const [confirmacao, setConfirmacao] = useState("");
  const [apagando, setApagando] = useState(false);
  const [erroConta, setErroConta] = useState("");
  const arquivoFoto = useRef<HTMLInputElement>(null);

  async function salvar(parcial: Partial<Perfil>, chave: string, mensagem = "Preferência salva.") {
    const anterior = atual;
    setSalvando(chave);
    setAtual((valor) => ({ ...valor, ...parcial }));
    if (parcial.tema || parcial.letra) aplicarNaPagina({ ...anterior, ...parcial });
    try {
      const { perfil: confirmado } = await api.salvarPerfil(parcial);
      setAtual(confirmado);
      aplicarNaPagina(confirmado);
      aoSalvar(confirmado);
      avisar(mensagem, "ok");
      return true;
    } catch (falha) {
      setAtual(anterior);
      aplicarNaPagina(anterior);
      avisar(mensagemDe(falha, "Não consegui guardar. Tente de novo."), "erro");
      return false;
    } finally {
      setSalvando("");
    }
  }

  async function escolherFoto(arquivo: File | undefined) {
    if (!arquivo) return;
    setSalvando("foto");
    try {
      const blob = await reduzirFoto(arquivo);
      if (blob.size > TETO_FOTO) throw new ErroImagem("A foto passou de 1,5 MB mesmo reduzida.");
      const { perfil: confirmado } = await api.enviarFoto(blob);
      setAtual(confirmado);
      setFotoVersao((valor) => valor + 1);
      aoSalvar(confirmado);
      avisar("Foto nova guardada.", "ok");
    } catch (falha) {
      avisar(falha instanceof ErroImagem ? falha.message : mensagemDe(falha, "Não guardei a foto."), "erro");
    } finally {
      setSalvando("");
      if (arquivoFoto.current) arquivoFoto.current.value = "";
    }
  }

  async function apagarConta() {
    if (!exclusaoConfirmada(confirmacao)) return;
    setApagando(true);
    setErroConta("");
    try {
      await api.excluirConta();
      try {
        apagarRascunhos();
        apagarPerguntaDaPausaNoNavegador();
      } catch { }
      window.location.replace(new URL("/entrar", window.location.origin).href);
    } catch (falha) {
      setErroConta(mensagemDe(falha, "Não consegui apagar a conta. Tente de novo."));
      setApagando(false);
    }
  }

  const inicial = (nome || usuario.nome || "?").trim().charAt(0).toUpperCase() || "?";
  const emailLiberado = plano.emailSemanal && smtpConfigurado;

  return (
    <div className={estilo.layout}>
      <nav className={estilo.menu} aria-label="Seções das preferências">
        {SECOES.map(({ id, rotulo, descricao, Icone }, indice) => (
          <button
            key={id}
            type="button"
            className={estilo.item}
            aria-current={secao === id ? "page" : undefined}
            onClick={() => setSecao(id)}
            style={{ "--i": indice } as CSSProperties}
          >
            <span className={estilo.itemIcone} aria-hidden="true"><Icone size={16} /></span>
            <span className={estilo.itemTexto}>
              <strong>{rotulo}</strong>
              <small>{descricao}</small>
            </span>
          </button>
        ))}
      </nav>

      <div key={secao} className={estilo.painel}>
        {secao === "perfil" ? (
          <>
            <Bloco titulo="Sua foto" descricao="Aparece no canto da tela e nas suas mensagens. Até 1,5 MB.">
              <div className={estilo.foto}>
                <span className={estilo.fotoMoldura} aria-hidden="true">
                  {atual.temFoto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/perfil/foto?v=${fotoVersao}`} alt="" width={72} height={72} decoding="async" />
                  ) : (
                    <span>{inicial}</span>
                  )}
                </span>
                <div className={estilo.fotoAcoes}>
                  <button
                    type="button"
                    className="y-btn y-btn--sm"
                    disabled={salvando !== ""}
                    data-carregando={salvando === "foto"}
                    onClick={() => arquivoFoto.current?.click()}
                  >
                    <Camera size={15} aria-hidden="true" /> {atual.temFoto ? "Trocar a foto" : "Escolher foto"}
                  </button>
                  {atual.temFoto ? (
                    <button
                      type="button"
                      className="y-btn y-btn--fantasma y-btn--sm"
                      disabled={salvando !== ""}
                      onClick={() => void salvar({ temFoto: false }, "tirar-foto", "Foto removida.")}
                    >
                      Tirar a foto
                    </button>
                  ) : null}
                  <input
                    ref={arquivoFoto}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    aria-label="Escolher foto"
                    onChange={(evento) => void escolherFoto(evento.currentTarget.files?.[0])}
                  />
                </div>
              </div>
            </Bloco>
            <Bloco titulo="Como quer ser chamado?" descricao="O tutor usa esse nome quando fala com você.">
              <form
                className={estilo.linha}
                onSubmit={(evento) => {
                  evento.preventDefault();
                  void salvar({ nome: nome.trim() }, "nome", "Nome guardado.");
                }}
              >
                <label htmlFor="config-nome" className="sr-only">Nome</label>
                <input id="config-nome" className="y-campo" value={nome} maxLength={80} onChange={(evento) => setNome(evento.target.value)} />
                <button type="submit" className="y-btn y-btn--primario" disabled={salvando !== "" || nome.trim() === atual.nome} data-carregando={salvando === "nome"}>
                  Salvar
                </button>
              </form>
            </Bloco>
          </>
        ) : null}

        {secao === "aparencia" ? (
          <>
            <Bloco titulo="Tema" descricao="O escuro é preto de verdade. O claro é branco suave com rosa.">
              <div className={estilo.temas} role="radiogroup" aria-label="Tema">
                {(["escuro", "claro"] as Tema[]).map((tema) => (
                  <button
                    key={tema}
                    type="button"
                    role="radio"
                    aria-checked={atual.tema === tema}
                    className={estilo.tema}
                    data-tema={tema}
                    aria-disabled={salvando !== ""}
                    onClick={() => {
                      if (salvando) return;
                      void salvar({ tema }, "tema", tema === "claro" ? "Tema claro ligado." : "Tema escuro ligado.");
                    }}
                  >
                    <span className={estilo.temaPrevia} aria-hidden="true">
                      <i /><i /><i />
                    </span>
                    <span className={estilo.temaNome}>
                      {tema === "escuro" ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}
                      {tema === "escuro" ? "Escuro" : "Claro"}
                      {atual.tema === tema ? <Check size={15} aria-hidden="true" className={estilo.marcado} /> : null}
                    </span>
                  </button>
                ))}
              </div>
            </Bloco>
            <Bloco titulo="Tamanho da letra" descricao="Vale para as explicações do tutor.">
              <Segmento
                rotulo="Tamanho da letra"
                valor={atual.letra}
                mudar={(letra: Letra) => void salvar({ letra }, "letra", "Tamanho da letra guardado.")}
                opcoes={[
                  { valor: "p", rotulo: "Pequena" },
                  { valor: "m", rotulo: "Média" },
                  { valor: "g", rotulo: "Grande" },
                ]}
              />
              <p className={estilo.previaLetra} data-letra={atual.letra}>
                A fotossíntese transforma luz em energia química. <strong>Assim fica a leitura.</strong>
              </p>
            </Bloco>
          </>
        ) : null}

        {secao === "tutor" ? (
          <>
            <Bloco titulo="Tom" descricao="O jeito da frase. A explicação continua certa em qualquer tom.">
              <div className={estilo.tons} role="radiogroup" aria-label="Tom do tutor">
                {TONS_ROTULO.map((tom) => (
                  <button
                    key={tom.id}
                    type="button"
                    role="radio"
                    aria-checked={atual.tom === tom.id}
                    className={estilo.tom}
                    aria-disabled={salvando !== ""}
                    onClick={() => {
                      if (salvando) return;
                      void salvar({ tom: tom.id }, "tom", `Tom ${tom.rotulo.toLowerCase()} escolhido.`);
                    }}
                  >
                    <strong>{tom.rotulo}</strong>
                    <span>{tom.exemplo}</span>
                    {atual.tom === tom.id ? <Check size={16} aria-hidden="true" className={estilo.marcado} /> : null}
                  </button>
                ))}
              </div>
            </Bloco>
            <Bloco titulo="Um pedido seu" descricao="Uma preferência curta, como “use exemplos de futebol”. Até 200 letras.">
              <form
                className={estilo.coluna}
                onSubmit={(evento) => {
                  evento.preventDefault();
                  void salvar({ jeito: jeito.trim() }, "jeito", "Pedido guardado.");
                }}
              >
                <label htmlFor="config-jeito" className="sr-only">Pedido ao tutor</label>
                <textarea id="config-jeito" className="y-campo" rows={3} maxLength={200} value={jeito} onChange={(evento) => setJeito(evento.target.value)} />
                <div className={estilo.contaLetras}>
                  <span>{jeito.length}/200</span>
                  <button type="submit" className="y-btn y-btn--primario y-btn--sm" disabled={salvando !== "" || jeito.trim() === atual.jeito} data-carregando={salvando === "jeito"}>
                    Salvar pedido
                  </button>
                </div>
              </form>
            </Bloco>
            <Bloco titulo="Recursos da explicação">
              <div className={estilo.interruptores}>
                <Interruptor
                  ligado={atual.exemplos}
                  desativado={salvando !== ""}
                  mudar={(exemplos) => void salvar({ exemplos }, "exemplos")}
                  descricao="Um exemplo interativo para mexer, quando o assunto pede."
                >
                  Playground
                </Interruptor>
                <Interruptor
                  ligado={atual.figuras}
                  desativado={salvando !== ""}
                  mudar={(figuras) => void salvar({ figuras }, "figuras")}
                  descricao="Desenhos simples, como um átomo ou uma linha do tempo. Na conversa por voz, a esfera também toma formas, como um coração."
                >
                  Figuras
                </Interruptor>
              </div>
            </Bloco>
          </>
        ) : null}

        {secao === "voz" ? (
          <>
            {!plano.voz ? (
              <div className={estilo.convite}>
                <span className={estilo.conviteIcone} aria-hidden="true"><Crown size={20} /></span>
                <div>
                  <strong>A voz faz parte do plano Tutor.</strong>
                  <p>Ouça as explicações e converse falando com o tutor.</p>
                </div>
                <Link href="/planos" className="y-btn y-btn--primario y-btn--sm">Ver planos</Link>
              </div>
            ) : null}
            <Bloco titulo="Conversa por voz" descricao="Valem quando a voz está disponível no seu plano.">
              <div className={estilo.interruptores}>
                <Interruptor
                  ligado={atual.vozAuto}
                  desativado={!plano.voz || salvando !== ""}
                  mudar={(vozAuto) => void salvar({ vozAuto }, "vozAuto")}
                  descricao="Cada resposta nova começa a tocar sozinha."
                >
                  Ler as respostas em voz alta
                </Interruptor>
                <Interruptor
                  ligado={atual.interromperAoFalar}
                  desativado={!plano.voz || salvando !== ""}
                  mudar={(interromperAoFalar) => void salvar({ interromperAoFalar }, "interromper")}
                  descricao="Quando você começa a falar, a fala do tutor para."
                >
                  Cortar o tutor quando eu falar
                </Interruptor>
              </div>
            </Bloco>
          </>
        ) : null}

        {secao === "rotina" ? (
          <>
            <Bloco titulo="Dias de estudo" descricao="O Yoka lembra você nos dias marcados.">
              <div className={estilo.dias} role="group" aria-label="Dias de estudo">
                {DIAS.map((dia: Dia) => {
                  const marcado = atual.rotinaDias.includes(dia);
                  return (
                    <button
                      key={dia}
                      type="button"
                      className={estilo.dia}
                      aria-pressed={marcado}
                      aria-disabled={salvando !== ""}
                      onClick={() => {
                        if (salvando) return;
                        const dias = marcado ? atual.rotinaDias.filter((item) => item !== dia) : [...atual.rotinaDias, dia];
                        void salvar({ rotinaDias: DIAS.filter((item) => dias.includes(item)) }, "dias", "Dias guardados.");
                      }}
                    >
                      {rotuloDoDia(dia)}
                    </button>
                  );
                })}
              </div>
            </Bloco>
            <Bloco titulo="O que você quer estudar" descricao="Uma meta curta para a semana. Até 400 letras.">
              <form
                className={estilo.coluna}
                onSubmit={(evento) => {
                  evento.preventDefault();
                  void salvar({ rotinaTexto: rotinaTexto.trim() }, "rotinaTexto", "Meta guardada.");
                }}
              >
                <label htmlFor="config-rotina" className="sr-only">Meta de estudo</label>
                <textarea id="config-rotina" className="y-campo" rows={3} maxLength={400} value={rotinaTexto} onChange={(evento) => setRotinaTexto(evento.target.value)} placeholder="Revisar frações e fazer uma prova por semana." />
                <div className={estilo.contaLetras}>
                  <span>{rotinaTexto.length}/400</span>
                  <button type="submit" className="y-btn y-btn--primario y-btn--sm" disabled={salvando !== "" || rotinaTexto.trim() === atual.rotinaTexto} data-carregando={salvando === "rotinaTexto"}>
                    Salvar meta
                  </button>
                </div>
              </form>
            </Bloco>
            <Bloco titulo="Lembrete por e-mail" descricao="Um e-mail por semana com a meta e o que falta revisar.">
              {emailLiberado ? (
                <Interruptor
                  ligado={atual.rotinaEmail}
                  desativado={salvando !== ""}
                  mudar={(rotinaEmail) => void salvar({ rotinaEmail }, "rotinaEmail")}
                  descricao={`Vai para ${usuario.email}.`}
                >
                  Receber o lembrete semanal
                </Interruptor>
              ) : (
                <p className={estilo.nota}>
                  {plano.emailSemanal ? "O envio de e-mail ainda não está configurado neste servidor." : "O lembrete por e-mail faz parte do plano Tutor."}
                </p>
              )}
            </Bloco>
          </>
        ) : null}

        {secao === "conta" ? (
          <>
            <Bloco titulo="Privacidade" descricao="O simulado do dia é o mesmo para todos e usa os temas que os estudantes mais estudam.">
              <Interruptor
                ligado={atual.consenteResumoGeral}
                desativado={salvando !== ""}
                mudar={(consenteResumoGeral) => void salvar({ consenteResumoGeral }, "consenteResumoGeral")}
                descricao="Entram só os assuntos dos seus chats (como “Estequiometria”), sem seu nome e sem o texto das conversas. Um tema só conta quando aparece em pelo menos 3 pessoas."
              >
                Usar meus temas no resumo geral do simulado
              </Interruptor>
            </Bloco>
            <Bloco titulo="Sua conta">
              <dl className={estilo.dados}>
                <div><dt>Nome</dt><dd>{atual.nome || usuario.nome}</dd></div>
                <div><dt>E-mail</dt><dd>{usuario.email || "—"}</dd></div>
                <div>
                  <dt>Plano</dt>
                  <dd>
                    <span className="y-badge" data-cor={plano.id}>{plano.nome}</span>
                    <span className={estilo.restantes}>{plano.restantes} perguntas hoje</span>
                  </dd>
                </div>
              </dl>
              <div className={estilo.acoesConta}>
                <Link href="/planos" className="y-btn y-btn--suave"><Crown size={15} aria-hidden="true" /> Ver planos</Link>
                <form action={sair} onSubmit={() => apagarRascunhos()}>
                  <button type="submit" className="y-btn"><LogOut size={15} aria-hidden="true" /> Sair</button>
                </form>
              </div>
            </Bloco>
            <section className={estilo.perigo} aria-labelledby="config-apagar">
              <h3 id="config-apagar"><Trash2 size={16} aria-hidden="true" /> Apagar a conta</h3>
              <p>Apaga seus chats, provas, cartões, preferências, foto e acesso por e-mail. Não dá para recuperar.</p>
              <label htmlFor="config-confirmar">Digite <strong>{PALAVRA_EXCLUSAO}</strong> para confirmar</label>
              <div className={estilo.linha}>
                <input
                  id="config-confirmar"
                  className="y-campo"
                  value={confirmacao}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(evento) => setConfirmacao(evento.target.value)}
                />
                <button
                  type="button"
                  className="y-btn y-btn--perigo"
                  disabled={apagando || !exclusaoConfirmada(confirmacao)}
                  data-carregando={apagando}
                  onClick={() => void apagarConta()}
                >
                  Apagar tudo
                </button>
              </div>
              {erroConta ? (
                <p className="y-alerta" data-nivel="erro" role="alert">
                  <CircleAlert size={16} aria-hidden="true" /> <span>{erroConta}</span>
                </p>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}

export function Configuracao({ aberta, fechar, ...resto }: ConfiguracaoProps) {
  return (
    <Modal aberto={aberta} fechar={fechar} titulo="Preferências" tamanho="largo">
      {aberta ? <Conteudo {...resto} /> : null}
    </Modal>
  );
}
