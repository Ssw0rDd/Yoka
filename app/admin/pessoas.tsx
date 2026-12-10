"use client";

import { CalendarPlus, ChevronDown, History, LogOut, MessageSquareText, Pause, Play, RotateCcw, Search, X } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { LIMITE_LOTE, type AcaoLote } from "@/lib/admin/lote";
import type { Nivel } from "@/lib/admin/nivel";
import type { IdPlano } from "@/lib/planos/planos";
import { useAvisos } from "@/app/ui/avisos";
import { Modal } from "@/app/ui/modal";
import { ErroAdmin, mensagemAdmin, pedirAdmin, useRecurso } from "./api";
import { COR_PLANO, dia, idCurto, NOME_PLANO, quando } from "./formato";
import { ACOES_DO_LOTE, DialogoLote } from "./lote";
import { MenuLinha } from "./menu";
import { DetalhePessoa } from "./pessoa-detalhe";
import { BotaoExportar, ContadorCaracteres, DialogoConfirmar, EscolhaNivel, Esqueleto, ErroCarga, Paginacao } from "./partes";
import type { Pagina, PessoaAdmin } from "./tipos";
import estilo from "./admin.module.css";

const TAMANHO = 12;
const PLANOS: IdPlano[] = ["livre", "estudo", "foco", "tutor"];

type Dialogo =
  | { tipo: "pausar"; pessoa: PessoaAdmin }
  | { tipo: "recado"; pessoa: PessoaAdmin }
  | { tipo: "revogar"; pessoa: PessoaAdmin }
  | { tipo: "plano"; pessoa: PessoaAdmin; plano: IdPlano }
  | null;

function Inicial({ nome }: { nome: string }) {
  const letra = (nome.trim()[0] ?? "?").toLocaleUpperCase("pt-BR");
  return <span className="y-avatar" aria-hidden="true">{letra}</span>;
}

function Validade({ pessoa }: { pessoa: PessoaAdmin }) {
  if (pessoa.planoAtual === "livre") {
    if (pessoa.plano !== "livre" && pessoa.planoAte) {
      return <span className={estilo.textoFraco}>{NOME_PLANO[pessoa.plano]} expirou {dia(pessoa.planoAte)}</span>;
    }
    return <span className={estilo.textoFraco}>Sem prazo</span>;
  }
  return <span className={estilo.validade}>até {dia(pessoa.planoAte)}</span>;
}

