"use client";

import {
  Ban,
  Check,
  CircleAlert,
  CircleDashed,
  CircleMinus,
  Download,
  Link2,
  MousePointer2,
  PencilLine,
  PenLine,
  Printer,
  RotateCcw,
  School,
  Send,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, mensagemDe } from "@/lib/cliente/api";
import { navegarRadios } from "@/lib/cliente/radios";
import type { TentativaProva } from "@/lib/diario/diario";
import type { Traco } from "@/lib/desenho/tracos";
import { diaEmSaoPauloTexto } from "@/lib/identidade/pausa";
import { classeDaQuestao, type AtividadeVisual } from "@/lib/tutor/presenca";
import type { ItemProva, ProvaPublica, Resposta, ResultadoQuestao, StatusQuestao } from "@/lib/tutor/types";
import { AreaDesenho, BarraDesenho, CORES_PAPEL, useTracos, type Ferramenta } from "./desenho";
import { IconeYoka } from "./marca";
import { TextoRico, TextoInline } from "./texto-rico";
import { apagarRascunho, gravarRascunho, lerRascunho } from "./rascunho-prova";
import { mostraCorrecaoNaFolha, mostraEntregaNaFolha, mostraResponderNaFolha, mostraTurmaNaFolha, type UsoProva } from "@/lib/prova/uso";
import { agendarVencimento } from "@/lib/prova/link-relogio";

const ROTULO: Record<StatusQuestao, string> = {
  certa: "Certa",
  parcial: "Meio certa",
  errada: "Errada",
  branco: "Em branco",
};

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function rotuloTipo(kind: ItemProva["kind"]) {
  if (kind === "multipla") return "Múltipla escolha";
  if (kind === "rascunho") return "No papel";
  return "Resposta escrita";
}

function Selo({ status }: { status: StatusQuestao }) {
  const Icone = status === "certa" ? Check : status === "parcial" ? CircleMinus : status === "errada" ? X : CircleDashed;
  return (
    <span className={`selo-status so-tela ${status}`}>
      <Icone size={14} strokeWidth={2.4} aria-hidden="true" /> {ROTULO[status]}
    </span>
  );
}

