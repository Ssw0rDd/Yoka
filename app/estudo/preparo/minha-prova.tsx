"use client";

import { ArrowLeft, ArrowRight, ClipboardCheck, Clock, Flag, Pause, Play, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo, type LimitesProva, type ProvaAberta } from "@/lib/cliente/preparo";
import { diaEmSaoPaulo } from "@/lib/planos/planos";
import { ERROS_POR_ENTREGA } from "@/lib/simulado/limites";
import type { ProvaPessoalPublica } from "@/lib/simulado/provas-pessoais";
import { MATERIAS, exameDe, type Area, type IdMateria } from "@/lib/vestibular/catalogo";
import { chaveDaCategoria, materiasDaCategoria, nomeDaCategoria, type CategoriaVestibular } from "@/lib/vestibular/categorias";
import { TextoInline, TextoRico } from "../../componentes/texto-rico";
import { useMenuContexto, type OpcaoMenu } from "../../ui/menu-contexto";
import { Modal } from "../../ui/modal";
import { Segmento } from "../../ui/segmento";
import { Anel, Barra, Carregando, ErroCarregando, Ponto, corDaMateria, dataCurta, nomeDaMateria, rolarPreparoAoTopo } from "./comum";
import css from "./preparo.module.css";

type Props = {
  categorias: CategoriaVestibular[];
  escolherProva: () => void;
  revisarNoChat: (materia: string, texto: string, origem?: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  aoEntregar: () => void;
};

type Preset = { rotulo: string; tamanho: number; areas?: Area[] };

function presetsDe(exameId: string): Preset[] {
  if (exameId === "enem") {
    return [
      { rotulo: "Dia 1 · 90", tamanho: 90, areas: ["linguagens", "humanas"] },
      { rotulo: "Dia 2 · 90", tamanho: 90, areas: ["natureza", "matematica"] },
      { rotulo: "Completa · 180", tamanho: 180 },
      { rotulo: "Treino · 45", tamanho: 45 },
    ];
  }
  const real = exameDe(exameId)?.formato.questoes ?? 0;
  const base = [30, 50, 70, 90].map((tamanho) => ({ rotulo: `${tamanho} questões`, tamanho }));
  return real >= 10 && real <= 180 && !base.some((item) => item.tamanho === real)
    ? [{ rotulo: `Igual à prova · ${real}`, tamanho: Math.round(real / 5) * 5 }, ...base]
    : base;
}

function materiasIniciais(categoria: CategoriaVestibular, areas?: Area[]): IdMateria[] {
  const todas = materiasDaCategoria(categoria).filter((materia) => !areas || areas.includes(MATERIAS[materia].area));
  return todas.includes("ingles") ? todas.filter((materia) => materia !== "espanhol") : todas;
}

function relogio(segundos: number): string {
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = segundos % 60;
  return h ? `${h}h${String(m).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function tempoSugerido(questoes: number): string {
  const minutos = Math.round((questoes * 3) / 5) * 5;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}

export function MinhaProva({ categorias, escolherProva, revisarNoChat, avisar, aoEntregar }: Props) {
  const [provas, setProvas] = useState<ProvaPessoalPublica[] | null>(null);
  const [limites, setLimites] = useState<LimitesProva | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [apagando, setApagando] = useState<ProvaPessoalPublica | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async (comLista = true) => {
    if (!comLista) setErro("");
    try {
      const dados = await apiPreparo.provas();
      setProvas(dados.provas);
      setLimites(dados.limites);
      setErro("");
    } catch (falha) {
      const texto = mensagemDe(falha, "Não consegui abrir suas provas.");
      if (comLista) avisar(texto, "erro");
      else setErro(texto);
    }
  }, [avisar]);

  useEffect(() => {
    let vivo = true;
    apiPreparo.provas()
      .then((dados) => {
        if (!vivo) return;
        setProvas(dados.provas);
        setLimites(dados.limites);
      })
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir suas provas.")));
    return () => {
      vivo = false;
    };
  }, []);

  const montando = provas?.some((prova) => prova.status === "gerando") ?? false;
  useEffect(() => {
    if (!montando || aberta) return;
    const timer = window.setInterval(() => void carregar(), 4000);
    return () => window.clearInterval(timer);
  }, [montando, aberta, carregar]);

  const acao = async (prova: ProvaPessoalPublica, tipo: "continuar" | "parar") => {
    try {
      const { prova: nova } = await apiPreparo.acaoProva(prova.id, tipo);
      setProvas((lista) => lista?.map((item) => (item.id === nova.id ? nova : item)) ?? null);
      void carregar();
    } catch (falha) {
      avisar(mensagemDe(falha, "Não deu certo agora."), "erro");
    }
  };

  const apagar = async () => {
    const alvo = apagando;
    setApagando(null);
    if (!alvo) return;
    try {
      await apiPreparo.apagarProva(alvo.id);
      setProvas((lista) => lista?.filter((item) => item.id !== alvo.id) ?? null);
      try { localStorage.removeItem(chaveRascunho(alvo.id)); } catch { }
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui apagar."), "erro");
    }
  };

  if (aberta) {
    return (
      <ProvaEmAndamento
        id={aberta}
        voltar={() => {
          setAberta(null);
          rolarPreparoAoTopo();
          void carregar();
        }}
        revisarNoChat={revisarNoChat}
        avisar={avisar}
        aoEntregar={aoEntregar}
      />
    );
  }

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>Minha prova</h1>
          <p>Monte uma prova do tamanho da de verdade, no estilo da sua banca. A Yoka escreve as questões em blocos; você pode sair e voltar enquanto ela monta.</p>
        </div>
      </div>

      {categorias.length ? (
        <Montador
          categorias={categorias}
          limites={limites}
          ocupado={montando}
          avisar={avisar}
          criada={(prova) => setProvas((lista) => [prova, ...(lista ?? [])])}
          aoCriar={() => void carregar()}
        />
      ) : (
        <section className={css.semProva}>
          <div>
            <strong>Escolha a sua prova primeiro</strong>
            <span>A prova montada segue o formato e o estilo da banca da prova que você escolher.</span>
          </div>
          <button type="button" className="y-btn y-btn--primario" onClick={escolherProva}>Escolher prova</button>
        </section>
      )}

      <section className={css.cartao} aria-label="Suas provas">
        <div className={css.cartaoTopo}>
          <h2 className={css.cartaoTitulo}><ClipboardCheck size={17} aria-hidden="true" /> Suas provas</h2>
        </div>
        {!provas && erro ? <ErroCarregando texto={erro} tentar={() => void carregar(false)} /> : !provas ? <Carregando /> : null}
        {provas && !provas.length ? <p className={css.ajuda}>Nenhuma prova ainda. Monte a primeira acima.</p> : null}
        <div className={css.provasPessoais}>
          {provas?.map((prova) => (
            <ItemProva
              key={prova.id}
              prova={prova}
              abrir={() => {
                setAberta(prova.id);
                rolarPreparoAoTopo();
              }}
              continuar={() => void acao(prova, "continuar")}
              parar={() => void acao(prova, "parar")}
              apagar={() => setApagando(prova)}
            />
          ))}
        </div>
      </section>

      <Modal
        aberto={apagando !== null}
        fechar={() => setApagando(null)}
        titulo="Apagar esta prova?"
        rodape={
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={() => setApagando(null)}>Cancelar</button>
            <button type="button" className="y-btn y-btn--rosa" onClick={() => void apagar()}>Apagar</button>
          </>
        }
      >
        <p style={{ color: "var(--t2)" }}>
          <strong style={{ color: "var(--t1)" }}>{apagando?.titulo}</strong> some com as questões e as respostas. Os erros que ela mandou para o caderno continuam lá.
        </p>
      </Modal>
    </>
  );
}

function Montador({
  categorias,
  limites,
  ocupado,
  avisar,
  criada,
  aoCriar,
}: {
  categorias: CategoriaVestibular[];
  limites: LimitesProva | null;
  ocupado: boolean;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  criada: (prova: ProvaPessoalPublica) => void;
  aoCriar: () => void;
}) {
  const [chave, setChave] = useState(() => chaveDaCategoria(categorias[0]!));
  const categoria = categorias.find((item) => chaveDaCategoria(item) === chave) ?? categorias[0]!;
  const presets = presetsDe(categoria.exame);
  const [preset, setPreset] = useState(0);
  const [tamanho, setTamanho] = useState(presets[0]!.tamanho);
  const [materias, setMaterias] = useState<IdMateria[]>(() => materiasIniciais(categoria, presets[0]!.areas));
  const [foco, setFoco] = useState("");
  const [enviando, setEnviando] = useState(false);
  const min = limites?.min ?? 10;
  const max = limites?.max ?? 180;
  const passo = limites?.passo ?? 5;
  const esgotou = limites ? limites.hoje >= limites.porDia : false;

  const trocarProva = (nova: string) => {
    const alvo = categorias.find((item) => chaveDaCategoria(item) === nova);
    if (!alvo) return;
    const primeiros = presetsDe(alvo.exame);
    setChave(nova);
    setPreset(0);
    setTamanho(primeiros[0]!.tamanho);
    setMaterias(materiasIniciais(alvo, primeiros[0]!.areas));
  };

  const usarPreset = (indice: number) => {
    const escolhido = presets[indice]!;
    setPreset(indice);
    setTamanho(escolhido.tamanho);
    setMaterias(materiasIniciais(categoria, escolhido.areas));
  };

  const valido = materias.length > 0 && tamanho >= min && tamanho <= max && tamanho % passo === 0;

  const montar = async () => {
    if (!valido || enviando) return;
    setEnviando(true);
    try {
      const { prova } = await apiPreparo.criarProva({
        exame: categoria.exame,
        ...(categoria.exame === "outro" ? { nomeLivre: categoria.nomeLivre } : {}),
        materias,
        tamanho,
        ...(foco.trim() ? { foco: foco.trim() } : {}),
      });
      criada(prova);
      aoCriar();
      setFoco("");
      avisar("A Yoka começou a montar sua prova. Você pode sair e voltar.", "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui começar a prova."), "erro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className={`${css.cartao} ${css.montador}`} aria-label="Montar prova">
      {categorias.length > 1 ? (
        <div>
          <span className="y-rotulo">Prova</span>
          <div className={css.chips} role="group" aria-label="Prova">
            {categorias.map((item) => (
              <button
                key={chaveDaCategoria(item)}
                type="button"
                className={css.chip}
                title={nomeDaCategoria(item)}
                aria-pressed={chaveDaCategoria(item) === chave}
                onClick={() => trocarProva(chaveDaCategoria(item))}
              >
                <span className={css.chipTexto}>{nomeDaCategoria(item)}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div>
        <span className="y-rotulo">Tamanho</span>
        <div className={css.chips} role="group" aria-label="Tamanho">
          {presets.map((item, indice) => (
            <button key={item.rotulo} type="button" className={css.chip} aria-pressed={preset === indice && tamanho === item.tamanho} onClick={() => usarPreset(indice)}>
              {item.rotulo}
            </button>
          ))}
          <label className={css.tamanhoLivre}>
            <span className="sr-only">Número de questões</span>
            <input
              className="y-campo"
              type="number"
              inputMode="numeric"
              min={min}
              max={max}
              step={passo}
              value={tamanho}
              onChange={(evento) => {
                setPreset(-1);
                setTamanho(Number(evento.currentTarget.value) || 0);
              }}
              onBlur={() => setTamanho((valor) => Math.min(max, Math.max(min, Math.round(valor / passo) * passo)))}
            />
            <span>questões</span>
          </label>
        </div>
      </div>
      <div>
        <span className="y-rotulo">Matérias</span>
        <div className={css.chips} role="group" aria-label="Matérias">
          {materiasDaCategoria(categoria).map((materia) => (
            <button
              key={materia}
              type="button"
              className={css.chip}
              aria-pressed={materias.includes(materia)}
              onClick={() => setMaterias((atual) => (atual.includes(materia) ? atual.filter((item) => item !== materia) : [...atual, materia]))}
            >
              <Ponto cor={MATERIAS[materia].cor} /> {MATERIAS[materia].nome}
            </button>
          ))}
        </div>
      </div>
      <label>
        <span className="y-rotulo">Foco (opcional)</span>
        <input className="y-campo" value={foco} maxLength={200} placeholder="Ex.: funções, genética, Era Vargas" onChange={(evento) => setFoco(evento.currentTarget.value)} />
      </label>
      <div className={css.montadorRodape}>
        <span className={css.ajuda}>
          {valido ? `${tamanho} questões · tempo sugerido ${tempoSugerido(tamanho)}` : `Escolha as matérias e de ${min} a ${max} questões.`}
          {limites ? ` · ${limites.hoje} de ${limites.porDia} provas hoje · gasta 1 pergunta` : ""}
        </span>
        <button type="button" className="y-btn y-btn--primario" disabled={!valido || enviando || ocupado || esgotou} data-carregando={enviando} onClick={() => void montar()}>
          <Sparkles size={16} aria-hidden="true" />
          {ocupado ? "Já tem uma prova sendo montada" : esgotou ? "Volte amanhã" : "Montar prova"}
        </button>
      </div>
    </section>
  );
}

function ItemProva({
  prova,
  abrir,
  continuar,
  parar,
  apagar,
}: {
  prova: ProvaPessoalPublica;
  abrir: () => void;
  continuar: () => void;
  parar: () => void;
  apagar: () => void;
}) {
  const pct = prova.tamanho ? (prova.prontas / prova.tamanho) * 100 : 0;
  const podeFazer = prova.prontas >= 5;
  const respondidas = Object.keys(lerRascunho(prova.id).respostas).length;
  const criadaEm = Date.parse(prova.criadaEm);
  const abrirMenu = useMenuContexto();
  const principais: OpcaoMenu[] = prova.entrega
    ? [{ rotulo: "Ver correção", icone: ClipboardCheck, acao: abrir }]
    : prova.status === "gerando"
      ? [{ rotulo: "Parar a montagem", icone: Pause, acao: parar }]
      : prova.status === "pronta"
        ? [{ rotulo: respondidas ? `Continuar (${respondidas} feitas)` : "Começar", icone: Play, acao: abrir }]
        : [
            { rotulo: "Continuar montando", icone: Play, acao: continuar },
            ...(podeFazer ? [{ rotulo: `Fazer com ${prova.prontas} questões`, icone: ClipboardCheck, acao: abrir }] : []),
          ];
  return (
    <article
      className={css.provaPessoal}
      data-status={prova.entrega ? "entregue" : prova.status}
      onContextMenu={abrirMenu ? (evento) => abrirMenu(evento, prova.titulo, [principais, [{ rotulo: "Apagar prova", icone: Trash2, acao: apagar, perigo: true }]]) : undefined}
    >
      <div className={css.provaPessoalTopo}>
        <div>
          <strong>{prova.titulo}</strong>
          <small>
            {dataCurta(Number.isFinite(criadaEm) ? diaEmSaoPaulo(criadaEm) : prova.criadaEm.slice(0, 10))} · {prova.materias.slice(0, 5).map(nomeDaMateria).join(", ")}{prova.materias.length > 5 ? ` e mais ${prova.materias.length - 5}` : ""}
            {prova.foco ? ` · foco: ${prova.foco}` : ""}
          </small>
        </div>
        <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label={`Apagar ${prova.titulo}`} onClick={apagar}>
          <Trash2 size={15} aria-hidden="true" />
        </button>
      </div>
      {prova.entrega ? (
        <div className={css.provaPessoalLinha}>
          <span className={css.provaNota}>{prova.entrega.acertos}/{prova.entrega.total}<small> · {Math.round((prova.entrega.acertos / Math.max(1, prova.entrega.total)) * 100)}%</small></span>
          <button type="button" className="y-btn y-btn--sm" onClick={abrir}>Ver correção</button>
        </div>
      ) : prova.status === "gerando" ? (
        <div className={css.provaPessoalLinha}>
          <div className={css.folhaProgresso}>
            <span role="status">Montando… {prova.prontas} de {prova.tamanho}</span>
            <Barra pct={pct} />
          </div>
          <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={parar}><Pause size={15} aria-hidden="true" /> Parar</button>
        </div>
      ) : prova.status === "pronta" ? (
        <div className={css.provaPessoalLinha}>
          <span className={css.ajuda}>{prova.prontas < prova.tamanho ? `Pronta com ${prova.prontas} de ${prova.tamanho} questões` : `Pronta · ${prova.prontas} questões`}</span>
          <button type="button" className="y-btn y-btn--primario y-btn--sm" onClick={abrir}>
            <Play size={15} aria-hidden="true" /> {respondidas ? `Continuar (${respondidas} feitas)` : "Começar"}
          </button>
        </div>
      ) : (
        <div className={css.provaPessoalLinha}>
          <span className={css.ajuda}>{prova.status === "parada" ? "Parada" : "A montagem não terminou"}: {prova.prontas} de {prova.tamanho} questões.</span>
          <div className={css.provaPessoalAcoes}>
            <button type="button" className="y-btn y-btn--sm" onClick={continuar}>Continuar montando</button>
            {podeFazer ? <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={abrir}>Fazer com {prova.prontas}</button> : null}
          </div>
        </div>
      )}
    </article>
  );
}

type Rascunho = { respostas: Record<string, string>; marcadas: string[]; segundos: number; atual: number };
const chaveRascunho = (id: string) => `yoka-prova-${id}`;
function lerRascunho(id: string): Rascunho {
  const vazio: Rascunho = { respostas: {}, marcadas: [], segundos: 0, atual: 0 };
  if (typeof window === "undefined") return vazio;
  try {
    const bruto = JSON.parse(localStorage.getItem(chaveRascunho(id)) ?? "null") as Partial<Rascunho> | null;
    if (!bruto) return vazio;
    return {
      respostas: bruto.respostas && typeof bruto.respostas === "object" ? bruto.respostas : {},
      marcadas: Array.isArray(bruto.marcadas) ? bruto.marcadas : [],
      segundos: Number(bruto.segundos) || 0,
      atual: Number(bruto.atual) || 0,
    };
  } catch {
    return vazio;
  }
}

function ProvaEmAndamento({
  id,
  voltar,
  revisarNoChat,
  avisar,
  aoEntregar,
}: {
  id: string;
  voltar: () => void;
  revisarNoChat: (materia: string, texto: string, origem?: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  aoEntregar: () => void;
}) {
  const [dados, setDados] = useState<ProvaAberta | null>(null);
  const [rascunho, setRascunho] = useState<Rascunho>(() => lerRascunho(id));
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);

  const sair = useRef({ voltar, avisar });
  useEffect(() => {
    sair.current = { voltar, avisar };
  });

  useEffect(() => {
    let vivo = true;
    apiPreparo.prova(id)
      .then((resposta) => vivo && setDados(resposta))
      .catch((falha) => {
        if (!vivo) return;
        sair.current.avisar(mensagemDe(falha, "Não consegui abrir a prova."), "erro");
        sair.current.voltar();
      });
    return () => {
      vivo = false;
    };
  }, [id]);

  const fazendo = Boolean(dados && !dados.correcao && dados.questoes.length);

  useEffect(() => {
    if (!fazendo) return;
    const timer = window.setInterval(() => setRascunho((atual) => ({ ...atual, segundos: atual.segundos + 1 })), 1000);
    return () => window.clearInterval(timer);
  }, [fazendo]);

  useEffect(() => {
    if (!fazendo) return;
    try {
      localStorage.setItem(chaveRascunho(id), JSON.stringify(rascunho));
    } catch {
    }
  }, [rascunho, id, fazendo]);

  if (!dados) return <Carregando />;
  if (dados.correcao) {
    return <Correcao dados={dados} correcao={dados.correcao} voltar={voltar} revisarNoChat={revisarNoChat} />;
  }
  if (!dados.questoes.length) {
    return (
      <>
        <BotaoVoltar voltar={voltar} />
        <p className={css.vazio}>A prova ainda está sendo montada. Volte em alguns minutos.</p>
      </>
    );
  }

  const entregar = async () => {
    setEnviando(true);
    try {
      const resposta = await apiPreparo.entregarProva(id, Object.entries(rascunho.respostas).map(([questao, key]) => ({ id: questao, key })), rascunho.segundos);
      try { localStorage.removeItem(chaveRascunho(id)); } catch { }
      setDados({ ...dados, prova: { ...dados.prova, entrega: resposta.entrega }, correcao: { respostas: resposta.respostas, resultados: resposta.resultados } });
      aoEntregar();
      rolarPreparoAoTopo();
      avisar(`Você acertou ${resposta.entrega.acertos} de ${resposta.entrega.total}.`, "ok");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui entregar. Suas respostas continuam guardadas aqui."), "erro");
    } finally {
      setEnviando(false);
      setConfirmar(false);
    }
  };

  return (
    <Folha
      dados={dados}
      rascunho={rascunho}
      setRascunho={setRascunho}
      voltar={voltar}
      pedirEntrega={() => setConfirmar(true)}
      confirmar={confirmar}
      fecharConfirmacao={() => setConfirmar(false)}
      entregar={() => void entregar()}
      enviando={enviando}
    />
  );
}

function BotaoVoltar({ voltar }: { voltar: () => void }) {
  return (
    <div className={css.saudacao}>
      <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={voltar}>
        <ArrowLeft size={16} aria-hidden="true" /> Minhas provas
      </button>
    </div>
  );
}

function Folha({
  dados,
  rascunho,
  setRascunho,
  voltar,
  pedirEntrega,
  confirmar,
  fecharConfirmacao,
  entregar,
  enviando,
}: {
  dados: ProvaAberta;
  rascunho: Rascunho;
  setRascunho: (mudar: (atual: Rascunho) => Rascunho) => void;
  voltar: () => void;
  pedirEntrega: () => void;
  confirmar: boolean;
  fecharConfirmacao: () => void;
  entregar: () => void;
  enviando: boolean;
}) {
  const questoes = dados.questoes;
  const atual = Math.min(Math.max(0, rascunho.atual), questoes.length - 1);
  const questao = questoes[atual]!;
  const marcada = rascunho.respostas[questao.id] ?? "";
  const respondidas = questoes.filter((item) => rascunho.respostas[item.id]).length;
  const paraRevisar = rascunho.marcadas.filter((item) => questoes.some((q) => q.id === item));
  const comDuvida = paraRevisar.includes(questao.id);
  const topoQuestao = useRef<HTMLDivElement>(null);

  const irPara = useCallback((indice: number) => {
    setRascunho((anterior) => ({ ...anterior, atual: Math.min(Math.max(0, indice), questoes.length - 1) }));
    topoQuestao.current?.scrollIntoView({ block: "nearest" });
  }, [setRascunho, questoes.length]);

  const responder = useCallback((key: string) => {
    setRascunho((anterior) => ({ ...anterior, respostas: { ...anterior.respostas, [questao.id]: key } }));
  }, [setRascunho, questao.id]);

  useEffect(() => {
    const tecla = (evento: KeyboardEvent) => {
      if (confirmar || evento.defaultPrevented || evento.ctrlKey || evento.metaKey || evento.altKey) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      const alvo = evento.target instanceof HTMLElement ? evento.target : null;
      if (alvo && (alvo.closest("[role='dialog']") || ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName) || alvo.isContentEditable)) return;
      const letra = evento.key.toUpperCase();
      if (/^[A-E]$/.test(letra) && questao.choices.some((opcao) => opcao.key === letra)) {
        evento.preventDefault();
        responder(letra);
      } else if (evento.key === "ArrowRight") {
        irPara(atual + 1);
      } else if (evento.key === "ArrowLeft") {
        irPara(atual - 1);
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [confirmar, questao, atual, responder, irPara]);

  const emBranco = questoes.length - respondidas;

  return (
    <>
      <div className={css.folhaTopo} data-fixo="true">
        <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={voltar}>
          <ArrowLeft size={16} aria-hidden="true" /> <span className={css.soLargo}>Minhas provas</span>
        </button>
        <div className={css.folhaProgresso}>
          <span>{respondidas} de {questoes.length} respondidas</span>
          <Barra pct={(respondidas / questoes.length) * 100} />
        </div>
        <span className={css.relogio} aria-label="Tempo de prova"><Clock size={14} aria-hidden="true" style={{ display: "inline-block", verticalAlign: -2 }} /> {relogio(rascunho.segundos)}</span>
        <button type="button" className="y-btn y-btn--primario y-btn--sm" onClick={pedirEntrega}>Entregar</button>
      </div>

      <div className={css.folhaLonga}>
        <article ref={topoQuestao} className={css.questao} aria-live="polite">
          <div className={css.questaoTopo}>
            <strong>
              Questão {atual + 1} de {questoes.length}
              {comDuvida ? <span className={css.bandeiraSelo}><Flag size={12} fill="currentColor" aria-hidden="true" /> Dúvida</span> : null}
            </strong>
            <span><Ponto cor={corDaMateria(questao.materia)} /> {nomeDaMateria(questao.materia)} · {questao.tema}</span>
          </div>
          <TextoRico texto={questao.stem} className={css.enunciado} />
          <div className={css.alternativas} role="radiogroup" aria-label={`Alternativas da questão ${atual + 1}`}>
            {questao.choices.map((opcao) => (
              <button
                key={opcao.key}
                type="button"
                role="radio"
                aria-checked={marcada === opcao.key}
                className={css.alternativa}
                style={{ textAlign: "left", font: "inherit", color: "inherit" }}
                data-marcada={marcada === opcao.key}
                onClick={() => responder(opcao.key)}
              >
                <span className={css.letra}>{opcao.key}</span>
                <span><TextoInline texto={opcao.label} /></span>
              </button>
            ))}
          </div>
          <div className={css.folhaNavega}>
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" disabled={atual === 0} onClick={() => irPara(atual - 1)}>
              <ArrowLeft size={15} aria-hidden="true" /> Anterior
            </button>
            <button
              type="button"
              className={`y-btn y-btn--fantasma y-btn--sm ${css.botaoDuvida}`}
              aria-pressed={comDuvida}
              onClick={() => setRascunho((anterior) => ({
                ...anterior,
                marcadas: anterior.marcadas.includes(questao.id) ? anterior.marcadas.filter((item) => item !== questao.id) : [...anterior.marcadas, questao.id],
              }))}
            >
              <Flag size={15} fill={comDuvida ? "currentColor" : "none"} aria-hidden="true" /> Marcar dúvida
            </button>
            {atual < questoes.length - 1 ? (
              <button type="button" className="y-btn y-btn--sm" onClick={() => irPara(atual + 1)}>
                Próxima <ArrowRight size={15} aria-hidden="true" />
              </button>
            ) : (
              <button type="button" className="y-btn y-btn--primario y-btn--sm" onClick={pedirEntrega}>Entregar</button>
            )}
          </div>
          <p className={`${css.ajuda} ${css.soLargo}`}>Atalhos: A a E marcam, as setas trocam de questão.</p>
        </article>

        <aside className={css.gradeQuestoes} aria-label="Todas as questões">
          <strong>Questões</strong>
          <div>
            {questoes.map((item, indice) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Questão ${indice + 1}${rascunho.respostas[item.id] ? ", respondida" : ""}${paraRevisar.includes(item.id) ? ", marcada com dúvida" : ""}`}
                aria-current={indice === atual ? "true" : undefined}
                data-respondida={Boolean(rascunho.respostas[item.id])}
                data-revisar={paraRevisar.includes(item.id)}
                style={{ "--cor": corDaMateria(item.materia) } as CSSProperties}
                onClick={() => irPara(indice)}
              >
                {indice + 1}
                {paraRevisar.includes(item.id) ? <Flag className={css.bandeira} size={11} fill="currentColor" aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
          <span className={css.ajuda}>{paraRevisar.length ? `${paraRevisar.length} com dúvida` : "Marque com a bandeira as que quer rever antes de entregar."}</span>
        </aside>
      </div>

      <Modal
        aberto={confirmar}
        fechar={fecharConfirmacao}
        titulo="Entregar a prova?"
        rodape={
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={fecharConfirmacao}>Voltar à prova</button>
            <button type="button" className="y-btn y-btn--primario" disabled={enviando} data-carregando={enviando} onClick={entregar}>Entregar</button>
          </>
        }
      >
        <p style={{ color: "var(--t2)" }}>
          {emBranco ? `${emBranco} ${emBranco === 1 ? "questão ficou" : "questões ficaram"} em branco e ${emBranco === 1 ? "conta" : "contam"} como erro. ` : "Todas respondidas. "}
          {paraRevisar.length ? `${paraRevisar.length} ${paraRevisar.length === 1 ? "está marcada" : "estão marcadas"} com dúvida. ` : ""}
          {questoes.length > ERROS_POR_ENTREGA
            ? `Depois de entregar, a correção sai na hora e até ${ERROS_POR_ENTREGA} erradas ou em branco vão para o caderno de erros (as erradas antes das em branco).`
            : "Depois de entregar, a correção sai na hora e as erradas vão para o caderno de erros."}
        </p>
      </Modal>
    </>
  );
}

