"use client";

import { ArrowLeft, CheckCircle2, Eye, EyeOff, FileUp, Library, RotateCw, Square, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiAcervo, type DetalheDoPainel, type ItemDoPainel, type LimitesDoAcervo, type QuestaoDoPainel } from "@/lib/cliente/livraria";
import { EXAMES, MATERIAS, type IdMateria } from "@/lib/vestibular/catalogo";
import { useAvisos } from "@/app/ui/avisos";
import { Segmento } from "@/app/ui/segmento";
import type { StatusAcervo } from "@/lib/livraria/tipos";
import { quando } from "./formato";
import { DialogoConfirmar, ErroCarga, Esqueleto, Vazio } from "./partes";
import estilo from "./admin.module.css";

const STATUS: Record<StatusAcervo, { rotulo: string; cor: string }> = {
  enviando: { rotulo: "Enviando", cor: "amarelo" },
  processando: { rotulo: "Processando", cor: "azul" },
  revisar: { rotulo: "Para revisar", cor: "amarelo" },
  publicada: { rotulo: "Publicada", cor: "roxo" },
  falhou: { rotulo: "Falhou", cor: "rosa" },
};
const EXAMES_DO_ACERVO = EXAMES.filter((exame) => exame.id !== "outro");
const MATERIAS_DA_PROVA = (Object.keys(MATERIAS) as IdMateria[]).filter((materia) => materia !== "redacao");