function Questao({
  chatId,
  provaId,
  item,
  indice,
  resposta,
  resultado,
  corrigida,
  travada,
  desenhando,
  ferramenta,
  cor,
  tracosIniciais,
  responder,
  movimento = "padrao",
}: {
  chatId: string;
  provaId: string;
  item: ItemProva;
  indice: number;
  resposta: Resposta | undefined;
  resultado: ResultadoQuestao | undefined;
  corrigida: boolean;
  travada: boolean;
  desenhando: boolean;
  ferramenta: Ferramenta;
  cor: string;
  tracosIniciais: Traco[];
  responder: (resposta: Resposta) => void;
  movimento?: AtividadeVisual["movimento"];
}) {
  // Cada questão tem o próprio desenho no servidor, na chave prova.<id>.<questão>; sem chatId (folha pública) não salva.
  const alvo = `prova.${provaId}.${item.id}`;
  const salvar = useCallback((tracos: Traco[]) => (chatId ? api.salvarDesenho(chatId, alvo, tracos) : Promise.resolve()), [chatId, alvo]);
  const desenho = useTracos(`${chatId}:${alvo}`, tracosIniciais, salvar);
  const status = corrigida ? resultado?.status : undefined;
  const rotuloId = `enunciado-${provaId}-${item.id}`;
  const noPapel = item.kind === "rascunho";

  const controles =
    desenhando || noPapel ? (
      <div className="questao-desenho">
        <button type="button" onClick={desenho.desfazer} disabled={!desenho.podeDesfazer} title="Desfazer (Ctrl/⌘+Z)">
          <Undo2 size={15} aria-hidden="true" /> Desfazer <kbd>Ctrl/⌘+Z</kbd>
        </button>
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Apagar o desenho desta questão? Dá para desfazer depois.")) desenho.limpar();
          }}
          disabled={desenho.tracos.length === 0}
        >
          <Trash2 size={15} aria-hidden="true" /> Limpar questão
        </button>
        <span className={`estado-salvo ${desenho.estado}`} aria-live="polite">
          {desenho.estado === "salvando" ? "Salvando…" : desenho.estado === "erro" ? "Não salvou" : "Salvo"}
        </span>
      </div>
    ) : null;

  const explicacao =
    corrigida && resultado ? (
      <div className="questao-explicacao so-tela">
        {item.kind !== "multipla" ? (
          <div>
            <strong>Resposta esperada.</strong>
            <TextoRico texto={resultado.answer} />
          </div>
        ) : null}
        <div>
          <strong>Por quê.</strong>
          <TextoRico texto={resultado.explanation} />
        </div>
      </div>
    ) : null;

  // Questão "no papel": o quadriculado está sempre ativo (a conta é feita ali) e só o resultado vai na linha.
  // Nas outras, desenhar é opcional e depende do modo Desenhar da folha.
  if (noPapel) {
    return (
      <section className={classeDaQuestao(movimento, status)} aria-labelledby={rotuloId} onFocusCapture={!travada ? desenho.ativar : undefined}>
        <header className="questao-topo">
          <span className="questao-num">{indice + 1}</span>
          <span className="questao-tipo">{rotuloTipo(item.kind)}</span>
          {status ? <Selo status={status} /> : null}
        </header>
        <div className="questao-enunciado" id={rotuloId}>
          <TextoRico texto={item.stem} />
        </div>
        <AreaDesenho ativo={!travada} ferramenta={ferramenta} cor={cor} tracos={desenho.tracos} mudar={desenho.mudar} onAtivar={desenho.ativar}>
          <div className="rascunho grande" aria-hidden="true">
            <span>Rascunho</span>
          </div>
        </AreaDesenho>
        <label className="resultado-linha">
          <span>Resultado</span>
          <input
            value={resposta?.text ?? ""}
            onChange={(evento) => responder({ id: item.id, text: evento.target.value })}
            disabled={travada}
            placeholder={corrigida ? "Sem resultado." : "Escreva o resultado…"}
            maxLength={2000}
          />
        </label>
        {controles}
        {explicacao}
      </section>
    );
  }

  return (
    <section className={classeDaQuestao(movimento, status)} aria-labelledby={rotuloId} onFocusCapture={desenhando ? desenho.ativar : undefined}>
      <AreaDesenho ativo={desenhando} ferramenta={ferramenta} cor={cor} tracos={desenho.tracos} mudar={desenho.mudar} onAtivar={desenhando ? desenho.ativar : undefined}>
        <header className="questao-topo">
          <span className="questao-num">{indice + 1}</span>
          <span className="questao-tipo">{rotuloTipo(item.kind)}</span>
          {status ? <Selo status={status} /> : null}
        </header>
        <div className="questao-enunciado" id={rotuloId}>
          <TextoRico texto={item.stem} />
        </div>
        {item.kind === "multipla" ? (
          <div className="alternativas" role="radiogroup" aria-labelledby={rotuloId}>
            {item.choices.map((opcao) => {
              const marcada = resposta?.key === opcao.key;
              const certa = corrigida && resultado?.answer === opcao.key;
              const errada = corrigida && marcada && !certa;
              return (
                <label
                  key={opcao.key}
                  className={["alternativa", marcada ? "marcada" : "", certa ? "certa" : "", errada ? "errada" : ""].join(" ")}
                >
                  <input
                    type="radio"
                    name={`${provaId}-${item.id}`}
                    value={opcao.key}
                    checked={marcada}
                    disabled={travada}
                    onChange={() => responder({ id: item.id, key: opcao.key })}
                  />
                  <span className="alternativa-letra">{opcao.key}</span>
                  <div className="alternativa-texto">
                    <TextoRico texto={opcao.label} />
                  </div>
                  {certa ? <Check className="alternativa-marca so-tela" size={18} strokeWidth={2.6} aria-label="Resposta certa" /> : null}
                  {errada ? <X className="alternativa-marca so-tela" size={18} strokeWidth={2.6} aria-label="Sua resposta, errada" /> : null}
                </label>
              );
            })}
          </div>
        ) : (
          <textarea
            className="resposta-escrita"
            aria-labelledby={rotuloId}
            value={resposta?.text ?? ""}
            onChange={(evento) => responder({ id: item.id, text: evento.target.value })}
            disabled={travada}
            placeholder={corrigida ? "Sem resposta." : "Escreva sua resposta…"}
            rows={3}
            maxLength={2000}
          />
        )}
        <div className="rascunho" aria-hidden="true">
          <span>Rascunho</span>
        </div>
      </AreaDesenho>
      {controles}
      {explicacao}
    </section>
  );
}