export function AbaPessoas({ adminId, aoMudar }: { adminId: string; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [pagina, setPagina] = useState(1);
  const [ocupado, setOcupado] = useState<Record<string, string>>({});
  const [piscar, setPiscar] = useState<{ id: string; n: number } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [detalhe, setDetalhe] = useState<PessoaAdmin | null>(null);
  const [selecionadas, setSelecionadas] = useState<string[]>([]);
  const [nomesSelecionados, setNomesSelecionados] = useState<Record<string, string>>({});
  const [lote, setLote] = useState<AcaoLote | null>(null);

  const url = `/api/admin/pessoas?pagina=${pagina}&tamanho=${TAMANHO}${termo ? `&q=${encodeURIComponent(termo)}` : ""}`;
  const lista = useRecurso<Pagina<PessoaAdmin>>(url);
  const { recarregar } = lista;

  useEffect(() => {
    const limpo = busca.trim().slice(0, 100);
    if (limpo === termo) return;
    const espera = window.setTimeout(() => {
      setTermo(limpo);
      setPagina(1);
    }, 320);
    return () => window.clearTimeout(espera);
  }, [busca, termo]);

  const fecharMenu = useCallback(() => setMenu(null), []);

  const agir = useCallback(async (pessoa: PessoaAdmin, chave: string, executar: () => Promise<unknown>, sucesso: string) => {
    setOcupado((atual) => ({ ...atual, [pessoa.id]: chave }));
    try {
      await executar();
      avisar(sucesso, "ok");
      setPiscar((atual) => ({ id: pessoa.id, n: (atual?.n ?? 0) + 1 }));
      recarregar();
      aoMudar();
      return true;
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
      if (erro instanceof ErroAdmin && erro.status === 409) recarregar();
      return false;
    } finally {
      setOcupado((atual) => {
        const proximo = { ...atual };
        delete proximo[pessoa.id];
        return proximo;
      });
    }
  }, [avisar, recarregar, aoMudar]);

  const patch = (pessoa: PessoaAdmin, corpo: Record<string, unknown>) =>
    pedirAdmin(`/api/admin/pessoas/${encodeURIComponent(pessoa.id)}`, { method: "PATCH", corpo });

  const dados = lista.dados;
  const escolhidas = new Set(selecionadas);
  const idsDaPagina = dados?.itens.map((pessoa) => pessoa.id) ?? [];
  const naPagina = idsDaPagina.filter((id) => escolhidas.has(id)).length;
  const paginaToda = idsDaPagina.length > 0 && naPagina === idsDaPagina.length;

  function marcar(pessoas: PessoaAdmin[], ligar: boolean) {
    if (ligar) {
      const novas = pessoas.filter((pessoa) => !escolhidas.has(pessoa.id));
      if (selecionadas.length + novas.length > LIMITE_LOTE) {
        avisar(`Dá para escolher até ${LIMITE_LOTE} pessoas por lote.`, "erro");
        return;
      }
      setSelecionadas([...selecionadas, ...novas.map((pessoa) => pessoa.id)]);
      setNomesSelecionados((atual) => ({ ...atual, ...Object.fromEntries(novas.map((pessoa) => [pessoa.id, pessoa.nome || pessoa.email || pessoa.id])) }));
    } else {
      const sair = new Set(pessoas.map((pessoa) => pessoa.id));
      setSelecionadas(selecionadas.filter((id) => !sair.has(id)));
    }
  }

  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Pessoas e planos</h2>
          <p>Troque plano, estenda validade, zere a cota, pause ou mande um recado. Clique no nome para ver os registros.</p>
        </div>
        {dados ? <span className={estilo.contagem}>{dados.total} {dados.total === 1 ? "pessoa" : "pessoas"}{termo ? ` para “${termo}”` : ""}</span> : null}
      </div>

      <div className={estilo.barraFerramentas}>
        <label className={estilo.busca}>
          <span className="sr-only">Buscar por nome, e-mail ou ID</span>
          <Search size={16} aria-hidden="true" />
          <input
            className="y-campo"
            type="search"
            placeholder="Buscar por nome, e-mail ou ID"
            value={busca}
            maxLength={100}
            onChange={(evento) => setBusca(evento.currentTarget.value)}
          />
        </label>
        <BotaoExportar recurso="pessoas" termo={termo} />
      </div>

      <div className={estilo.tabelaCaixa}>
        {!dados && lista.carregando ? <Esqueleto linhas={6} /> : null}
        {!dados && lista.erro ? <ErroCarga mensagem={lista.erro} tentar={recarregar} /> : null}
        {dados ? (
          <>
            <div className={estilo.tabelaRolagem}>
              <table className={`${estilo.tabela} ${estilo.tabelaPessoas}`} aria-busy={lista.carregando}>
                <thead>
                  <tr>
                    <th scope="col" className={estilo.colunaMarca}>
                      <input
                        type="checkbox"
                        className={estilo.marca}
                        aria-label={paginaToda ? "Desmarcar todas desta página" : "Marcar todas desta página"}
                        checked={paginaToda}
                        ref={(caixa) => {
                          if (caixa) caixa.indeterminate = naPagina > 0 && !paginaToda;
                        }}
                        disabled={idsDaPagina.length === 0}
                        onChange={(evento) => marcar(dados.itens, evento.currentTarget.checked)}
                      />
                    </th>
                    <th scope="col">Pessoa</th>
                    <th scope="col">Plano</th>
                    <th scope="col">Cota hoje</th>
                    <th scope="col">Validade</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span className="sr-only">Ações</span></th>
                  </tr>
                </thead>
                <tbody>
                  {dados.itens.length === 0 ? (
                    <tr><td colSpan={7} className={estilo.vazioLinha} data-rotulo="">{termo ? "Ninguém com esse nome, e-mail ou ID." : "Nenhuma conta ainda."}</td></tr>
                  ) : null}
                  {dados.itens.map((pessoa, indice) => {
                    const euMesmo = pessoa.id === adminId;
                    const acao = ocupado[pessoa.id];
                    const fracao = pessoa.tetoHoje ? Math.min(1, pessoa.usadasHoje / pessoa.tetoHoje) : 0;
                    const brilha = piscar?.id === pessoa.id;
                    return (
                      <tr
                        key={brilha ? `${pessoa.id}-${piscar.n}` : pessoa.id}
                        className={`${estilo.linha} ${brilha ? estilo.piscar : ""}`}
                        style={{ "--i": indice } as CSSProperties}
                        data-marcada={escolhidas.has(pessoa.id)}
                        data-menu={menu === pessoa.id || undefined}
                      >
                        <td data-rotulo="" className={estilo.colunaMarca}>
                          <input
                            type="checkbox"
                            className={estilo.marca}
                            aria-label={`Selecionar ${pessoa.nome || pessoa.email || "pessoa sem nome"}`}
                            checked={escolhidas.has(pessoa.id)}
                            onChange={(evento) => marcar([pessoa], evento.currentTarget.checked)}
                          />
                        </td>
                        <td data-rotulo="">
                          <button
                            type="button"
                            className={`${estilo.pessoa} ${estilo.pessoaBotao}`}
                            onClick={() => setDetalhe(pessoa)}
                            aria-label={`Ver detalhes e registros de ${pessoa.nome || pessoa.email || "pessoa sem nome"}`}
                          >
                            <Inicial nome={pessoa.nome || pessoa.email} />
                            <span className={estilo.pessoaTexto}>
                              <strong>{pessoa.nome || "Sem nome"}{euMesmo ? <span className={estilo.voce}>você</span> : null}</strong>
                              <span className={estilo.pessoaEmail}>
                                <span title={pessoa.email || undefined}>{pessoa.email || "sem e-mail"}</span>
                                <code title={pessoa.id}>{idCurto(pessoa.id)}</code>
                              </span>
                            </span>
                          </button>
                        </td>
                        <td data-rotulo="Plano">
                          <span className="y-badge" data-cor={pessoa.planoAtual}>{NOME_PLANO[pessoa.planoAtual]}</span>
                        </td>
                        <td data-rotulo="Cota hoje">
                          <div className={estilo.cota}>
                            <span>{pessoa.usadasHoje}/{pessoa.tetoHoje}</span>
                            <div className="y-medidor" aria-hidden="true">
                              <span style={{ "--valor": fracao, "--medidor-cor": fracao >= 1 ? "var(--rosa)" : COR_PLANO[pessoa.planoAtual] } as CSSProperties} />
                            </div>
                          </div>
                        </td>
                        <td data-rotulo="Validade"><Validade pessoa={pessoa} /></td>
                        <td data-rotulo="Status">
                          {pessoa.bloqueada ? (
                            <span className="y-badge" data-cor="vermelho" title={[pessoa.motivoBloqueio, pessoa.bloqueadaAte ? `até ${quando(pessoa.bloqueadaAte)}` : "sem prazo"].filter(Boolean).join(" · ")}>
                              Pausada
                            </span>
                          ) : (
                            <span className="y-badge" data-cor="verde">Ativa</span>
                          )}
                        </td>
                        <td data-rotulo="">
                          <div className={estilo.acoesLinha}>
                            <label className="y-select">
                              <span className="sr-only">Plano de {pessoa.nome || pessoa.email}</span>
                              <select
                                className={`y-campo ${estilo.planoSelect}`}
                                value={pessoa.planoAtual}
                                disabled={Boolean(acao)}
                                onChange={(evento) => {
                                  const plano = evento.currentTarget.value as IdPlano;
                                  if (plano !== pessoa.planoAtual) setDialogo({ tipo: "plano", pessoa, plano });
                                }}
                              >
                                {PLANOS.map((plano) => <option key={plano} value={plano}>{NOME_PLANO[plano]}</option>)}
                              </select>
                              <ChevronDown size={14} aria-hidden="true" />
                            </label>
                            <button
                              type="button"
                              className="y-btn y-btn--sm"
                              data-carregando={acao === "dias"}
                              disabled={Boolean(acao) || pessoa.planoAtual === "livre"}
                              title={pessoa.planoAtual === "livre" ? "O plano Livre não tem validade" : "Estender 30 dias"}
                              onClick={() => void agir(
                                pessoa,
                                "dias",
                                () => patch(pessoa, { dias: 30, planoAteEsperado: pessoa.planoAte ?? null }),
                                "Validade estendida em 30 dias.",
                              )}
                            >
                              <CalendarPlus size={14} aria-hidden="true" /> <span className={estilo.rotuloAcao}>+30 dias</span>
                            </button>
                            <MenuLinha
                              rotulo={`Mais ações para ${pessoa.nome || pessoa.email}`}
                              aberto={menu === pessoa.id}
                              alternar={() => setMenu((atual) => (atual === pessoa.id ? null : pessoa.id))}
                              fechar={fecharMenu}
                            >
                              <button type="button" role="menuitem" onClick={() => setDetalhe(pessoa)}>
                                <History size={15} aria-hidden="true" /> Ver registros
                              </button>
                              <button type="button" role="menuitem" disabled={Boolean(acao) || pessoa.usadasHoje === 0}
                                onClick={() => void agir(pessoa, "zerar", () => patch(pessoa, { zerar: true }), "Cota de hoje zerada.")}>
                                <RotateCcw size={15} aria-hidden="true" />
                                <span className={estilo.menuTexto}>Zerar cota de hoje{pessoa.usadasHoje === 0 ? <small>Nada usado hoje</small> : null}</span>
                              </button>
                              {pessoa.bloqueada ? (
                                <button type="button" role="menuitem" disabled={Boolean(acao)}
                                  onClick={() => void agir(pessoa, "pausa", () => patch(pessoa, { bloqueada: false }), "Pausa encerrada.")}>
                                  <Play size={15} aria-hidden="true" /> Despausar
                                </button>
                              ) : (
                                <button type="button" role="menuitem" disabled={Boolean(acao) || euMesmo}
                                  onClick={() => setDialogo({ tipo: "pausar", pessoa })}>
                                  <Pause size={15} aria-hidden="true" />
                                  <span className={estilo.menuTexto}>Pausar conta…{euMesmo ? <small>Você não pausa a própria conta</small> : null}</span>
                                </button>
                              )}
                              <button type="button" role="menuitem" disabled={Boolean(acao)} onClick={() => setDialogo({ tipo: "recado", pessoa })}>
                                <MessageSquareText size={15} aria-hidden="true" /> Recado individual…
                              </button>
                              <div role="separator" className={estilo.menuSeparador} />
                              <button type="button" role="menuitem" className={estilo.menuPerigo} disabled={Boolean(acao) || euMesmo}
                                onClick={() => setDialogo({ tipo: "revogar", pessoa })}>
                                <LogOut size={15} aria-hidden="true" />
                                <span className={estilo.menuTexto}>Encerrar sessões…{euMesmo ? <small>Use Sair para encerrar a sua sessão</small> : null}</span>
                              </button>
                            </MenuLinha>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Paginacao pagina={dados.pagina} paginas={dados.paginas} total={dados.total} mudar={setPagina} rotulo="pessoas" />
          </>
        ) : null}
      </div>

      {selecionadas.length > 0 ? (
        <div className={`${estilo.barraLote} y-aparece`} role="region" aria-label="Ações em lote">
          <strong aria-live="polite">{selecionadas.length === 1 ? "1 selecionada" : `${selecionadas.length} selecionadas`}</strong>
          <div className={estilo.barraLoteAcoes}>
            {ACOES_DO_LOTE.map(({ acao, rotulo, Icone }) => (
              <button key={acao} type="button" className="y-btn y-btn--sm" onClick={() => setLote(acao)}>
                <Icone size={14} aria-hidden="true" /> {rotulo}…
              </button>
            ))}
            <button type="button" className="y-btn y-btn--fantasma y-btn--sm" onClick={() => setSelecionadas([])}>
              <X size={14} aria-hidden="true" /> Limpar
            </button>
          </div>
        </div>
      ) : null}

      {detalhe ? <DetalhePessoa key={detalhe.id} pessoa={detalhe} fechar={() => setDetalhe(null)} aoMudar={() => { recarregar(); aoMudar(); }} /> : null}
      {lote ? (
        <DialogoLote
          acao={lote}
          ids={selecionadas}
          nomes={nomesSelecionados}
          fechar={() => setLote(null)}
          concluir={(pendentes) => {
            setSelecionadas(pendentes);
            recarregar();
            aoMudar();
          }}
        />
      ) : null}
      {dialogo?.tipo === "pausar" ? (
        <DialogoPausa
          pessoa={dialogo.pessoa}
          fechar={() => setDialogo(null)}
          confirmar={(motivo, horas) => agir(dialogo.pessoa, "pausa", () => patch(dialogo.pessoa, { bloqueada: true, motivo, horas }), "Conta pausada.")}
        />
      ) : null}
      {dialogo?.tipo === "recado" ? (
        <DialogoRecado
          pessoa={dialogo.pessoa}
          fechar={() => setDialogo(null)}
          confirmar={(texto, horas, nivel) => agir(
            dialogo.pessoa,
            "recado",
            () => pedirAdmin(`/api/admin/pessoas/${encodeURIComponent(dialogo.pessoa.id)}/recado`, { method: "POST", corpo: { texto, horas, nivel } }),
            "Recado enviado.",
          )}
        />
      ) : null}
      {dialogo?.tipo === "plano" ? (
        <DialogoConfirmar
          titulo="Trocar o plano"
          texto={`${dialogo.pessoa.nome || dialogo.pessoa.email} passa do ${NOME_PLANO[dialogo.pessoa.planoAtual]} para o ${NOME_PLANO[dialogo.plano]}.`}
          acao={`Passar para o ${NOME_PLANO[dialogo.plano]}`}
          tom="primario"
          fechar={() => setDialogo(null)}
          confirmar={() => agir(
            dialogo.pessoa,
            "plano",
            () => patch(dialogo.pessoa, { plano: dialogo.plano }),
            `${dialogo.pessoa.nome || "Pessoa"} agora está no ${NOME_PLANO[dialogo.plano]}.`,
          )}
        />
      ) : null}
      {dialogo?.tipo === "revogar" ? (
        <DialogoConfirmar
          titulo="Encerrar sessões"
          texto={`${dialogo.pessoa.nome || dialogo.pessoa.email} vai precisar entrar de novo em todos os aparelhos. O estudo guardado continua.`}
          acao="Encerrar sessões"
          fechar={() => setDialogo(null)}
          confirmar={() => agir(
            dialogo.pessoa,
            "sessao",
            () => pedirAdmin(`/api/admin/pessoas/${encodeURIComponent(dialogo.pessoa.id)}/sessao`, { method: "POST" }),
            "Sessões encerradas.",
          )}
        />
      ) : null}
    </div>
  );
}

function DialogoPausa({ pessoa, fechar, confirmar }: {
  pessoa: PessoaAdmin;
  fechar: () => void;
  confirmar: (motivo: string, horas: number | null) => Promise<boolean>;
}) {
  const [motivo, setMotivo] = useState("");
  const [horas, setHoras] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [abertoEm] = useState(() => Date.now());
  const horasNumero = horas.trim() ? Number(horas) : null;
  const horasRuins = horasNumero !== null && (!Number.isInteger(horasNumero) || horasNumero < 1 || horasNumero > 8760);

  return (
    <Modal
      aberto
      fechar={fechar}
      titulo={`Pausar ${pessoa.nome || pessoa.email}`}
      rodape={(
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={fechar}>Cancelar</button>
          <button
            type="submit"
            form="form-pausa"
            className="y-btn y-btn--rosa"
            data-carregando={enviando}
            disabled={horasRuins || enviando}
          >
            <Pause size={16} aria-hidden="true" /> Pausar conta
          </button>
        </>
      )}
    >
      <p className={estilo.modalTexto}>A pessoa continua logada e vê a tela da equipe com o motivo. Chat, voz, plano e foto ficam recusados até a pausa acabar.</p>
      <form
        id="form-pausa"
        className={estilo.form}
        onSubmit={async (evento) => {
          evento.preventDefault();
          if (horasRuins) return;
          setEnviando(true);
          const ok = await confirmar(motivo.trim(), horasNumero);
          setEnviando(false);
          if (ok) fechar();
        }}
      >
        <div>
          <label className="y-rotulo" htmlFor="pausa-motivo">Motivo (opcional)</label>
          <textarea id="pausa-motivo" className="y-campo" rows={3} maxLength={180} value={motivo} onChange={(evento) => setMotivo(evento.currentTarget.value)} placeholder="Ex.: revisão de pagamento em andamento." />
          <ContadorCaracteres texto={motivo} minimo={0} maximo={180} />
        </div>
        <div>
          <label className="y-rotulo" htmlFor="pausa-horas">Prazo em horas (opcional)</label>
          <input id="pausa-horas" className="y-campo" type="number" min={1} max={8760} step={1} inputMode="numeric" value={horas} aria-invalid={horasRuins}
            onChange={(evento) => setHoras(evento.currentTarget.value)} placeholder="Em branco: só a equipe solta" />
          <p className="y-ajuda">{horasRuins ? "Use de 1 hora a 8760 horas (um ano)." : horasNumero ? `Libera sozinha em ${quando(new Date(abertoEm + horasNumero * 3_600_000).toISOString())}.` : "Sem prazo, a pausa só acaba quando a equipe soltar."}</p>
        </div>
      </form>
    </Modal>
  );
}

function DialogoRecado({ pessoa, fechar, confirmar }: {
  pessoa: PessoaAdmin;
  fechar: () => void;
  confirmar: (texto: string, horas: number, nivel: Nivel) => Promise<boolean>;
}) {
  const [texto, setTexto] = useState("");
  const [horas, setHoras] = useState("24");
  const [nivel, setNivel] = useState<Nivel>("info");
  const [enviando, setEnviando] = useState(false);
  const n = texto.trim().length;
  const horasNumero = Number(horas);
  const valido = n >= 4 && n <= 140 && Number.isFinite(horasNumero) && horasNumero >= 1 && horasNumero <= 168;

  return (
    <Modal
      aberto
      fechar={fechar}
      titulo={`Recado para ${pessoa.nome || pessoa.email}`}
      rodape={(
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={fechar}>Cancelar</button>
          <button type="submit" form="form-recado" className="y-btn y-btn--primario" data-carregando={enviando} disabled={!valido || enviando}>
            <MessageSquareText size={16} aria-hidden="true" /> Enviar recado
          </button>
        </>
      )}
    >
      <form
        id="form-recado"
        className={estilo.form}
        onSubmit={async (evento) => {
          evento.preventDefault();
          if (!valido) return;
          setEnviando(true);
          const ok = await confirmar(texto.trim(), horasNumero, nivel);
          setEnviando(false);
          if (ok) fechar();
        }}
      >
        <p className={estilo.modalTexto}>Aparece só na tela dessa pessoa, até o prazo acabar.</p>
        <div>
          <label className="y-rotulo" htmlFor="recado-texto">Texto</label>
          <textarea id="recado-texto" className="y-campo" rows={3} maxLength={140} value={texto} onChange={(evento) => setTexto(evento.currentTarget.value)} placeholder="De 4 a 140 caracteres, sem HTML." />
          <ContadorCaracteres texto={texto} minimo={4} maximo={140} />
        </div>
        <div className={estilo.formLinha}>
          <div>
            <span className="y-rotulo">Nível</span>
            <EscolhaNivel valor={nivel} mudar={setNivel} />
          </div>
          <div>
            <label className="y-rotulo" htmlFor="recado-horas">Fica por (horas)</label>
            <input id="recado-horas" className="y-campo" type="number" min={1} max={168} value={horas} onChange={(evento) => setHoras(evento.currentTarget.value)} />
          </div>
        </div>
      </form>
    </Modal>
  );
}

export { DialogoConfirmar };
