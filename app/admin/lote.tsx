"use client";

import { CalendarPlus, ChevronDown, Crown, MessageSquareText, Pause, Play, RotateCcw, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { AcaoLote, ResultadoLote } from "@/lib/admin/lote";
import type { Nivel } from "@/lib/admin/nivel";
import { useAvisos } from "@/app/ui/avisos";
import { Modal } from "@/app/ui/modal";
import { mensagemAdmin, pedirAdmin } from "./api";
import { NOME_PLANO } from "./formato";
import { ContadorCaracteres, EscolhaNivel } from "./partes";
import type { RespostaLote } from "./tipos";
import estilo from "./admin.module.css";

export const ACOES_DO_LOTE: { acao: AcaoLote; rotulo: string; Icone: LucideIcon }[] = [
  { acao: "plano", rotulo: "Dar plano", Icone: Crown },
  { acao: "estender", rotulo: "Estender", Icone: CalendarPlus },
  { acao: "pausar", rotulo: "Pausar", Icone: Pause },
  { acao: "retomar", rotulo: "Retomar", Icone: Play },
  { acao: "recado", rotulo: "Recado", Icone: MessageSquareText },
  { acao: "zerar", rotulo: "Zerar cota", Icone: RotateCcw },
];

const TITULO: Record<AcaoLote, string> = {
  plano: "Dar plano",
  estender: "Estender validade",
  pausar: "Pausar contas",
  retomar: "Retomar contas",
  recado: "Mandar recado",
  zerar: "Zerar a cota de hoje",
};

const EXPLICA: Record<AcaoLote, string> = {
  plano: "Troca o plano de cada pessoa e marca a validade a partir de agora.",
  estender: "Soma dias à validade de quem tem plano pago. Quem está no Livre fica de fora.",
  pausar: "Cada pessoa vê a tela da equipe com o motivo. A sua própria conta fica de fora.",
  retomar: "Encerra a pausa de quem está pausado. Quem não está fica como está.",
  recado: "O recado aparece só na tela de cada pessoa escolhida, até o prazo acabar.",
  zerar: "Devolve as perguntas de hoje de cada pessoa.",
};

type Pago = "estudo" | "foco" | "tutor";

// Campo vazio ou fora da faixa vira null.
function inteiro(texto: string, minimo: number, maximo: number): number | null {
  if (!texto.trim()) return null;
  const n = Number(texto);
  return Number.isInteger(n) && n >= minimo && n <= maximo ? n : null;
}

// Confirmação do lote: mostra quantas pessoas, os campos da ação e, depois, o que não deu certo.
export function DialogoLote({ acao, ids, nomes, fechar, concluir }: {
  acao: AcaoLote;
  ids: string[];
  nomes: Record<string, string>;
  fechar: () => void;
  // Recebe os IDs que falharam ou foram pulados, para manter só eles selecionados.
  concluir: (pendentes: string[]) => void;
}) {
  const avisar = useAvisos();
  const [plano, setPlano] = useState<Pago>("estudo");
  const [dias, setDias] = useState("30");
  const [motivo, setMotivo] = useState("");
  const [horas, setHoras] = useState("");
  const [texto, setTexto] = useState("");
  const [horasRecado, setHorasRecado] = useState("24");
  const [nivel, setNivel] = useState<Nivel>("info");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoLote[] | null>(null);

  const n = ids.length;
  const quem = n === 1 ? "1 pessoa" : `${n} pessoas`;
  const diasNumero = inteiro(dias, 1, 365);
  const horasNumero = inteiro(horas, 1, 8760);
  const horasRecadoNumero = inteiro(horasRecado, 1, 168);
  const textoLimpo = texto.trim().length;

  // corpo null desliga o botão: algum campo da ação está inválido.
  let corpo: Record<string, unknown> | null = { acao, ids };
  if (acao === "plano") corpo = diasNumero ? { ...corpo, plano, dias: diasNumero } : null;
  if (acao === "estender") corpo = diasNumero ? { ...corpo, dias: diasNumero } : null;
  if (acao === "pausar") corpo = horas.trim() && !horasNumero ? null : { ...corpo, motivo: motivo.trim(), horas: horasNumero };
  if (acao === "recado") corpo = textoLimpo >= 4 && textoLimpo <= 140 && horasRecadoNumero ? { ...corpo, texto: texto.trim(), horas: horasRecadoNumero, nivel } : null;

  async function enviar() {
    if (!corpo) return;
    setEnviando(true);
    try {
      const resposta = await pedirAdmin<RespostaLote>("/api/admin/pessoas/lote", { method: "POST", corpo });
      const pendentes = resposta.resultados.filter((item) => item.status !== "ok");
      const partes = [`${resposta.ok} ${resposta.ok === 1 ? "alterada" : "alteradas"}`];
      if (resposta.puladas) partes.push(`${resposta.puladas} ${resposta.puladas === 1 ? "pulada" : "puladas"}`);
      if (resposta.erros) partes.push(`${resposta.erros} com erro`);
      avisar(`${TITULO[acao]}: ${partes.join(", ")}.`, resposta.erros ? "erro" : "ok");
      concluir(pendentes.map((item) => item.id));
      if (pendentes.length) setResultado(pendentes);
      else fechar();
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    } finally {
      setEnviando(false);
    }
  }

  const perigo = acao === "pausar";
  return (
    <Modal
      aberto
      fechar={fechar}
      titulo={`${TITULO[acao]} · ${quem}`}
      rodape={resultado ? (
        <button type="button" className="y-btn y-btn--primario" onClick={fechar}>Fechar</button>
      ) : (
        <>
          <button type="button" className="y-btn y-btn--fantasma" onClick={fechar}>Cancelar</button>
          <button
            type="submit"
            form="form-lote"
            className={perigo ? "y-btn y-btn--rosa" : "y-btn y-btn--primario"}
            data-carregando={enviando}
            disabled={!corpo || enviando}
          >
            {TITULO[acao]} para {quem}
          </button>
        </>
      )}
    >
      {resultado ? (
        <div className={estilo.loteResultado}>
          <p className={estilo.modalTexto}>Estas continuam selecionadas para você conferir:</p>
          <ul>
            {resultado.map((item) => (
              <li key={item.id}>
                <strong>{nomes[item.id] ?? item.id}</strong>
                <span className="y-badge" data-cor={item.status === "erro" ? "vermelho" : "amarelo"}>{item.status === "erro" ? "Erro" : "Pulada"}</span>
                <span>{item.mensagem ?? ""}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <form
          id="form-lote"
          className={estilo.form}
          onSubmit={(evento) => {
            evento.preventDefault();
            void enviar();
          }}
        >
          <p className={estilo.modalTexto} style={{ marginBottom: 0 }}>
            {EXPLICA[acao]} <strong>Vale para {quem}.</strong> Cada alteração entra na auditoria.
          </p>
          {acao === "plano" ? (
            <div className={estilo.formLinha}>
              <div>
                <label className="y-rotulo" htmlFor="lote-plano">Plano</label>
                <label className="y-select">
                  <select id="lote-plano" className="y-campo" value={plano} onChange={(evento) => setPlano(evento.currentTarget.value as Pago)}>
                    {(["estudo", "foco", "tutor"] as const).map((id) => <option key={id} value={id}>{NOME_PLANO[id]}</option>)}
                  </select>
                  <ChevronDown size={14} aria-hidden="true" />
                </label>
              </div>
              <div>
                <label className="y-rotulo" htmlFor="lote-dias">Por quantos dias</label>
                <input id="lote-dias" className="y-campo" type="number" min={1} max={365} inputMode="numeric" value={dias}
                  aria-invalid={!diasNumero} onChange={(evento) => setDias(evento.currentTarget.value)} />
              </div>
            </div>
          ) : null}
          {acao === "estender" ? (
            <div>
              <label className="y-rotulo" htmlFor="lote-dias">Dias a mais</label>
              <input id="lote-dias" className="y-campo" type="number" min={1} max={365} inputMode="numeric" value={dias}
                aria-invalid={!diasNumero} onChange={(evento) => setDias(evento.currentTarget.value)} />
              <p className="y-ajuda">{diasNumero ? `+${diasNumero} ${diasNumero === 1 ? "dia" : "dias"} na validade atual.` : "Use de 1 a 365 dias."}</p>
            </div>
          ) : null}
          {acao === "pausar" ? (
            <>
              <div>
                <label className="y-rotulo" htmlFor="lote-motivo">Motivo (opcional)</label>
                <textarea id="lote-motivo" className="y-campo" rows={3} maxLength={180} value={motivo} onChange={(evento) => setMotivo(evento.currentTarget.value)} />
                <ContadorCaracteres texto={motivo} minimo={0} maximo={180} />
              </div>
              <div>
                <label className="y-rotulo" htmlFor="lote-horas">Prazo em horas (opcional)</label>
                <input id="lote-horas" className="y-campo" type="number" min={1} max={8760} inputMode="numeric" value={horas}
                  aria-invalid={Boolean(horas.trim()) && !horasNumero} placeholder="Em branco: só a equipe solta"
                  onChange={(evento) => setHoras(evento.currentTarget.value)} />
              </div>
            </>
          ) : null}
          {acao === "recado" ? (
            <>
              <div>
                <label className="y-rotulo" htmlFor="lote-texto">Texto</label>
                <textarea id="lote-texto" className="y-campo" rows={3} maxLength={140} value={texto} placeholder="De 4 a 140 caracteres, sem HTML."
                  onChange={(evento) => setTexto(evento.currentTarget.value)} />
                <ContadorCaracteres texto={texto} minimo={4} maximo={140} />
              </div>
              <div className={estilo.formLinha}>
                <div>
                  <span className="y-rotulo">Nível</span>
                  <EscolhaNivel valor={nivel} mudar={setNivel} />
                </div>
                <div>
                  <label className="y-rotulo" htmlFor="lote-horas-recado">Fica por (horas)</label>
                  <input id="lote-horas-recado" className="y-campo" type="number" min={1} max={168} value={horasRecado}
                    aria-invalid={!horasRecadoNumero} onChange={(evento) => setHorasRecado(evento.currentTarget.value)} />
                </div>
              </div>
            </>
          ) : null}
        </form>
      )}
    </Modal>
  );
}