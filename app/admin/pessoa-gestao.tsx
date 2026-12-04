"use client";

import { KeyRound, MessageCirclePlus, NotebookPen, Save } from "lucide-react";
import { useState } from "react";
import { LIMITE_EXTRAS_POR_VEZ, LIMITE_NOTA, type NotaInterna } from "@/lib/admin/nota";
import { useAvisos } from "@/app/ui/avisos";
import { mensagemAdmin, pedirAdmin, useRecurso } from "./api";
import { quando } from "./formato";
import { ContadorCaracteres, DialogoConfirmar, ErroCarga } from "./partes";
import type { FichaPessoa, PessoaAdmin } from "./tipos";
import estilo from "./admin.module.css";

// `salva` guarda o último texto aceito pelo servidor; é contra ele que se mede se houve mudança.
function EditorNota({ id, inicial, autor, aoSalvar }: {
  id: string;
  inicial: NotaInterna | null;
  autor: string | null;
  aoSalvar: (nota: NotaInterna | null) => void;
}) {
  const avisar = useAvisos();
  const [texto, setTexto] = useState(inicial?.texto ?? "");
  const [salva, setSalva] = useState(inicial?.texto ?? "");
  const [enviando, setEnviando] = useState(false);
  const longa = texto.trim().length > LIMITE_NOTA;
  const mudou = texto.trim() !== salva.trim();

  async function salvar() {
    const anterior = salva;
    setEnviando(true);
    // Otimista: a nota conta como salva já; volta se o servidor recusar.
    setSalva(texto);
    try {
      const resposta = await pedirAdmin<{ nota: NotaInterna | null }>(`/api/admin/pessoas/${encodeURIComponent(id)}/nota`, {
        method: "PUT",
        corpo: { texto },
      });
      aoSalvar(resposta.nota);
      avisar(resposta.nota ? "Nota interna salva." : "Nota interna apagada.", "ok");
    } catch (erro) {
      setSalva(anterior);
      avisar(mensagemAdmin(erro), "erro");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form
      className={estilo.gestaoBloco}
      onSubmit={(evento) => {
        evento.preventDefault();
        if (!longa && mudou) void salvar();
      }}
    >
      <label className={estilo.gestaoTitulo} htmlFor={`nota-${id}`}>
        <NotebookPen size={15} aria-hidden="true" /> Nota interna
      </label>
      <textarea
        id={`nota-${id}`}
        className="y-campo"
        rows={4}
        maxLength={LIMITE_NOTA + 200}
        value={texto}
        aria-invalid={longa}
        aria-describedby={`nota-ajuda-${id}`}
        placeholder="Só a equipe vê. Ex.: pediu reembolso em 02/12, combinar retorno."
        onChange={(evento) => setTexto(evento.currentTarget.value)}
      />
      <ContadorCaracteres texto={texto} minimo={0} maximo={LIMITE_NOTA} />
      <p id={`nota-ajuda-${id}`} className="y-ajuda">
        {inicial && !mudou ? `Editada ${quando(inicial.em)}${autor ? ` por ${autor}` : ""}. ` : ""}Nunca aparece para a pessoa. Em branco apaga.
      </p>
      <div className={estilo.acoesForm}>
        <button type="submit" className="y-btn y-btn--sm y-btn--primario" data-carregando={enviando} disabled={!mudou || longa || enviando}>
          <Save size={14} aria-hidden="true" /> Salvar nota
        </button>
      </div>
    </form>
  );
}

// O que só a equipe faz com uma pessoa: nota interna, perguntas extras e e-mail de senha.
export function GestaoPessoa({ pessoa, aoMudar }: { pessoa: PessoaAdmin; aoMudar?: () => void }) {
  const avisar = useAvisos();
  const ficha = useRecurso<FichaPessoa>(`/api/admin/pessoas/${encodeURIComponent(pessoa.id)}`);
  const { substituir } = ficha;
  const [extras, setExtras] = useState("5");
  const [dandoExtras, setDandoExtras] = useState(false);
  const [confirmarSenha, setConfirmarSenha] = useState(false);
  const dados = ficha.dados;
  // A ficha traz a pessoa mais atual; até ela chegar, vale a da lista.
  const atual = dados?.pessoa ?? pessoa;
  const extrasNumero = Number(extras);
  const extrasValidos = Number.isInteger(extrasNumero) && extrasNumero >= 1 && extrasNumero <= LIMITE_EXTRAS_POR_VEZ;

  async function darExtras() {
    setDandoExtras(true);
    try {
      const resposta = await pedirAdmin<{ extrasHoje: number; pessoa: PessoaAdmin | null }>(
        `/api/admin/pessoas/${encodeURIComponent(pessoa.id)}/extras`,
        { method: "POST", corpo: { quantidade: extrasNumero } },
      );
      substituir((anterior) => ({ ...anterior, extrasHoje: resposta.extrasHoje, pessoa: resposta.pessoa ?? anterior.pessoa }));
      avisar(`+${extrasNumero} ${extrasNumero === 1 ? "pergunta extra" : "perguntas extras"} para hoje.`, "ok");
      aoMudar?.();
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
    } finally {
      setDandoExtras(false);
    }
  }

  async function mandarSenha(): Promise<boolean> {
    try {
      await pedirAdmin(`/api/admin/pessoas/${encodeURIComponent(pessoa.id)}/senha`, { method: "POST" });
      avisar(`E-mail de redefinição enviado para ${atual.email || "a pessoa"}.`, "ok");
      return true;
    } catch (erro) {
      avisar(mensagemAdmin(erro), "erro");
      return false;
    }
  }

  if (!dados && ficha.erro) return <ErroCarga mensagem={ficha.erro} tentar={ficha.recarregar} />;
  if (!dados) {
    return (
      <div className={estilo.gestao} aria-busy="true" aria-label="Carregando a ficha">
        <div className={`y-esqueleto ${estilo.esqueletoGestao}`} />
        <div className={`y-esqueleto ${estilo.esqueletoGestao}`} style={{ animationDelay: "120ms" }} />
      </div>
    );
  }

  const motivoSenha = !dados.temSenha
    ? "Essa pessoa entra com Google: não há senha para redefinir."
    : !dados.resetDisponivel
      ? "O servidor não tem e-mail (SMTP) configurado, então não dá para mandar o link."
      : "Manda o mesmo link de “esqueci a senha” para o e-mail da conta. Vale 30 minutos.";

  return (
    <section className={estilo.gestao} aria-label="Gestão da conta">
      <EditorNota
        id={pessoa.id}
        inicial={dados.nota}
        autor={dados.nota ? dados.nomes[dados.nota.adminId] ?? null : null}
        aoSalvar={(nota) => substituir((anterior) => ({ ...anterior, nota }))}
      />
      <div className={estilo.gestaoBloco}>
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            if (extrasValidos) void darExtras();
          }}
          style={{ display: "grid", gap: 8 }}
        >
          <label className={estilo.gestaoTitulo} htmlFor={`extras-${pessoa.id}`}>
            <MessageCirclePlus size={15} aria-hidden="true" /> Perguntas extras para hoje
          </label>
          <p className="y-ajuda" aria-live="polite">
            Hoje: {atual.usadasHoje} de {atual.tetoHoje} usadas{dados.extrasHoje ? ` (inclui ${dados.extrasHoje} extras)` : ""}. Some além da cota do plano; zera à meia-noite.
          </p>
          <div className={estilo.gestaoLinha}>
            <input
              id={`extras-${pessoa.id}`}
              className="y-campo"
              type="number"
              min={1}
              max={LIMITE_EXTRAS_POR_VEZ}
              inputMode="numeric"
              value={extras}
              aria-invalid={!extrasValidos}
              onChange={(evento) => setExtras(evento.currentTarget.value)}
            />
            <button type="submit" className="y-btn y-btn--sm" data-carregando={dandoExtras} disabled={!extrasValidos || dandoExtras}>
              Dar extras
            </button>
          </div>
        </form>
        <div className={estilo.gestaoSenha}>
          <span className={estilo.gestaoTitulo}><KeyRound size={15} aria-hidden="true" /> Senha</span>
          <p className="y-ajuda">{motivoSenha}</p>
          <button
            type="button"
            className="y-btn y-btn--sm"
            disabled={!dados.temSenha || !dados.resetDisponivel}
            onClick={() => setConfirmarSenha(true)}
          >
            Enviar e-mail de redefinição…
          </button>
        </div>
      </div>
      {confirmarSenha ? (
        <DialogoConfirmar
          titulo="Enviar redefinição de senha"
          texto={`Vamos mandar para ${atual.email} o link para criar uma senha nova. A senha atual continua valendo até a pessoa trocar.`}
          acao="Enviar e-mail"
          tom="primario"
          fechar={() => setConfirmarSenha(false)}
          confirmar={mandarSenha}
        />
      ) : null}
    </section>
  );
}