// A prova como folha de papel. Serve ao estúdio (publica=false) e ao link aberto por quem faz a prova
// (publica=true, sem gabarito, sem link nem PDF). "Para aplicar" transforma a folha em material para a turma.
export function FolhaProva({
  chatId,
  prova,
  desenhos,
  materia,
  ocupado,
  corrigindo,
  erro,
  onEntregar,
  onNovaProva,
  movimento = "padrao",
  publica = false,
  usoInicial,
}: {
  chatId: string;
  prova: ProvaPublica;
  desenhos: Record<string, Traco[]>;
  materia: string;
  ocupado: boolean;
  corrigindo: boolean;
  erro: string;
  onEntregar: (respostas: Resposta[]) => void;
  onNovaProva: () => void;
  movimento?: AtividadeVisual["movimento"];
  publica?: boolean;
  usoInicial?: UsoProva;
}) {
  const corrigida = Boolean(prova.resultados);
  // Prova corrigida mostra o que foi entregue; aberta retoma o rascunho guardado no navegador.
  const [respostas, setRespostas] = useState<Record<string, Resposta>>(() =>
    corrigida
      ? Object.fromEntries((prova.respostas ?? []).map((resposta) => [resposta.id, resposta]))
      : lerRascunho(prova.id),
  );
  const [urlLink, setUrlLink] = useState("");
  const [tentativas, setTentativas] = useState<TentativaProva[]>([]);
  const [avisoLink, setAvisoLink] = useState("");
  const [linkAtivo, setLinkAtivo] = useState(false);
  const [linkExpiraEm, setLinkExpiraEm] = useState("");
  const [linkExpirado, setLinkExpirado] = useState(false);
  const [uso, setUso] = useState<UsoProva>(usoInicial ?? "mim");
  const verCorrecao = mostraCorrecaoNaFolha(uso, publica, corrigida);
  const podeEntregar = mostraEntregaNaFolha(uso, publica, corrigida);
  const podeResponder = mostraResponderNaFolha(uso, publica);
  const paraTurma = mostraTurmaNaFolha(uso, publica);
  const travada = !podeResponder || corrigida;

  useEffect(() => {
    if (corrigida) apagarRascunho(prova.id);
  }, [corrigida, prova.id]);

  // Estado do link de turma: ativo, prazo e entregas que já chegaram por ele.
  useEffect(() => {
    if (publica || !chatId) return;
    let vivo = true;
    void api.lerLinkProva(chatId, prova.id).then((info) => {
      if (!vivo) return;
      setLinkAtivo(info.ativo);
      setLinkExpiraEm(info.expiraEm ?? "");
      setLinkExpirado(Boolean(info.expiraEm && Date.now() >= Date.parse(info.expiraEm)));
      setTentativas(info.tentativas);
    }).catch(() => {
      if (vivo) setLinkAtivo(false);
    });
    return () => {
      vivo = false;
    };
  }, [chatId, prova.id, publica]);

  // Vira a folha para "link vencido" na hora do prazo, sem esperar recarregar.
  useEffect(() => {
    if (!linkAtivo || !linkExpiraEm) return;
    return agendarVencimento(linkExpiraEm, () => {
      setLinkAtivo(false);
      setLinkExpirado(true);
      setUrlLink("");
    });
  }, [linkAtivo, linkExpiraEm]);

  function responder(resposta: Resposta) {
    setRespostas((atual) => {
      const novas = { ...atual, [resposta.id]: resposta };
      gravarRascunho(prova.id, novas);
      return novas;
    });
  }
  const [desenhando, setDesenhando] = useState(false);
  const [ferramenta, setFerramenta] = useState<Ferramenta>("caneta");
  const [cor, setCor] = useState(CORES_PAPEL[0]!.valor);
  const resultados = new Map((prova.resultados ?? []).map((resultado) => [resultado.id, resultado]));
  const data = diaEmSaoPauloTexto(prova.createdAt);

  function entregar() {
    const lista = prova.items.map((item) => respostas[item.id] ?? { id: item.id });
    const vazias = lista.filter((resposta) => !resposta.key && !resposta.text?.trim()).length;
    if (vazias && !window.confirm(`${vazias === 1 ? "Uma questão está" : `${vazias} questões estão`} em branco. Entregar assim?`)) return;
    setDesenhando(false);
    onEntregar(lista);
  }

  async function copiarLink() {
    if (!chatId) return;
    setAvisoLink("");
    try {
      // A URL só existe na memória desta tela (o servidor não devolve a de um link antigo).
      // Ainda no prazo, copia a mesma; senão pede um link novo.
      const reusar = urlLink && linkExpiraEm && Date.now() < Date.parse(linkExpiraEm);
      if (urlLink && !reusar) {
        setUrlLink("");
        setLinkAtivo(false);
        setLinkExpirado(true);
      }
      const novo = reusar ? null : await api.criarLinkProva(chatId, prova.id);
      const url = novo?.url ?? urlLink;
      const expiraEm = novo?.expiraEm ?? linkExpiraEm;
      setUrlLink(url);
      setLinkExpiraEm(expiraEm);
      setLinkExpirado(false);
      setLinkAtivo(true);
      if (novo) setTentativas(novo.tentativas);
      await navigator.clipboard.writeText(url);
      setAvisoLink(`Link copiado. Válido até ${dataHora.format(new Date(expiraEm))}. Quem abrir faz a prova sem gabarito.`);
    } catch (erroLink) {
      setAvisoLink(mensagemDe(erroLink, "Não deu para criar o link."));
    }
  }

  async function revogar() {
    if (!chatId) return;
    if (linkExpiraEm && Date.now() >= Date.parse(linkExpiraEm)) {
      setUrlLink("");
      setLinkAtivo(false);
      setLinkExpirado(true);
      setAvisoLink("O link já venceu. Crie outro para novas entregas.");
      return;
    }
    if (!window.confirm("Revogar o link? Quem já tiver a URL deixa de entrar.")) return;
    try {
      await api.revogarLinkProva(chatId, prova.id);
      setUrlLink("");
      setLinkAtivo(false);
      setLinkExpiraEm("");
      setLinkExpirado(false);
      setAvisoLink("Link revogado.");
    } catch (erroLink) {
      setAvisoLink(mensagemDe(erroLink, "Não deu para revogar."));
    }
  }

  return (
    <div className="prova-area">
      <div className="prova-barra so-tela">
        {publica ? null : (
          <div className="alternador" role="radiogroup" aria-label="Para mim ou para a turma" onKeyDown={navegarRadios}>
            <button
              type="button"
              role="radio"
              aria-checked={uso === "mim"}
              tabIndex={uso === "mim" ? 0 : -1}
              onClick={() => setUso("mim")}
            >
              <MousePointer2 size={15} aria-hidden="true" /> Para mim
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={uso === "aplicar"}
              tabIndex={uso === "aplicar" ? 0 : -1}
              onClick={() => {
                setUso("aplicar");
                setDesenhando(false);
              }}
            >
              <School size={15} aria-hidden="true" /> Para aplicar
            </button>
          </div>
        )}
        {publica || !podeResponder ? null : (
          <div className="alternador" role="radiogroup" aria-label="Modo da folha" onKeyDown={navegarRadios}>
            <button type="button" role="radio" aria-checked={!desenhando} tabIndex={!desenhando ? 0 : -1} onClick={() => setDesenhando(false)}>
              <MousePointer2 size={15} aria-hidden="true" /> Responder
            </button>
            <button type="button" role="radio" aria-checked={desenhando} tabIndex={desenhando ? 0 : -1} onClick={() => setDesenhando(true)}>
              <PenLine size={15} aria-hidden="true" /> Desenhar
            </button>
          </div>
        )}
        {desenhando ? (
          <BarraDesenho
            ferramenta={ferramenta}
            setFerramenta={setFerramenta}
            cor={cor}
            setCor={setCor}
            cores={CORES_PAPEL}
          />
        ) : null}
        <div className="prova-acoes">
          {!publica && chatId ? (
            <a className="secundario" href={`/api/chats/${encodeURIComponent(chatId)}/provas/${encodeURIComponent(prova.id)}/pdf`}>
              <Download size={15} aria-hidden="true" /> Baixar PDF
            </a>
          ) : null}
          <button type="button" className="secundario" onClick={() => window.print()}>
            <Printer size={15} aria-hidden="true" /> Imprimir
          </button>
          {publica || !chatId || !paraTurma ? null : (
            <>
              <button type="button" className="secundario" onClick={() => void copiarLink()} disabled={ocupado}>
                <Link2 size={15} aria-hidden="true" /> {urlLink ? "Copiar de novo" : linkAtivo ? "Novo link" : "Copiar link"}
              </button>
              {linkAtivo ? (
                <button type="button" className="secundario" onClick={() => void revogar()}>
                  <Ban size={15} aria-hidden="true" /> Revogar
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
      {avisoLink ? <p className="prova-aviso so-tela">{avisoLink}</p> : null}
      {!publica && paraTurma && linkAtivo && linkExpiraEm ? (
        <p className="prova-aviso so-tela">Link válido até {dataHora.format(new Date(linkExpiraEm))}.</p>
      ) : null}
      {!publica && paraTurma && !linkAtivo && linkExpirado && linkExpiraEm ? (
        <p className="prova-aviso so-tela">O link venceu em {dataHora.format(new Date(linkExpiraEm))}. Crie outro para novas entregas.</p>
      ) : null}

      <article className={`folha ${desenhando ? "desenhando" : ""}`} aria-busy={corrigindo}>
        <header className="folha-topo">
          <div>
            <p className="folha-marca">
              <IconeYoka tamanho={18} /> Yoka
            </p>
            <h2>{materia ? `Prova de ${materia}` : "Prova"}</h2>
            <p className="folha-data">{data}</p>
          </div>
          {verCorrecao && prova.score !== null ? (
            <div className="folha-nota so-tela" aria-label={`Nota ${numero.format(prova.score)} de ${prova.items.length}`}>
              <span className="folha-nota-valor">{numero.format(prova.score)}</span>
              <span className="folha-nota-total">de {prova.items.length}</span>
            </div>
          ) : null}
        </header>

        {paraTurma ? (
          <p className="folha-instrucao">
            Baixe o PDF, imprima ou mande o link. O link vale por 7 dias e pode ser revogado. Quem faz não vê gabarito.
          </p>
        ) : !verCorrecao ? (
          <p className="folha-instrucao">
            Marque uma letra nas questões de múltipla escolha e escreva nas outras. Onde a questão pede conta, faça
            no quadriculado e escreva o resultado na linha.
          </p>
        ) : null}

        {prova.items.map((item, indice) => (
          <Questao
            key={item.id}
            chatId={chatId}
            provaId={prova.id}
            item={item}
            indice={indice}
            resposta={respostas[item.id]}
            resultado={resultados.get(item.id)}
            corrigida={verCorrecao}
            travada={travada}
            desenhando={desenhando}
            ferramenta={ferramenta}
            cor={cor}
            tracosIniciais={desenhos[`prova.${prova.id}.${item.id}`] ?? []}
            responder={responder}
            movimento={movimento}
          />
        ))}

        <footer className="folha-rodape so-tela">
          {verCorrecao ? (
            <>
              {prova.praise ? (
                <p className="folha-nota-texto elogio">
                  <Check size={16} aria-hidden="true" />
                  <span>
                    <strong>Elogio.</strong> <TextoInline texto={prova.praise} />
                  </span>
                </p>
              ) : null}
              {prova.critique ? (
                <p className="folha-nota-texto critica">
                  <PencilLine size={16} aria-hidden="true" />
                  <span>
                    <strong>Crítica.</strong> <TextoInline texto={prova.critique} />
                  </span>
                </p>
              ) : null}
              {publica ? null : (
                <button type="button" className="primario" onClick={onNovaProva} disabled={ocupado}>
                  <RotateCcw size={16} aria-hidden="true" /> Fazer outra prova
                </button>
              )}
            </>
          ) : podeEntregar ? (
            <>
              {erro && !corrigindo ? (
                <p className="folha-erro" role="alert">
                  <CircleAlert size={16} aria-hidden="true" />
                  <span>
                    {erro} Suas respostas e desenhos continuam aqui; dá para entregar de novo.
                  </span>
                </p>
              ) : null}
              <button type="button" className="primario" onClick={entregar} disabled={ocupado}>
                <Send size={16} aria-hidden="true" /> {corrigindo ? "Corrigindo…" : "Entregar a prova"}
              </button>
            </>
          ) : null}
          {!publica && paraTurma && tentativas.length > 0 ? (
            <ul className="prova-tentativas">
              {tentativas.map((item) => (
                <li key={item.id}>
                  {diaEmSaoPauloTexto(item.quando)} · {numero.format(item.score)} de {item.itens}
                </li>
              ))}
            </ul>
          ) : null}
        </footer>
      </article>
    </div>
  );
}
