"use client";

import { Construction, Crown, Save } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { manutencaoAtiva } from "@/lib/admin/manutencao";
import { frasePensando, type AtividadeVisual } from "@/lib/tutor/presenca";
import { useAvisos } from "@/app/ui/avisos";
import { Interruptor } from "@/app/ui/interruptor";
import { Modal } from "@/app/ui/modal";
import { Segmento } from "@/app/ui/segmento";
import { mensagemAdmin, pedirAdmin } from "./api";
import { campoLocalDeIso, isoDeCampoLocal, quando } from "./formato";
import { ContadorCaracteres } from "./partes";
import type { EstadoAdmin } from "./tipos";
import estilo from "./admin.module.css";

export function IndicadorPensando({ atividade }: { atividade: AtividadeVisual }) {
  const partes = atividade.indicador === "barras" ? 4 : 3;
  return (
    <span className={estilo.indicador} data-tipo={atividade.indicador} data-ritmo={atividade.movimento} aria-hidden="true">
      {Array.from({ length: partes }, (_, i) => <span key={i} />)}
    </span>
  );
}

export function AbaSistema({ estado, agora, aoMudar }: { estado: EstadoAdmin; agora: number; aoMudar: () => void }) {
  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Sistema</h2>
          <p>Manutenção geral e o jeito do indicador de “pensando” para todo mundo.</p>
        </div>
      </div>
      {estado.liberacao ? <Liberacao key={String(estado.liberacao.tutorParaTodos)} ligada={estado.liberacao.tutorParaTodos} aoMudar={aoMudar} /> : null}
      <Manutencao key={`${estado.manutencao.ligada}-${estado.manutencao.texto}-${estado.manutencao.ate ?? ""}`} estado={estado} agora={agora} aoMudar={aoMudar} />
      <Atividade key={`${estado.atividadeVisual.indicador}-${estado.atividadeVisual.movimento}`} atual={estado.atividadeVisual} aoMudar={aoMudar} />
    </div>
  );
}

function Liberacao({ ligada, aoMudar }: { ligada: boolean; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [enviando, setEnviando] = useState(false);
  const mudar = async (valor: boolean) => {
    setEnviando(true);
    try {
      await pedirAdmin("/api/admin/liberacao", { method: "PUT", corpo: { tutorParaTodos: valor } });
      avisar(valor ? "Tutor liberado para todo mundo." : "Cada pessoa voltou ao plano que assinou.", "ok");
      aoMudar();
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    } finally {
      setEnviando(false);
    }
  };
  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 0 } as CSSProperties}>
      <div className={estilo.manutencao} data-ligada={false}>
        <span className={estilo.manutencaoIcone}><Crown size={22} aria-hidden="true" /></span>
        <div>
          <h3>Tutor para todos</h3>
          <p>
            {ligada
              ? "Ligado. Todo mundo tem 200 perguntas por dia, voz, playground, figuras e todos os modelos. A compra continua aberta."
              : "Desligado. Cada pessoa usa o plano que assinou."}
          </p>
        </div>
        <Interruptor ligado={ligada} desativado={enviando} mudar={(valor) => void mudar(valor)}>
          <span className="sr-only">Tutor para todos</span>
        </Interruptor>
      </div>
    </section>
  );
}

