"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Plus, Sparkles, Trash2, Wand2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo, type Calendario as DadosCalendario, type ItemProposto } from "@/lib/cliente/preparo";
import { TIPOS_ITEM, type ItemCalendario, type TipoItem } from "@/lib/diario/preparo";
import { DIAS } from "@/lib/rotina/dias";
import { IDS_MATERIA, MATERIAS } from "@/lib/vestibular/catalogo";
import { Modal } from "../../ui/modal";
import { prefereMenosMovimento } from "../../ui/movimento";
import { Carregando, ErroCarregando, Ponto, corDaMateria, diaPorExtenso, nomeDaMateria, primeiraMaiuscula } from "./comum";
import css from "./preparo.module.css";

const DIA_MS = 86_400_000;
const SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const TIPO: Record<TipoItem, string> = { estudo: "Estudo", revisao: "Revisão", simulado: "Simulado", redacao: "Redação", descanso: "Descanso" };
const nomeDoMes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

function somar(dia: string, dias: number): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

function gradeDoMes(ano: number, mes: number): { dias: string[]; de: string; ate: string } {
  const primeiro = new Date(Date.UTC(ano, mes, 1));
  const recuo = (primeiro.getUTCDay() + 6) % 7;
  const de = somar(primeiro.toISOString().slice(0, 10), -recuo);
  const ultimo = new Date(Date.UTC(ano, mes + 1, 0)).toISOString().slice(0, 10);
  const avanco = (7 - ((new Date(`${ultimo}T00:00:00Z`).getUTCDay() + 6) % 7) - 1) % 7;
  const ate = somar(ultimo, avanco);
  const total = Math.round((Date.parse(`${ate}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / DIA_MS) + 1;
  return { dias: Array.from({ length: total }, (_, i) => somar(de, i)), de, ate };
}

function diaDaSemana(dia: string): (typeof DIAS)[number] {
  return DIAS[(new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7]!;
}

type Props = {
  hoje: string;
  estudar: (materia: string, texto: string) => void;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  aoMudar: () => void;
};

export function Calendario({ hoje, estudar, avisar, aoMudar }: Props) {
  const [mes, setMes] = useState(() => ({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 }));
  const [dados, setDados] = useState<DadosCalendario | null>(null);
  const [erro, setErro] = useState("");
  const [escolhido, setEscolhido] = useState(hoje);
  const [pedindo, setPedindo] = useState(false);
  const cartaoDoDia = useRef<HTMLElement>(null);
  const grade = useMemo(() => gradeDoMes(mes.ano, mes.mes), [mes]);

  const carregar = useCallback(async () => {
    setErro("");
    try {
      setDados(await apiPreparo.calendario(grade.de, grade.ate));
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir o calendário."));
    }
  }, [grade.de, grade.ate]);

  useEffect(() => {
    let vivo = true;
    apiPreparo.calendario(grade.de, grade.ate)
      .then((resposta) => {
        if (!vivo) return;
        setDados(resposta);
        setErro("");
      })
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir o calendário.")));
    return () => {
      vivo = false;
    };
  }, [grade.de, grade.ate]);

  const porDia = useMemo(() => {
    const mapa = new Map<string, ItemCalendario[]>();
    for (const item of dados?.itens ?? []) mapa.set(item.dia, [...(mapa.get(item.dia) ?? []), item]);
    return mapa;
  }, [dados]);
  const provasPorDia = useMemo(() => new Map((dados?.provas ?? []).map((prova) => [prova.dia, prova.nome])), [dados]);
  const rotina = new Set(dados?.rotinaDias ?? []);
  const mesAtual = `${mes.ano}-${String(mes.mes + 1).padStart(2, "0")}`;
  const nomeDoMesAtual = primeiraMaiuscula(nomeDoMes.format(new Date(Date.UTC(mes.ano, mes.mes, 1))));

  const andar = (passo: number) => setMes((atual) => {
    const data = new Date(Date.UTC(atual.ano, atual.mes + passo, 1));
    return { ano: data.getUTCFullYear(), mes: data.getUTCMonth() };
  });

  const trocarItem = (novo: ItemCalendario) =>
    setDados((atual) => atual && { ...atual, itens: atual.itens.map((item) => (item.id === novo.id ? novo : item)) });

  const marcar = async (item: ItemCalendario, feito: boolean) => {
    trocarItem({ ...item, feito });
    try {
      const { item: novo } = await apiPreparo.mudarItem(item.id, { feito });
      trocarItem(novo);
      aoMudar();
    } catch (falha) {
      trocarItem(item);
      avisar(mensagemDe(falha, "Não consegui marcar."), "erro");
    }
  };

  const apagar = async (item: ItemCalendario) => {
    setDados((atual) => atual && { ...atual, itens: atual.itens.filter((existente) => existente.id !== item.id) });
    try {
      await apiPreparo.apagarItem(item.id);
      aoMudar();
    } catch (falha) {
      void carregar();
      avisar(mensagemDe(falha, "Não consegui apagar."), "erro");
    }
  };

  const itensDoDia = porDia.get(escolhido) ?? [];

  const escolher = (dia: string) => {
    setEscolhido(dia);
    const cartao = cartaoDoDia.current;
    if (!cartao || !window.matchMedia?.("(max-width: 980px)").matches) return;
    const caixa = cartao.getBoundingClientRect();
    const visivel = cartao.closest("[data-rolo-preparo]")?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
    if (caixa.top > visivel.bottom - 120 || caixa.bottom < visivel.top) {
      cartao.scrollIntoView({ block: "start", behavior: prefereMenosMovimento() ? "auto" : "smooth" });
    }
  };

  return (
    <>
      <div className={css.mesTopo}>
        <div className={css.mesNome}>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Mês anterior" onClick={() => andar(-1)}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <h2 aria-live="polite">{nomeDoMesAtual}</h2>
          <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label="Próximo mês" onClick={() => andar(1)}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
          {mesAtual !== hoje.slice(0, 7) ? (
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => {
              setMes({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 });
              setEscolhido(hoje);
            }}>Hoje</button>
          ) : null}
        </div>
        <button type="button" className="y-btn y-btn--primario y-btn--sm" onClick={() => setPedindo(true)}>
          <Wand2 size={15} aria-hidden="true" /> Pedir à Yoka
        </button>
      </div>

      {erro ? <ErroCarregando texto={erro} tentar={() => void carregar()} /> : null}

      <div className={css.calendarioCorpo}>
        <section className={css.cartao} aria-label="Mês">
          <div className={css.semanaNomes} aria-hidden="true">{SEMANA.map((nome) => <span key={nome}>{nome}</span>)}</div>
          <div className={css.mes} role="group" aria-label={nomeDoMesAtual}>
            {grade.dias.map((dia) => {
              const itens = porDia.get(dia) ?? [];
              const prova = provasPorDia.get(dia);
              return (
                <button
                  key={dia}
                  type="button"
                  className={css.dia}
                  data-fora={!dia.startsWith(mesAtual)}
                  data-hoje={dia === hoje}
                  data-escolhido={dia === escolhido}
                  data-rotina={rotina.size === 0 || rotina.has(diaDaSemana(dia))}
                  aria-label={`${diaPorExtenso(dia)}${dia === hoje ? ", hoje" : ""}${prova ? `, prova ${prova}` : ""}, ${itens.length} ${itens.length === 1 ? "item" : "itens"}`}
                  aria-pressed={dia === escolhido}
                  aria-current={dia === hoje ? "date" : undefined}
                  onClick={() => escolher(dia)}
                >
                  <span className={css.diaNumero}>{Number(dia.slice(8))}</span>
                  {prova ? <span className={css.diaProva}>{prova}</span> : null}
                  <span className={css.diaItens}>
                    {itens.slice(0, 3).map((item) => (
                      <span key={item.id} className={css.diaItem} data-feito={item.feito}>
                        <Ponto cor={item.tipo === "descanso" ? "var(--t3)" : item.tipo === "simulado" ? "var(--rosa)" : corDaMateria(item.materia)} />
                        <span>{item.titulo}</span>
                      </span>
                    ))}
                  </span>
                  {itens.length > 3 ? <span className={css.diaMais}>+{itens.length - 3}</span> : null}
                </button>
              );
            })}
          </div>
          <div className={css.legenda} style={{ marginTop: 12 }}>
            <span><Ponto cor="var(--rosa)" /> Prova ou simulado</span>
            <span><Ponto cor="var(--roxo)" /> Cor da matéria</span>
            {rotina.size ? <span>Dias mais escuros ficam fora da sua rotina</span> : null}
          </div>
        </section>

        <section ref={cartaoDoDia} className={css.cartao} aria-label="Dia escolhido">
          <div className={css.cartaoTopo}>
            <h2 className={css.cartaoTitulo}><CalendarDays size={17} aria-hidden="true" /> {diaPorExtenso(escolhido)}</h2>
          </div>
          {provasPorDia.get(escolhido) ? <p className={css.contagem} data-perto="true" style={{ marginBottom: 10 }}>Dia da prova: {provasPorDia.get(escolhido)}</p> : null}
          {!dados && !erro ? <Carregando /> : itensDoDia.length ? (
            <div className={css.agenda}>
              {itensDoDia.map((item) => (
                <div key={item.id} className={css.agendaItem} data-painel="true" data-feito={item.feito}>
                  <input type="checkbox" className={css.caixa} checked={item.feito} aria-label={`Feito: ${item.titulo}`} onChange={(evento) => void marcar(item, evento.currentTarget.checked)} />
                  <span className={css.agendaTexto}>
                    <span className={css.agendaTitulo}>{item.titulo}</span>
                    <span className={css.agendaMeta}>
                      {TIPO[item.tipo]}{item.materia ? ` · ${nomeDaMateria(item.materia)}` : ""}{item.minutos ? ` · ${item.minutos} min` : ""}{item.origem === "yoka" ? " · pela Yoka" : ""}
                    </span>
                    {item.materia && item.tipo !== "descanso" && !item.feito ? (
                      <button type="button" className={css.cartaoAcao} aria-label={`Estudar agora: ${item.titulo}`} onClick={() => estudar(item.materia, `Vamos estudar agora: ${item.titulo}.`)}>
                        <Sparkles size={14} aria-hidden="true" /> Estudar agora
                      </button>
                    ) : null}
                  </span>
                  <button type="button" className="y-btn y-btn--fantasma y-btn--icone y-btn--sm" aria-label={`Apagar ${item.titulo}`} onClick={() => void apagar(item)}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : dados ? (
            <p className={css.ajuda} style={{ marginBottom: 12 }}>Nada marcado neste dia.</p>
          ) : null}
          <NovoItem
            dia={escolhido}
            cheio={itensDoDia.length >= 4}
            criado={(item) => {
              setDados((atual) => atual && { ...atual, itens: [...atual.itens, item] });
              aoMudar();
            }}
            avisar={avisar}
          />
        </section>
      </div>

      <PedirYoka
        aberto={pedindo}
        fechar={() => setPedindo(false)}
        hoje={hoje}
        aplicado={() => {
          void carregar();
          aoMudar();
        }}
        avisar={avisar}
      />
    </>
  );
}

function NovoItem({ dia, cheio, criado, avisar }: { dia: string; cheio: boolean; criado: (item: ItemCalendario) => void; avisar: Props["avisar"] }) {
  const [titulo, setTitulo] = useState("");
  const [materia, setMateria] = useState("");
  const [tipo, setTipo] = useState<TipoItem>("estudo");
  const [minutos, setMinutos] = useState("45");
  const [enviando, setEnviando] = useState(false);

  const criar = async () => {
    if (!titulo.trim()) return;
    setEnviando(true);
    try {
      const { item } = await apiPreparo.criarItem({ dia, titulo, materia, tipo, minutos: Number(minutos) || null });
      criado(item);
      setTitulo("");
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui adicionar."), "erro");
    } finally {
      setEnviando(false);
    }
  };

  if (cheio) return <p className={css.ajuda}>Este dia já tem 4 itens. Escolha outro dia para não pesar.</p>;
  return (
    <form className={css.form} onSubmit={(evento) => { evento.preventDefault(); void criar(); }} style={{ marginTop: 14 }}>
      <label>
        <span className="y-rotulo">Adicionar neste dia</span>
        <input className="y-campo" value={titulo} maxLength={80} placeholder="Ex.: Exercícios de estequiometria" onChange={(evento) => setTitulo(evento.currentTarget.value)} />
      </label>
      <div className={css.formLinha}>
        <select className="y-campo" value={materia} aria-label="Matéria" onChange={(evento) => setMateria(evento.currentTarget.value)}>
          <option value="">Sem matéria</option>
          {IDS_MATERIA.map((id) => <option key={id} value={id}>{MATERIAS[id].nome}</option>)}
        </select>
        <select className="y-campo" value={tipo} aria-label="Tipo" onChange={(evento) => setTipo(evento.currentTarget.value as TipoItem)}>
          {TIPOS_ITEM.map((valor) => <option key={valor} value={valor}>{TIPO[valor]}</option>)}
        </select>
      </div>
      <div className={css.formLinha}>
        <select className="y-campo" value={minutos} aria-label="Duração" onChange={(evento) => setMinutos(evento.currentTarget.value)}>
          {["20", "30", "45", "60", "90", "120"].map((valor) => <option key={valor} value={valor}>{valor} min</option>)}
        </select>
        <button type="submit" className="y-btn y-btn--suave" disabled={!titulo.trim() || enviando} data-carregando={enviando}>
          <Plus size={15} aria-hidden="true" /> Adicionar
        </button>
      </div>
    </form>
  );
}

const PERIODOS = [
  { id: "semana", rotulo: "Próximos 7 dias", dias: 6 },
  { id: "mes", rotulo: "Próximas 4 semanas", dias: 27 },
  { id: "dois", rotulo: "Próximos 2 meses", dias: 59 },
] as const;

function PedirYoka({ aberto, fechar, hoje, aplicado, avisar }: { aberto: boolean; fechar: () => void; hoje: string; aplicado: () => void; avisar: Props["avisar"] }) {
  const [pedido, setPedido] = useState("");
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]["id"]>("mes");
  const [proposta, setProposta] = useState<{ resumo: string; itens: ItemProposto[] } | null>(null);
  const [substituir, setSubstituir] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const ate = somar(hoje, PERIODOS.find((item) => item.id === periodo)!.dias);

  const sair = () => {
    setProposta(null);
    fechar();
  };

  const gerar = async () => {
    setOcupado(true);
    try {
      setProposta(await apiPreparo.proporCalendario(pedido, hoje, ate));
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui montar o plano."), "erro");
    } finally {
      setOcupado(false);
    }
  };

  const aplicar = async () => {
    if (!proposta) return;
    setOcupado(true);
    try {
      const { criados } = await apiPreparo.aplicarCalendario(proposta.itens, hoje, ate, substituir);
      avisar(`${criados} ${criados === 1 ? "item entrou" : "itens entraram"} no seu calendário.`, "ok");
      aplicado();
      sair();
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui aplicar o plano."), "erro");
    } finally {
      setOcupado(false);
    }
  };

  const porDia = useMemo(() => {
    const mapa = new Map<string, ItemProposto[]>();
    for (const item of proposta?.itens ?? []) mapa.set(item.dia, [...(mapa.get(item.dia) ?? []), item]);
    return [...mapa.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [proposta]);

  return (
    <Modal
      aberto={aberto}
      fechar={sair}
      tamanho="largo"
      icone={<Wand2 size={18} aria-hidden="true" />}
      titulo={proposta ? "Prévia do plano" : "Peça um plano de estudo"}
      rodape={proposta ? (
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={() => setProposta(null)}>Pedir de outro jeito</button>
          <button type="button" className="y-btn y-btn--primario" disabled={ocupado || !proposta.itens.length} data-carregando={ocupado} onClick={() => void aplicar()}>
            Aplicar {proposta.itens.length} {proposta.itens.length === 1 ? "item" : "itens"}
          </button>
        </>
      ) : (
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={sair}>Cancelar</button>
          <button type="button" className="y-btn y-btn--primario" disabled={ocupado} data-carregando={ocupado} onClick={() => void gerar()}>
            <Wand2 size={15} aria-hidden="true" /> Gerar prévia
          </button>
        </>
      )}
    >
      {proposta ? (
        <div className={css.passo}>
          {proposta.resumo ? <p className={css.ajuda}>{proposta.resumo}</p> : null}
          {proposta.itens.length ? (
            <div className={css.proposta}>
              {porDia.map(([dia, itens]) => (
                <div key={dia}>
                  <div className={css.propostaDia}>{diaPorExtenso(dia)}</div>
                  {itens.map((item, i) => (
                    <div key={i} className={css.agendaItem} style={{ marginTop: 4 }}>
                      <Ponto cor={item.tipo === "simulado" ? "var(--rosa)" : corDaMateria(item.materia ?? "")} />
                      <span className={css.agendaTitulo}>{item.titulo}</span>
                      <span className={css.agendaMeta}>{TIPO[item.tipo]}{item.minutos ? ` · ${item.minutos} min` : ""}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : <p className={css.vazio}>A Yoka não montou itens para esse pedido. Tente pedir de outro jeito.</p>}
          <label className="y-interruptor">
            <input type="checkbox" role="switch" checked={substituir} onChange={(evento) => setSubstituir(evento.currentTarget.checked)} />
            <span className="y-interruptor-trilho" aria-hidden="true" />
            <span>Trocar o plano anterior da Yoka neste período (o que você marcou fica)</span>
          </label>
        </div>
      ) : (
        <div className={css.passo}>
          <label>
            <span className="y-rotulo">O que você quer? (opcional)</span>
            <textarea
              className="y-campo"
              rows={3}
              maxLength={500}
              value={pedido}
              placeholder="Ex.: foco em matemática e física, estudo só à noite, uma redação por semana"
              onChange={(evento) => setPedido(evento.currentTarget.value)}
            />
          </label>
          <div className={css.chips} role="group" aria-label="Período">
            {PERIODOS.map((item) => (
              <button key={item.id} type="button" className={css.chip} aria-pressed={periodo === item.id} onClick={() => setPeriodo(item.id)}>{item.rotulo}</button>
            ))}
          </div>
          <p className={css.ajuda}>A Yoka usa suas provas, as matérias em que você mais erra e os dias da sua rotina. Você vê a prévia antes de aplicar. Gasta 1 pergunta do dia.</p>
        </div>
      )}
    </Modal>
  );
}
