"use client";

import { Megaphone, RotateCcw, Save, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { rotuloDispensa, rotuloDoNivel, type Nivel } from "@/lib/admin/nivel";
import { frasePensando, TIPOS_ESPERA, type MensagensEspera } from "@/lib/tutor/presenca";
import { useAvisos } from "@/app/ui/avisos";
import { mensagemAdmin, pedirAdmin } from "./api";
import { haQuanto, quando } from "./formato";
import { ContadorCaracteres, DialogoConfirmar, EscolhaNivel, ICONE_NIVEL } from "./partes";
import type { EstadoAdmin } from "./tipos";
import estilo from "./admin.module.css";

const NOME_ESPERA: Record<(typeof TIPOS_ESPERA)[number], string> = {
  fala: "Pergunta escrita",
  escolha: "Escolha de opção",
  prova: "Gerar prova",
  tentativa: "Corrigir prova",
  cartoes: "Gerar cartões",
  desafio: "Gerar desafio",
  resumo: "Resumo",
  explicar_de_volta: "Explicar de volta",
  voz: "Conversa por voz",
};

// Prévia da faixa do topo. Tira tags só para mostrar; quem valida de verdade é o servidor.
function FaixaPrevia({ texto, nivel }: { texto: string; nivel: Nivel }) {
  const Icone = ICONE_NIVEL[nivel];
  return (
    <div className={estilo.faixa} data-nivel={nivel} key={nivel}>
      <Icone size={18} aria-hidden="true" />
      <p>{texto.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim().slice(0, 140)}</p>
      <span className="y-btn y-btn--sm" aria-hidden="true">{rotuloDispensa(nivel)}</span>
    </div>
  );
}

export function AbaComunicacao({ estado, aoMudar }: { estado: EstadoAdmin; aoMudar: () => void }) {
  return (
    <div className={estilo.aba}>
      <div className={estilo.secaoTitulo}>
        <div>
          <h2>Comunicação</h2>
          <p>O que todo mundo vê no topo do estudo, e as frases do “pensando” do tutor.</p>
        </div>
      </div>
      <div className={estilo.grade2}>
        <Anuncio estado={estado} aoMudar={aoMudar} />
        <Frases key={JSON.stringify(estado.mensagensEspera)} atuais={estado.mensagensEspera} aoMudar={aoMudar} />
      </div>
    </div>
  );
}

function Anuncio({ estado, aoMudar }: { estado: EstadoAdmin; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [texto, setTexto] = useState("");
  const [horas, setHoras] = useState("24");
  const [nivel, setNivel] = useState<Nivel>("info");
  const [enviando, setEnviando] = useState(false);
  const [remover, setRemover] = useState(false);
  const n = texto.trim().length;
  const horasNumero = Number(horas);
  const valido = n >= 4 && n <= 140 && Number.isInteger(horasNumero) && horasNumero >= 1 && horasNumero <= 168;
  const ativo = estado.anuncio;

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 0 } as CSSProperties}>
      <form
        className={estilo.form}
        onSubmit={async (evento) => {
          evento.preventDefault();
          if (!valido) return;
          setEnviando(true);
          try {
            await pedirAdmin("/api/admin/anuncio", { method: "PUT", corpo: { texto: texto.trim(), horas: horasNumero, nivel } });
            avisar("Anúncio publicado para todo mundo.", "ok");
            setTexto("");
            aoMudar();
          } catch (erro) {
            avisar(mensagemAdmin(erro), "erro");
          } finally {
            setEnviando(false);
          }
        }}
      >
        <h3 style={{ fontSize: 16, display: "flex", alignItems: "center", gap: 8 }}><Megaphone size={18} aria-hidden="true" /> Anúncio global</h3>

        {ativo ? (
          <div className={`${estilo.ativo} y-aparece`}>
            <span className="y-badge" data-cor={ativo.nivel === "urgente" ? "rosa" : ativo.nivel === "aviso" ? "amarelo" : "roxo"}>{rotuloDoNivel(ativo.nivel)}</span>
            <p>{ativo.texto}<br /><small>termina {haQuanto(ativo.ate)} · {quando(ativo.ate)}</small></p>
            <button type="button" className="y-btn y-btn--perigo y-btn--sm" onClick={() => setRemover(true)}>
              <Trash2 size={14} aria-hidden="true" /> Remover
            </button>
          </div>
        ) : (
          <p style={{ color: "var(--t3)", fontSize: 13.5 }}>Nenhum anúncio no ar.</p>
        )}

        <div>
          <label className="y-rotulo" htmlFor="anuncio-texto">{ativo ? "Novo anúncio (substitui o atual)" : "Texto"}</label>
          <textarea id="anuncio-texto" className="y-campo" rows={3} maxLength={140} value={texto} onChange={(evento) => setTexto(evento.currentTarget.value)} placeholder="De 4 a 140 caracteres, sem HTML." />
          <ContadorCaracteres texto={texto} minimo={4} maximo={140} />
        </div>
        <div className={estilo.formLinha}>
          <div>
            <span className="y-rotulo">Nível</span>
            <EscolhaNivel valor={nivel} mudar={setNivel} />
          </div>
          <div>
            <label className="y-rotulo" htmlFor="anuncio-horas">Fica por (horas)</label>
            <input id="anuncio-horas" className="y-campo" type="number" min={1} max={168} value={horas} onChange={(evento) => setHoras(evento.currentTarget.value)} />
          </div>
        </div>
        <div>
          <p className={estilo.previaRotulo} style={{ marginBottom: 8 }}>Como o aluno vê</p>
          <div className={estilo.previaTela} aria-hidden="true">
            <FaixaPrevia texto={texto} nivel={nivel} />
            <div className={estilo.previaFalsa}><span /><span /><span /></div>
          </div>
          {nivel === "urgente" ? <p className="y-ajuda">Urgente pede que a pessoa clique em “Entendi” para sumir.</p> : null}
        </div>
        <div className={estilo.acoesForm}>
          <button type="submit" className="y-btn y-btn--primario" data-carregando={enviando} disabled={!valido || enviando}>
            <Megaphone size={16} aria-hidden="true" /> Publicar anúncio
          </button>
        </div>
      </form>
      {remover ? (
        <DialogoConfirmar
          titulo="Remover anúncio"
          texto="O anúncio some da tela de todo mundo agora."
          acao="Remover anúncio"
          fechar={() => setRemover(false)}
          confirmar={async () => {
            try {
              await pedirAdmin("/api/admin/anuncio", { method: "DELETE" });
              avisar("Anúncio removido.", "ok");
              aoMudar();
              return true;
            } catch (erro) {
              avisar(mensagemAdmin(erro), "erro");
              return false;
            }
          }}
        />
      ) : null}
    </section>
  );
}