function Manutencao({ estado, agora, aoMudar }: { estado: EstadoAdmin; agora: number; aoMudar: () => void }) {
  const avisar = useAvisos();
  const atual = estado.manutencao;
  const ligada = manutencaoAtiva(atual, agora);
  const [texto, setTexto] = useState(atual.texto);
  const [ate, setAte] = useState(campoLocalDeIso(atual.ate));
  const [confirmar, setConfirmar] = useState<null | "ligar" | "desligar">(null);
  const [enviando, setEnviando] = useState(false);
  const ateIso = ate ? isoDeCampoLocal(ate) : null;
  const ateRuim = Boolean(ate) && (!ateIso || Date.parse(ateIso) <= agora);
  const mudou = texto.trim() !== atual.texto || (ateIso ?? null) !== (atual.ate ?? null);

  const enviar = async (ligar: boolean) => {
    setEnviando(true);
    try {
      await pedirAdmin("/api/admin/manutencao", { method: "PUT", corpo: { ligada: ligar, texto: texto.trim(), ate: ligar ? ateIso : null } });
      avisar(ligar ? "Manutenção ligada. Mutações de estudo e compras respondem 503." : "Manutenção desligada. Tudo liberado.", "ok");
      aoMudar();
      return true;
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
      return false;
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 0, display: "grid", gap: 16 } as CSSProperties}>
      <div className={estilo.manutencao} data-ligada={ligada}>
        <span className={estilo.manutencaoIcone}><Construction size={22} aria-hidden="true" /></span>
        <div>
          <h3>Manutenção geral</h3>
          <p>
            {ligada
              ? atual.ate ? `Ligada até ${quando(atual.ate)}.` : "Ligada, sem previsão de volta."
              : atual.ligada && atual.ate ? `O prazo acabou em ${quando(atual.ate)}; o site já está liberado.` : "Desligada. Todo mundo estuda normalmente."}
          </p>
        </div>
        <Interruptor ligado={ligada} mudar={(valor) => setConfirmar(valor ? "ligar" : "desligar")}>
          <span className="sr-only">Manutenção geral</span>
        </Interruptor>
      </div>
      <p style={{ color: "var(--t2)", fontSize: 13.5 }}>
        Ligada, chat, cadastro, perfil, voz, provas e compras respondem <code style={{ fontFamily: "var(--font-meta)" }}>503 MANUTENCAO</code>. Login, leitura pública, webhook de pagamento e exclusão da própria conta continuam.
      </p>
      <div className={estilo.formLinha}>
        <div>
          <label className="y-rotulo" htmlFor="manutencao-texto">Mensagem para as pessoas</label>
          <input id="manutencao-texto" className="y-campo" maxLength={140} value={texto} onChange={(evento) => setTexto(evento.currentTarget.value)} placeholder="O Yoka está em manutenção. Tente de novo em instantes." />
          <ContadorCaracteres texto={texto} minimo={0} maximo={140} />
        </div>
        <div>
          <label className="y-rotulo" htmlFor="manutencao-ate">Previsão de volta (horário de São Paulo)</label>
          <input id="manutencao-ate" className="y-campo" type="datetime-local" value={ate} aria-invalid={ateRuim} onChange={(evento) => setAte(evento.currentTarget.value)} />
          <p className="y-ajuda">{ateRuim ? "Escolha um horário no futuro." : "Em branco: fica ligada até alguém desligar."}</p>
        </div>
      </div>
      {ligada ? (
        <div className={estilo.acoesForm}>
          <button type="button" className="y-btn y-btn--primario" data-carregando={enviando} disabled={!mudou || ateRuim || enviando} onClick={() => void enviar(true)}>
            <Save size={16} aria-hidden="true" /> Atualizar mensagem e prazo
          </button>
        </div>
      ) : null}

      <Modal
        aberto={confirmar !== null}
        fechar={() => setConfirmar(null)}
        titulo={confirmar === "ligar" ? "Ligar a manutenção?" : "Desligar a manutenção?"}
        rodape={(
          <>
            <button type="button" className="y-btn y-btn--fantasma" onClick={() => setConfirmar(null)}>Cancelar</button>
            <button
              type="button"
              className={confirmar === "ligar" ? "y-btn y-btn--rosa" : "y-btn y-btn--primario"}
              data-carregando={enviando}
              disabled={enviando || (confirmar === "ligar" && ateRuim)}
              onClick={async () => {
                if (await enviar(confirmar === "ligar")) setConfirmar(null);
              }}
            >
              {confirmar === "ligar" ? "Ligar manutenção" : "Desligar e liberar"}
            </button>
          </>
        )}
      >
        <p className={estilo.modalTexto} style={{ marginBottom: 0 }}>
          {confirmar === "ligar"
            ? `Todo mundo para de conseguir estudar e comprar${ateIso ? ` até ${quando(ateIso)}` : " até você desligar"}. A mensagem mostrada será: “${texto.trim() || "O Yoka está em manutenção. Tente de novo em instantes."}”`
            : "Chat, provas, voz e compras voltam a funcionar na hora."}
        </p>
      </Modal>
    </section>
  );
}

function Atividade({ atual, aoMudar }: { atual: AtividadeVisual; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [escolha, setEscolha] = useState<AtividadeVisual>(atual);
  const [enviando, setEnviando] = useState(false);
  const mudou = escolha.indicador !== atual.indicador || escolha.movimento !== atual.movimento;

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 1, display: "grid", gap: 16 } as CSSProperties}>
      <div>
        <h3 style={{ fontSize: 16 }}>Indicador de atividade</h3>
        <p style={{ color: "var(--t2)", fontSize: 13.5 }}>O que a pessoa vê enquanto o tutor pensa.</p>
      </div>
      <div className={estilo.formLinha}>
        <div>
          <span className="y-rotulo">Indicador</span>
          <Segmento
            rotulo="Indicador"
            valor={escolha.indicador}
            mudar={(indicador) => setEscolha((atualEscolha) => ({ ...atualEscolha, indicador }))}
            opcoes={[{ valor: "barras", rotulo: "Barras" }, { valor: "pontos", rotulo: "Pontos" }]}
          />
        </div>
        <div>
          <span className="y-rotulo">Ritmo</span>
          <Segmento
            rotulo="Ritmo"
            valor={escolha.movimento}
            mudar={(movimento) => setEscolha((atualEscolha) => ({ ...atualEscolha, movimento }))}
            opcoes={[{ valor: "padrao", rotulo: "Padrão" }, { valor: "suave", rotulo: "Suave" }, { valor: "sem", rotulo: "Estático" }]}
          />
        </div>
      </div>
      <div>
        <p className={estilo.previaRotulo} style={{ marginBottom: 8 }}>Prévia</p>
        <div className={estilo.previaPensando}>
          <IndicadorPensando atividade={escolha} />
          <span>{frasePensando("fala", 0, "Revolução Francesa")}…</span>
        </div>
      </div>
      <div className={estilo.acoesForm}>
        <button
          type="button"
          className="y-btn y-btn--primario"
          data-carregando={enviando}
          disabled={!mudou || enviando}
          onClick={async () => {
            setEnviando(true);
            try {
              await pedirAdmin("/api/admin/atividade", { method: "PUT", corpo: { indicador: escolha.indicador, movimento: escolha.movimento } });
              avisar("Indicador atualizado para todo mundo.", "ok");
              aoMudar();
            } catch (erro) {
              avisar(mensagemAdmin(erro), "erro");
            } finally {
              setEnviando(false);
            }
          }}
        >
          <Save size={16} aria-hidden="true" /> Salvar indicador
        </button>
      </div>
    </section>
  );
}