function Correcao({
  dados,
  correcao,
  voltar,
  revisarNoChat,
}: {
  dados: ProvaAberta;
  correcao: NonNullable<ProvaAberta["correcao"]>;
  voltar: () => void;
  revisarNoChat: (materia: string, texto: string, origem?: string) => void;
}) {
  const [filtro, setFiltro] = useState<"erradas" | "todas">("erradas");
  const entrega = dados.prova.entrega;
  const resultados = useMemo(() => new Map(correcao.resultados.map((resultado) => [resultado.id, resultado])), [correcao]);
  const marcadas = useMemo(() => new Map(correcao.respostas.map((resposta) => [resposta.id, resposta.key ?? ""])), [correcao]);
  const erradas = dados.questoes.filter((questao) => resultados.get(questao.id)?.status !== "certa");
  const lista = filtro === "erradas" ? erradas : dados.questoes;
  const acertos = entrega?.acertos ?? dados.questoes.length - erradas.length;
  const total = entrega?.total ?? dados.questoes.length;
  const pct = total ? acertos / total : 0;
  const porMateria = [...(entrega?.porMateria ?? [])]
    .map((item) => ({ ...item, pct: item.total ? Math.round((item.acertos / item.total) * 100) : 0 }))
    .sort((a, b) => a.pct - b.pct);

  return (
    <>
      <BotaoVoltar voltar={voltar} />
      <section className={css.resultado} aria-label="Resultado">
        <Anel pct={pct * 100} valor={`${acertos}/${total}`} legenda="acertos" />
        <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0, width: "100%" }}>
          <strong style={{ fontSize: 18 }}>
            {pct >= 0.8 ? "Excelente!" : pct >= 0.6 ? "Muito bem!" : pct >= 0.4 ? "Bom caminho." : "Cada erro aqui é um ponto a menos na prova de verdade."}
          </strong>
          <span className={css.ajuda}>
            {dados.prova.titulo}
            {entrega?.segundos ? ` · tempo ${relogio(entrega.segundos)}` : ""}
            {erradas.length > ERROS_POR_ENTREGA
              ? ` · ${ERROS_POR_ENTREGA} de ${erradas.length} erradas ou em branco foram para o caderno (as erradas antes das em branco).`
              : erradas.length ? " · as erradas foram para o caderno de erros." : ""}
          </span>
          <div className={css.materias}>
            {porMateria.map((item) => (
              <div key={item.materia} className={css.materiaLinha}>
                <span>{nomeDaMateria(item.materia)}</span>
                <Barra pct={item.pct} cor={corDaMateria(item.materia)} />
                <span>{item.acertos}/{item.total}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className={css.saudacao}>
        <div><h2 style={{ fontSize: 18 }}>Correção</h2></div>
        <Segmento
          rotulo="Mostrar"
          valor={filtro}
          mudar={setFiltro}
          opcoes={[{ valor: "erradas", rotulo: `Erradas (${erradas.length})` }, { valor: "todas", rotulo: "Todas" }]}
        />
      </div>
      {!lista.length ? <p className={css.vazio}>Nenhuma errada. Que prova!</p> : null}
      {lista.map((questao) => {
        const resultado = resultados.get(questao.id);
        const marcada = marcadas.get(questao.id) ?? "";
        const numero = dados.questoes.indexOf(questao) + 1;
        const certa = questao.choices.find((opcao) => opcao.key === resultado?.answer);
        return (
          <article key={questao.id} className={css.questao} data-status={resultado?.status}>
            <div className={css.questaoTopo}>
              <strong>Questão {numero}</strong>
              <span>{nomeDaMateria(questao.materia)} · {questao.tema}</span>
            </div>
            <TextoRico texto={questao.stem} className={css.enunciado} />
            <div className={css.alternativas}>
              {questao.choices.map((opcao) => (
                <div
                  key={opcao.key}
                  className={css.alternativa}
                  data-certa={opcao.key === resultado?.answer}
                  data-errada={opcao.key === marcada && opcao.key !== resultado?.answer}
                >
                  <span className={css.letra}>{opcao.key}</span>
                  <span><TextoInline texto={opcao.label} /></span>
                </div>
              ))}
            </div>
            {resultado?.explanation ? (
              <div className={css.porque}>
                <strong>{resultado.status === "certa" ? "Certa. " : marcada ? `Você marcou ${marcada}; a certa é ${resultado.answer}. ` : `Em branco; a certa é ${resultado.answer}. `}</strong>
                <TextoInline texto={resultado.explanation} />
              </div>
            ) : null}
            {resultado?.status !== "certa" ? (
              <button
                type="button"
                className="y-btn y-btn--fantasma y-btn--sm"
                style={{ alignSelf: "flex-start" }}
                onClick={() => revisarNoChat(questao.materia, [
                  `Revisa comigo esta questão da minha prova (${nomeDaMateria(questao.materia)}, tema: ${questao.tema}). Explique o raciocínio da certa, onde eu provavelmente tropecei e me dê uma parecida para treinar.`,
                  questao.stem,
                  questao.choices.map((opcao) => `${opcao.key}) ${opcao.label}`).join("\n"),
                  `Eu marquei: ${marcada || "nada"}. A certa é ${resultado?.answer ?? ""}${certa ? `) ${certa.label}` : ""}.`,
                ].join("\n\n").slice(0, 4000), dados.prova.exame === "outro" ? dados.prova.nomeLivre : dados.prova.exame)}
              >
                <Sparkles size={15} aria-hidden="true" /> Revisar com a Yoka
              </button>
            ) : null}
          </article>
        );
      })}
    </>
  );
}
