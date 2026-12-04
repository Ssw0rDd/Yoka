"use client";

import { ArrowLeft, CircleAlert, CircleCheck, KeyRound, Lock, Mail, MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AVISO_RESET } from "@/lib/identidade/reset-formato";
import { forcaSenha, rotuloForca } from "@/lib/identidade/forca-senha";
import estilo from "../entrar.module.css";

const NIVEL = { fraca: 1, ok: 2, boa: 3 } as const;

function Voltar({ texto = "Voltar ao entrar" }: { texto?: string }) {
  return (
    <Link href="/entrar" className={estilo.voltar}>
      <ArrowLeft size={15} aria-hidden="true" /> {texto}
    </Link>
  );
}

// Sem e-mail no servidor não tem como mandar o link; melhor dizer isso do que fingir que enviou.
export function SemEmail() {
  return (
    <>
      <span className={estilo.senhaSelo} aria-hidden="true"><KeyRound size={26} /></span>
      <header className={estilo.cartaoTopo}>
        <p className="y-kicker">Yoka · Conta</p>
        <h2 id="senha-titulo" className={estilo.titulo}>Esqueci a senha</h2>
        <p className={estilo.subtitulo}>A recuperação por e-mail está desligada por enquanto.</p>
      </header>
      <Voltar />
    </>
  );
}

// Pede o link de troca. A resposta é a mesma exista ou não a conta (AVISO_RESET), para não revelar e-mails.
export function PedidoSenha() {
  const [email, setEmail] = useState("");
  const [aviso, setAviso] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setOcupado(true);
    setAviso("");
    try {
      const resposta = await fetch("/api/senha/pedido", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const corpo = await resposta.json().catch(() => null) as { aviso?: string; error?: { message?: string } } | null;
      setEnviado(resposta.ok);
      setAviso(corpo?.aviso || corpo?.error?.message || AVISO_RESET);
    } catch {
      setEnviado(false);
      setAviso("Sem conexão. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <>
      <span className={estilo.senhaSelo} data-ok={enviado} aria-hidden="true">
        {enviado ? <MailCheck size={26} /> : <KeyRound size={26} />}
      </span>
      <header className={estilo.cartaoTopo}>
        <p className="y-kicker">Yoka · Conta</p>
        <h2 id="senha-titulo" className={estilo.titulo}>Esqueci a senha</h2>
        <p className={estilo.subtitulo}>Mandamos um link só para trocar a senha. Ele não entra na conta.</p>
      </header>
      <form className={estilo.form} onSubmit={(evento) => void enviar(evento)} aria-busy={ocupado}>
        <div className={estilo.passo}>
          <label htmlFor="reset-email" className={estilo.rotulo}>
            <span className={estilo.rotuloIcone}><Mail size={14} aria-hidden="true" /> E-mail</span>
          </label>
          <div className={estilo.campoIcone}>
            <Mail size={16} aria-hidden="true" className={estilo.iconeCampo} />
            <input
              id="reset-email"
              className={`y-campo ${estilo.entrada}`}
              type="email"
              autoComplete="email"
              required
              maxLength={80}
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(evento) => setEmail(evento.target.value)}
            />
          </div>
        </div>
        {aviso ? (
          <p className={enviado ? estilo.ok : estilo.erro} role="status">
            {enviado ? <CircleCheck size={16} aria-hidden="true" /> : <CircleAlert size={16} aria-hidden="true" />}
            <span>{aviso}</span>
          </p>
        ) : null}
        <button type="submit" className="y-btn y-btn--primario y-btn--lg y-btn--bloco" disabled={ocupado} data-carregando={ocupado}>
          {enviado ? "Enviar de novo" : "Enviar recado"}
        </button>
      </form>
      <Voltar />
    </>
  );
}

// Troca a senha com o token do link. Não abre sessão: depois de trocar, a pessoa entra pelo login normal.
export function TrocaSenha({ token }: { token: string }) {
  const [senha, setSenha] = useState("");
  const [aviso, setAviso] = useState("");
  const [tentativa, setTentativa] = useState(0);
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const forca = forcaSenha(senha);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setOcupado(true);
    setAviso("");
    // Muda a key do alerta para o leitor de tela anunciar de novo um erro repetido.
    setTentativa((valor) => valor + 1);
    try {
      const resposta = await fetch("/api/senha/troca", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, senha }),
      });
      const corpo = await resposta.json().catch(() => null) as { ok?: boolean; error?: { message?: string } } | null;
      if (resposta.ok && corpo?.ok) {
        setOk(true);
        return;
      }
      setAviso(corpo?.error?.message || "Este link não vale mais. Peça outro recado.");
    } catch {
      setAviso("Sem conexão. Tente de novo.");
    } finally {
      setOcupado(false);
    }
  }

  if (ok) {
    return (
      <>
        <span className={estilo.senhaSelo} data-ok="true" aria-hidden="true"><CircleCheck size={26} /></span>
        <header className={estilo.cartaoTopo}>
          <h2 id="senha-titulo" className={estilo.titulo}>Senha nova guardada</h2>
          <p className={estilo.subtitulo}>Entre com o e-mail e a senha nova.</p>
        </header>
        <Link href="/entrar" className="y-btn y-btn--primario y-btn--lg y-btn--bloco">Ir para entrar</Link>
      </>
    );
  }

  return (
    <>
      <span className={estilo.senhaSelo} aria-hidden="true"><Lock size={26} /></span>
      <header className={estilo.cartaoTopo}>
        <p className="y-kicker">Yoka · Conta</p>
        <h2 id="senha-titulo" className={estilo.titulo}>Nova senha</h2>
        <p className={estilo.subtitulo}>Este link só troca a senha. Depois você entra de novo.</p>
      </header>
      <form className={estilo.form} onSubmit={(evento) => void enviar(evento)} aria-busy={ocupado}>
        <div className={estilo.passo}>
          <label htmlFor="reset-senha" className={estilo.rotulo}>
            <span className={estilo.rotuloIcone}><Lock size={14} aria-hidden="true" /> Senha nova</span>
          </label>
          <div className={estilo.campoIcone}>
            <Lock size={16} aria-hidden="true" className={estilo.iconeCampo} />
            <input
              id="reset-senha"
              className={`y-campo ${estilo.entrada}`}
              type="password"
              autoComplete="new-password"
              aria-describedby="reset-senha-forca"
              required
              minLength={8}
              maxLength={72}
              value={senha}
              onChange={(evento) => setSenha(evento.target.value)}
            />
          </div>
          <div className={estilo.forca} id="reset-senha-forca" data-forca={senha ? forca : "vazia"} aria-live="polite">
            <span className={estilo.forcaBarras} aria-hidden="true">
              {[1, 2, 3].map((nivel) => <i key={nivel} data-cheio={Boolean(senha) && NIVEL[forca] >= nivel} />)}
            </span>
            <span>{senha ? `Senha ${rotuloForca(forca).toLowerCase()}` : "Use pelo menos 8 caracteres."}</span>
          </div>
        </div>
        {aviso ? (
          <p key={tentativa} className={estilo.erro} role="alert">
            <CircleAlert size={16} aria-hidden="true" />
            <span>{aviso}</span>
          </p>
        ) : null}
        <button type="submit" className="y-btn y-btn--primario y-btn--lg y-btn--bloco" disabled={ocupado} data-carregando={ocupado}>
          Guardar senha
        </button>
      </form>
      <Voltar />
    </>
  );
}