export function AbaLivraria() {
  const avisar = useAvisos();
  const [itens, setItens] = useState<ItemDoPainel[] | null>(null);
  const [limites, setLimites] = useState<LimitesDoAcervo | null>(null);
  const [erro, setErro] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    try {
      const resposta = await apiAcervo.lista();
      setItens(resposta.itens);
      setLimites(resposta.limites);
      setErro("");
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir o acervo."));
    }
  }, []);

  useEffect(() => {
    const quadro = window.requestAnimationFrame(() => void recarregar());
    return () => window.cancelAnimationFrame(quadro);
  }, [recarregar]);

  const processando = (itens ?? []).some((item) => item.status === "processando" || Boolean(item.progresso));
  useEffect(() => {
    if (!processando) return;
    const tique = window.setInterval(() => void recarregar(), 3000);
    return () => window.clearInterval(tique);
  }, [processando, recarregar]);

  if (erro && !itens) return <ErroCarga mensagem={erro} tentar={() => void recarregar()} />;
  if (aberto) {
    return <Revisao id={aberto} limites={limites} voltar={() => { setAberto(null); void recarregar(); }} aoMudar={() => void recarregar()} />;
  }

  const publicadas = (itens ?? []).filter((item) => item.status === "publicada").length;
  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Livraria</h2>
          <p>Provas com cartão-resposta e editais. Publicado, o item aparece na Livraria e a Yoka passa a gerar questões olhando o que caiu de verdade. As provas oficiais já aparecem para o estudante em link, direto do site da banca. {publicadas ? `${publicadas} publicado${publicadas > 1 ? "s" : ""}.` : ""}</p>
        </div>
        <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={() => void recarregar()}>Atualizar</button>
      </div>

      <Envio limites={limites} aoEnviar={(item) => { void recarregar(); setAberto(item.id); avisar("PDF recebido. A Yoka está separando as questões.", "ok"); }} />

      {!itens ? <Esqueleto linhas={4} /> : !itens.length ? (
        <Vazio titulo="Acervo vazio" texto="Envie a primeira prova acima: o PDF da prova e, depois, o gabarito." Icone={Library} />
      ) : (
        <div className={estilo.tabelaCaixa}>
          <table className={estilo.tabela}>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Situação</th>
                <th scope="col">Questões</th>
                <th scope="col">Gabarito</th>
                <th scope="col">Atualizado</th>
                <th scope="col"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {itens.map((item, i) => (
                <tr key={item.id} className={estilo.linha} style={{ "--i": i } as CSSProperties}>
                  <td data-rotulo="">
                    <strong>{item.titulo}</strong>
                    {item.aviso ? <div style={{ fontSize: 12, color: "var(--t3)", marginTop: 2 }}>{item.aviso}</div> : null}
                  </td>
                  <td data-rotulo="Situação">
                    <span className="y-badge" data-cor={STATUS[item.status].cor}>{STATUS[item.status].rotulo}</span>
                    {item.progresso ? <div style={{ fontSize: 12, color: "var(--t3)", marginTop: 4 }}>{item.progresso.etapa} · {item.progresso.feitas}/{item.progresso.total}</div> : null}
                  </td>
                  <td data-rotulo="Questões" className={estilo.numeros}>{item.tipo === "prova" ? `${item.indexadas}/${item.questoes}` : "—"}</td>
                  <td data-rotulo="Gabarito">{item.tipo === "prova" ? (item.temGabarito ? <CheckCircle2 size={16} aria-label="Tem gabarito" style={{ color: "var(--roxo-texto)" }} /> : <span style={{ color: "var(--rosa-texto)", fontSize: 13 }}>falta</span>) : "—"}</td>
                  <td data-rotulo="Atualizado" className={estilo.textoFraco} title={item.atualizadoEm}>{quando(item.atualizadoEm)}</td>
                  <td data-rotulo="" style={{ textAlign: "right" }}>
                    <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={() => setAberto(item.id)}>Revisar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Envio({ limites, aoEnviar }: { limites: LimitesDoAcervo | null; aoEnviar: (item: ItemDoPainel) => void }) {
  const avisar = useAvisos();
  const [tipo, setTipo] = useState<"prova" | "edital">("prova");
  const [exame, setExame] = useState("enem");
  const [ano, setAno] = useState(String(new Date().getFullYear() - 1));
  const [rotulo, setRotulo] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [fracao, setFracao] = useState<number | null>(null);
  const campoArquivo = useRef<HTMLInputElement>(null);
  const teto = limites?.teto ?? 40 * 1024 * 1024;
  const anoNumero = Number(ano);
  const anoValido = Number.isInteger(anoNumero) && anoNumero >= (limites?.anoMin ?? 1998) && anoNumero <= (limites?.anoMax ?? 2100);
  const grande = Boolean(arquivo && arquivo.size > teto);
  const valido = Boolean(arquivo) && !grande && anoValido;

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 0 } as CSSProperties}>
      <form
        className={estilo.form}
        onSubmit={async (evento) => {
          evento.preventDefault();
          if (!valido || !arquivo || fracao !== null) return;
          setFracao(0);
          try {
            const item = await apiAcervo.enviarNovo({ tipo, exame, ano: anoNumero, rotulo: rotulo.trim() }, arquivo, setFracao);
            setArquivo(null);
            setRotulo("");
            if (campoArquivo.current) campoArquivo.current.value = "";
            aoEnviar(item);
          } catch (falha) {
            avisar(mensagemDe(falha, "Não consegui enviar o PDF."), "erro");
          } finally {
            setFracao(null);
          }
        }}
      >
        <h3 className={estilo.cartaoTitulo}><FileUp size={18} aria-hidden="true" /> Enviar ao acervo</h3>
        <Segmento rotulo="Tipo" valor={tipo} mudar={setTipo} opcoes={[{ valor: "prova", rotulo: "Prova antiga" }, { valor: "edital", rotulo: "Edital" }]} />
        <div className={estilo.formLinha}>
          <div>
            <label className="y-rotulo" htmlFor="livraria-exame">Vestibular</label>
            <select id="livraria-exame" className="y-campo" value={exame} onChange={(evento) => setExame(evento.currentTarget.value)}>
              {EXAMES_DO_ACERVO.map((item) => <option key={item.id} value={item.id}>{item.sigla} · {item.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="y-rotulo" htmlFor="livraria-ano">Ano</label>
            <input id="livraria-ano" className="y-campo" inputMode="numeric" value={ano} aria-invalid={!anoValido} onChange={(evento) => setAno(evento.currentTarget.value.replace(/\D/g, "").slice(0, 4))} />
          </div>
        </div>
        <div>
          <label className="y-rotulo" htmlFor="livraria-rotulo">Rótulo (opcional)</label>
          <input id="livraria-rotulo" className="y-campo" maxLength={60} value={rotulo} onChange={(evento) => setRotulo(evento.currentTarget.value)} placeholder={tipo === "prova" ? "1º dia, caderno azul" : "Edital de abertura"} />
        </div>
        <div>
          <label className="y-rotulo" htmlFor="livraria-arquivo">PDF {tipo === "prova" ? "da prova (o gabarito vem depois, na revisão)" : "do edital"}</label>
          <input id="livraria-arquivo" ref={campoArquivo} className="y-campo" type="file" accept="application/pdf,.pdf" onChange={(evento) => setArquivo(evento.currentTarget.files?.[0] ?? null)} />
          <p className="y-ajuda">
            {arquivo ? `${(arquivo.size / 1024 / 1024).toFixed(1)} MB. ` : ""}
            {grande ? `Passa de ${Math.round(teto / 1024 / 1024)} MB: divida o PDF.` : "PDF com texto (não escaneado). As questões são separadas por \"QUESTÃO N\"; a IA classifica matéria e tema."}
          </p>
        </div>
        {fracao !== null ? (
          <div role="status" style={{ display: "grid", gap: 6 }}>
            <span style={{ fontSize: 13, color: "var(--t2)" }}>Enviando… {Math.round(fracao * 100)}%</span>
            <span style={{ height: 6, borderRadius: 999, background: "var(--s4)", overflow: "hidden" }}><span style={{ display: "block", height: "100%", width: `${fracao * 100}%`, background: "var(--roxo)" }} /></span>
          </div>
        ) : null}
        <div className={estilo.acoesForm}>
          <button type="submit" className="y-btn y-btn--primario" disabled={!valido || fracao !== null} data-carregando={fracao !== null}>
            <Upload size={16} aria-hidden="true" /> Enviar e processar
          </button>
        </div>
      </form>
    </section>
  );
}

function Revisao({ id, limites, voltar, aoMudar }: { id: string; limites: LimitesDoAcervo | null; voltar: () => void; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [detalhe, setDetalhe] = useState<DetalheDoPainel | null>(null);
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [apagando, setApagando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setDetalhe(await apiAcervo.detalhe(id));
      setErro("");
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir o item."));
    }
  }, [id]);
  useEffect(() => {
    const quadro = window.requestAnimationFrame(() => void carregar());
    return () => window.cancelAnimationFrame(quadro);
  }, [carregar]);
  const processando = detalhe?.item.status === "processando" || Boolean(detalhe?.item.progresso);
  useEffect(() => {
    if (!processando) return;
    const tique = window.setInterval(() => void carregar(), 2500);
    return () => window.clearInterval(tique);
  }, [processando, carregar]);

  const agir = async (nome: string, acao: Parameters<typeof apiAcervo.acao>[1], ok: string) => {
    setOcupado(nome);
    try {
      const resposta = await apiAcervo.acao(id, acao);
      avisar(resposta.lidos !== undefined ? `${ok} (${resposta.lidos} respostas).` : ok, "ok");
      await carregar();
      aoMudar();
      return true;
    } catch (falha) {
      avisar(mensagemDe(falha, "O servidor recusou a ação."), "erro");
      return false;
    } finally {
      setOcupado(null);
    }
  };

  if (erro && !detalhe) return <ErroCarga mensagem={erro} tentar={() => void carregar()} />;
  if (!detalhe) return <div className={estilo.aba}><Esqueleto linhas={6} /></div>;
  const { item } = detalhe;
  const ehProva = item.tipo === "prova";

  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={voltar} style={{ marginBottom: 8 }}><ArrowLeft size={15} aria-hidden="true" /> Acervo</button>
          <h2 style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {item.titulo} <span className="y-badge" data-cor={STATUS[item.status].cor}>{STATUS[item.status].rotulo}</span>
          </h2>
          <p>
            {item.paginas} páginas · {(item.bytes / 1024 / 1024).toFixed(1)} MB
            {ehProva ? ` · ${item.indexadas} de ${item.questoes} questões com matéria` : ""}
            {item.progresso ? ` · ${item.progresso.etapa} ${item.progresso.feitas}/${item.progresso.total}` : ""}
          </p>
          {item.aviso ? <p style={{ color: "var(--rosa-texto)" }}>{item.aviso}</p> : null}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {item.status !== "enviando" ? (
            <a className="y-btn y-btn--sm y-btn--fantasma" href={apiAcervo.enderecoDoPdf(id)} target="_blank" rel="noopener">Ver PDF</a>
          ) : null}
          {processando ? (
            <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={ocupado !== null} onClick={() => void agir("parar", { acao: "parar" }, "Processamento parado.")}>
              <Square size={13} aria-hidden="true" /> Parar
            </button>
          ) : item.status !== "enviando" ? (
            <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={ocupado !== null} data-carregando={ocupado === "reprocessar"} onClick={() => void agir("reprocessar", { acao: "reprocessar" }, "Processando de novo.")}>
              <RotateCw size={14} aria-hidden="true" /> Reprocessar
            </button>
          ) : null}
          {item.status === "publicada" ? (
            <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={ocupado !== null} data-carregando={ocupado === "despublicar"} onClick={() => void agir("despublicar", { acao: "despublicar" }, "Saiu da Livraria.")}>
              <EyeOff size={14} aria-hidden="true" /> Despublicar
            </button>
          ) : (
            <button
              type="button"
              className="y-btn y-btn--sm y-btn--primario"
              disabled={ocupado !== null || item.status !== "revisar" || (ehProva && !item.temGabarito)}
              title={ehProva && !item.temGabarito ? "Falta o gabarito" : undefined}
              data-carregando={ocupado === "publicar"}
              onClick={() => void agir("publicar", { acao: "publicar" }, "Publicado na Livraria.")}
            >
              <Eye size={14} aria-hidden="true" /> Publicar
            </button>
          )}
          <button type="button" className="y-btn y-btn--sm y-btn--perigo" onClick={() => setApagando(true)}><Trash2 size={14} aria-hidden="true" /> Apagar</button>
        </div>
      </div>

      <Dados item={item} ocupado={ocupado !== null} salvar={(ano, rotulo) => agir("dados", { acao: "dados", ano, rotulo }, "Dados salvos.")} />

      {ehProva ? (
        <>
          <Gabarito detalhe={detalhe} limites={limites} ocupado={ocupado !== null} salvarTexto={(texto) => agir("gabarito", { acao: "gabarito", texto }, "Gabarito lido")} recarregar={async () => { await carregar(); aoMudar(); }} />
          <Questoes detalhe={detalhe} salvar={(questao, materia, tema) => agir(`q${questao.numero}`, { acao: "questao", numero: questao.numero, lingua: questao.lingua, materia, tema }, `Questão ${questao.numero} salva.`)} />
        </>
      ) : (
        <EditalEditor detalhe={detalhe} ocupado={ocupado !== null} salvar={(temas, obras) => agir("edital", { acao: "edital", temas, obras }, "Edital salvo.")} />
      )}

      {apagando ? (
        <DialogoConfirmar
          titulo="Apagar do acervo"
          texto={`${item.titulo} sai da Livraria e o PDF é apagado. As entregas antigas das pessoas ficam no histórico delas.`}
          acao="Apagar"
          fechar={() => setApagando(false)}
          confirmar={async () => {
            try {
              await apiAcervo.apagar(id);
              avisar("Item apagado.", "ok");
              voltar();
              return true;
            } catch (falha) {
              avisar(mensagemDe(falha, "Não consegui apagar."), "erro");
              return false;
            }
          }}
        />
      ) : null}
    </div>
  );
}

function Dados({ item, ocupado, salvar }: { item: ItemDoPainel; ocupado: boolean; salvar: (ano: number, rotulo: string) => Promise<boolean> }) {
  const [ano, setAno] = useState(String(item.ano));
  const [rotulo, setRotulo] = useState(item.rotulo);
  const mudou = ano !== String(item.ano) || rotulo.trim() !== item.rotulo;
  return (
    <section className={estilo.painelCartao}>
      <form className={estilo.form} onSubmit={(evento) => { evento.preventDefault(); if (mudou) void salvar(Number(ano), rotulo.trim()); }}>
        <div className={estilo.formLinha}>
          <div>
            <label className="y-rotulo" htmlFor="revisao-ano">Ano</label>
            <input id="revisao-ano" className="y-campo" inputMode="numeric" value={ano} onChange={(evento) => setAno(evento.currentTarget.value.replace(/\D/g, "").slice(0, 4))} />
          </div>
          <div>
            <label className="y-rotulo" htmlFor="revisao-rotulo">Rótulo</label>
            <input id="revisao-rotulo" className="y-campo" maxLength={60} value={rotulo} onChange={(evento) => setRotulo(evento.currentTarget.value)} />
          </div>
        </div>
        {mudou ? <div className={estilo.acoesForm}><button type="submit" className="y-btn y-btn--sm y-btn--primario" disabled={ocupado}>Salvar dados</button></div> : null}
      </form>
    </section>
  );
}

function Gabarito({ detalhe, limites, ocupado, salvarTexto, recarregar }: {
  detalhe: DetalheDoPainel;
  limites: LimitesDoAcervo | null;
  ocupado: boolean;
  salvarTexto: (texto: string) => Promise<boolean>;
  recarregar: () => Promise<void>;
}) {
  const avisar = useAvisos();
  const [texto, setTexto] = useState("");
  const [fracao, setFracao] = useState<number | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const entradas = Object.entries(detalhe.gabarito).sort((a, b) => Number(a[0]) - Number(b[0]));
  const { semGabarito, semQuestao, semMateria } = detalhe.conferencia;
  const lista = (numeros: number[]) => (numeros.length > 20 ? `${numeros.slice(0, 20).join(", ")}… (${numeros.length})` : numeros.join(", "));

  return (
    <section className={estilo.painelCartao}>
      <div className={estilo.cartaoCabeca}>
        <h3 className={estilo.cartaoTitulo}>Gabarito oficial</h3>
        <p className={estilo.textoFraco}>
          {entradas.length ? `${entradas.length} respostas guardadas.` : "Ainda sem gabarito: o cartão-resposta só corrige com ele."} Cole o texto (uma linha por questão, “1 A”, ou “1 B C” para inglês e espanhol; X para anulada) ou envie o PDF do gabarito.
        </p>
      </div>
      {semGabarito.length || semQuestao.length || semMateria.length ? (
        <ul style={{ margin: "0 0 12px", paddingLeft: 18, fontSize: 13, color: "var(--t2)", lineHeight: 1.6 }}>
          {semGabarito.length ? <li>Sem resposta no gabarito: {lista(semGabarito)}</li> : null}
          {semQuestao.length ? <li>No gabarito, mas não achei no PDF: {lista(semQuestao)}</li> : null}
          {semMateria.length ? <li>Sem matéria: {lista(semMateria)}</li> : null}
        </ul>
      ) : entradas.length ? <p style={{ fontSize: 13, color: "var(--roxo-texto)", marginBottom: 12 }}>Gabarito e questões conferem.</p> : null}
      {entradas.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(64px, 1fr))", gap: 4, marginBottom: 14, fontFamily: "var(--font-meta)", fontSize: 12 }}>
          {entradas.map(([numero, entrada]) => (
            <span key={numero} style={{ padding: "3px 6px", borderRadius: 6, background: "var(--s2)" }}>
              {numero} <strong>{typeof entrada === "string" ? entrada : `${entrada.ingles}/${entrada.espanhol}`}</strong>
            </span>
          ))}
        </div>
      ) : null}
      <div className={estilo.form}>
        <div>
          <label className="y-rotulo" htmlFor="gabarito-texto">Colar gabarito</label>
          <textarea id="gabarito-texto" className="y-campo" rows={4} value={texto} onChange={(evento) => setTexto(evento.currentTarget.value)} placeholder={"1 A\n2 C\n3 X\n…"} />
        </div>
        <div className={estilo.acoesForm} style={{ justifyContent: "space-between" }}>
          <label className="y-btn y-btn--sm y-btn--fantasma" style={{ cursor: "pointer" }} data-carregando={fracao !== null}>
            <FileUp size={14} aria-hidden="true" /> {fracao !== null ? `Enviando ${Math.round(fracao * 100)}%` : "Enviar PDF do gabarito"}
            <input
              ref={campo}
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              disabled={fracao !== null}
              onChange={async (evento) => {
                const arquivo = evento.currentTarget.files?.[0];
                if (!arquivo) return;
                setFracao(0);
                try {
                  const resposta = await apiAcervo.enviarGabarito(detalhe.item.id, arquivo, limites?.parte ?? 4 * 1024 * 1024, setFracao);
                  avisar(`Gabarito lido do PDF (${resposta.lidos ?? 0} respostas).`, "ok");
                  await recarregar();
                } catch (falha) {
                  avisar(mensagemDe(falha, "Não consegui ler o gabarito."), "erro");
                } finally {
                  setFracao(null);
                  if (campo.current) campo.current.value = "";
                }
              }}
            />
          </label>
          <button type="button" className="y-btn y-btn--sm y-btn--primario" disabled={ocupado || !texto.trim()} onClick={async () => { if (await salvarTexto(texto)) setTexto(""); }}>
            Ler e salvar
          </button>
        </div>
      </div>
    </section>
  );
}

function Questoes({ detalhe, salvar }: { detalhe: DetalheDoPainel; salvar: (questao: QuestaoDoPainel, materia: string, tema: string) => Promise<boolean> }) {
  const [filtro, setFiltro] = useState<"todas" | "sem">("todas");
  const lista = filtro === "sem" ? detalhe.questoes.filter((questao) => !questao.materia) : detalhe.questoes;
  if (!detalhe.questoes.length) {
    return (
      <section className={estilo.painelCartao}>
        <div className={estilo.cartaoCabeca}>
          <h3 className={estilo.cartaoTitulo}>Questões</h3>
          <p className={estilo.textoFraco}>
            {detalhe.item.status === "processando" ? "Separando as questões…" : "Nenhuma questão separada. O PDF precisa ter texto e marcar cada questão com \"QUESTÃO N\"."}
          </p>
        </div>
      </section>
    );
  }
  return (
    <section className={estilo.painelCartao}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
        <h3 style={{ fontSize: 16 }}>Questões ({detalhe.questoes.length})</h3>
        <Segmento rotulo="Mostrar" valor={filtro} mudar={setFiltro} opcoes={[{ valor: "todas", rotulo: "Todas" }, { valor: "sem", rotulo: `Sem matéria (${detalhe.conferencia.semMateria.length})` }]} />
      </div>
      <div className={estilo.listaLinhas}>
        {lista.map((questao) => <LinhaQuestao key={`${questao.numero}-${questao.lingua ?? ""}`} questao={questao} salvar={salvar} />)}
      </div>
    </section>
  );
}

function LinhaQuestao({ questao, salvar }: { questao: QuestaoDoPainel; salvar: (questao: QuestaoDoPainel, materia: string, tema: string) => Promise<boolean> }) {
  const [materia, setMateria] = useState(questao.materia);
  const [tema, setTema] = useState(questao.tema);
  const mudou = materia !== questao.materia || tema.trim() !== questao.tema;
  return (
    <div className={estilo.linhaQuestao}>
      <span className={estilo.questaoNumero}>
        {questao.numero}{questao.lingua ? <small>{questao.lingua === "ingles" ? "inglês" : "espanhol"}</small> : null}
        <small>p. {questao.pagina}</small>
      </span>
      <span className={estilo.questaoInicio}>
        {questao.inicio}
        <small>{questao.alternativas ? `${questao.alternativas} alternativas` : "alternativas não lidas"}{questao.figura ? " · tem figura" : ""}</small>
      </span>
      <select className="y-campo" aria-label={`Matéria da questão ${questao.numero}`} value={materia} onChange={(evento) => setMateria(evento.currentTarget.value)}>
        <option value="">Sem matéria</option>
        {MATERIAS_DA_PROVA.map((id) => <option key={id} value={id}>{MATERIAS[id].nome}</option>)}
      </select>
      <input className="y-campo" aria-label={`Tema da questão ${questao.numero}`} maxLength={60} value={tema} onChange={(evento) => setTema(evento.currentTarget.value)} />
      <button type="button" className="y-btn y-btn--sm y-btn--fantasma" disabled={!mudou} onClick={() => void salvar(questao, materia, tema.trim())}>Salvar</button>
    </div>
  );
}

function EditalEditor({ detalhe, ocupado, salvar }: { detalhe: DetalheDoPainel; ocupado: boolean; salvar: (temas: Record<string, string[]>, obras: string[]) => Promise<boolean> }) {
  const inicial = () => Object.fromEntries(MATERIAS_DA_PROVA.map((materia) => [materia, (detalhe.edital?.temas[materia] ?? []).join("\n")]));
  const [temas, setTemas] = useState<Record<string, string>>(inicial);
  const [obras, setObras] = useState((detalhe.edital?.obras ?? []).join("\n"));
  const linhas = (texto: string) => texto.split("\n").map((linha) => linha.trim()).filter(Boolean);
  const comConteudo = MATERIAS_DA_PROVA.filter((materia) => linhas(temas[materia] ?? "").length);
  const [mostrarTodas, setMostrarTodas] = useState(false);
  const visiveis = mostrarTodas || !comConteudo.length ? MATERIAS_DA_PROVA : comConteudo;
  return (
    <section className={estilo.painelCartao}>
      <div className={estilo.cartaoCabeca}>
        <h3 className={estilo.cartaoTitulo}>Conteúdo programático</h3>
        <p className={estilo.textoFraco}>
          A IA leu o edital e separou os temas por matéria. Corrija o que precisar: um tema por linha. A geração de questões deste vestibular usa esta lista.
        </p>
      </div>
      <form className={estilo.form} onSubmit={(evento) => {
        evento.preventDefault();
        void salvar(Object.fromEntries(MATERIAS_DA_PROVA.map((materia) => [materia, linhas(temas[materia] ?? "")]).filter(([, lista]) => lista.length)), linhas(obras));
      }}>
        <div>
          <label className="y-rotulo" htmlFor="edital-obras">Obras de leitura obrigatória</label>
          <textarea id="edital-obras" className="y-campo" rows={3} value={obras} onChange={(evento) => setObras(evento.currentTarget.value)} />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
          {visiveis.map((materia) => (
            <div key={materia}>
              <label className="y-rotulo" htmlFor={`edital-${materia}`}>{MATERIAS[materia].nome}</label>
              <textarea id={`edital-${materia}`} className="y-campo" rows={5} value={temas[materia] ?? ""} onChange={(evento) => { const valor = evento.currentTarget.value; setTemas((atual) => ({ ...atual, [materia]: valor })); }} />
            </div>
          ))}
        </div>
        <div className={estilo.acoesForm} style={{ justifyContent: "space-between" }}>
          {comConteudo.length && !mostrarTodas ? <button type="button" className="y-btn y-btn--sm y-btn--fantasma" onClick={() => setMostrarTodas(true)}>Mostrar todas as matérias</button> : <span />}
          <button type="submit" className="y-btn y-btn--sm y-btn--primario" disabled={ocupado}>Salvar edital</button>
        </div>
      </form>
    </section>
  );
}