// A key no pai é o JSON das frases salvas: o rascunho recomeça quando o servidor muda.
function Frases({ atuais, aoMudar }: { atuais: MensagensEspera; aoMudar: () => void }) {
  const avisar = useAvisos();
  const [rascunho, setRascunho] = useState<MensagensEspera>(atuais);
  const [enviando, setEnviando] = useState(false);
  // Mesmas regras do servidor: vazio, ou de 4 a 90 caracteres sem < nem >.
  const ruim = TIPOS_ESPERA.some((tipo) => {
    const texto = (rascunho[tipo] ?? "").trim();
    return (texto.length > 0 && texto.length < 4) || texto.length > 90 || /[<>]/.test(texto);
  });
  const mudou = TIPOS_ESPERA.some((tipo) => (rascunho[tipo] ?? "").trim() !== (atuais[tipo] ?? ""));

  const salvar = async (proximas: MensagensEspera, sucesso: string) => {
    setEnviando(true);
    try {
      // Manda todos os tipos; vazio volta à frase padrão.
      const corpo = Object.fromEntries(TIPOS_ESPERA.map((tipo) => [tipo, (proximas[tipo] ?? "").trim()]));
      await pedirAdmin("/api/admin/mensagens", { method: "PUT", corpo });
      avisar(sucesso, "ok");
      aoMudar();
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className={`${estilo.painelCartao} y-entra`} style={{ "--i": 1 } as CSSProperties}>
      <form
        className={estilo.form}
        onSubmit={(evento) => {
          evento.preventDefault();
          if (!ruim && mudou) void salvar(rascunho, "Frases de espera salvas.");
        }}
      >
        <h3 style={{ fontSize: 16 }}>Frases de espera</h3>
        <p style={{ color: "var(--t2)", fontSize: 13.5, marginTop: -6 }}>Em branco usa a frase padrão (mostrada no campo). De 4 a 90 caracteres, sem &lt; ou &gt;.</p>
        <div className={estilo.frases} style={{ gridTemplateColumns: "1fr" }}>
          {TIPOS_ESPERA.map((tipo, indice) => {
            const valor = rascunho[tipo] ?? "";
            return (
              <div key={tipo} className={estilo.frase} style={{ "--i": indice } as CSSProperties}>
                <div className={estilo.fraseTopo}>
                  <label htmlFor={`espera-${tipo}`}>{NOME_ESPERA[tipo]}</label>
                  {valor ? (
                    <button type="button" onClick={() => setRascunho((atual) => ({ ...atual, [tipo]: "" }))}>Usar padrão</button>
                  ) : null}
                </div>
                <input
                  id={`espera-${tipo}`}
                  className="y-campo"
                  maxLength={90}
                  value={valor}
                  placeholder={frasePensando(tipo, 0)}
                  aria-invalid={(valor.trim().length > 0 && valor.trim().length < 4) || /[<>]/.test(valor)}
                  onChange={(evento) => {
                    const novo = evento.currentTarget.value;
                    setRascunho((atual) => ({ ...atual, [tipo]: novo }));
                  }}
                />
                {valor ? <ContadorCaracteres texto={valor} minimo={4} maximo={90} /> : null}
              </div>
            );
          })}
        </div>
        <div className={estilo.acoesForm}>
          <button
            type="button"
            className="y-btn y-btn--fantasma"
            disabled={enviando || TIPOS_ESPERA.every((tipo) => !atuais[tipo])}
            onClick={() => {
              setRascunho({});
              void salvar({}, "Frases padrão restauradas.");
            }}
          >
            <RotateCcw size={15} aria-hidden="true" /> Restaurar todas
          </button>
          <button type="submit" className="y-btn y-btn--primario" data-carregando={enviando} disabled={ruim || !mudou || enviando}>
            <Save size={16} aria-hidden="true" /> Salvar frases
          </button>
        </div>
      </form>
    </section>
  );
}
