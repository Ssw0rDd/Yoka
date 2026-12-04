"use client";

import { ArrowRight, ArrowUp, CircleAlert, Eye, EyeOff, Lock, Mail, User } from "lucide-react";
import { useActionState, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { forcaSenha, rotuloForca } from "@/lib/identidade/forca-senha";
import { Segmento } from "../ui/segmento";
import { criarConta, entrarConta } from "./acoes";
import { sugestaoDeEmail } from "./email";
import estilo from "./entrar.module.css";

type Modo = "entrar" | "criar";

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const NIVEL = { fraca: 1, ok: 2, boa: 3 } as const;

// A key por tentativa remonta o alerta: a mesma mensagem de erro é anunciada de novo a cada envio.
function Erro({ texto, tentativa }: { texto: string; tentativa: number }) {
  if (!texto) return null;
  return (
    <p key={tentativa} className={estilo.erro} role="alert">
      <CircleAlert size={16} aria-hidden="true" />
      <span>{texto}</span>
    </p>
  );
}

function CampoSenha({
  id,
  autoComplete,
  mostrar,
  alternar,
  descricao,
  aoDigitar,
}: {
  id: string;
  autoComplete: string;
  mostrar: boolean;
  alternar: () => void;
  descricao?: string;
  aoDigitar?: (valor: string) => void;
}) {
  const [maiusculas, setMaiusculas] = useState(false);
  const verTecla = (evento: KeyboardEvent<HTMLInputElement>) => setMaiusculas(evento.getModifierState?.("CapsLock") ?? false);
  return (
    <>
    <div className={estilo.campoIcone}>
      <Lock size={16} aria-hidden="true" className={estilo.iconeCampo} />
      <input
        id={id}
        name="senha"
        className={`y-campo ${estilo.entrada} ${estilo.entradaSenha}`}
        type={mostrar ? "text" : "password"}
        autoComplete={autoComplete}
        aria-describedby={descricao}
        required
        minLength={8}
        maxLength={72}
        onInput={aoDigitar ? (evento) => aoDigitar(evento.currentTarget.value) : undefined}
        onKeyDown={verTecla}
        onKeyUp={verTecla}
        onBlur={() => setMaiusculas(false)}
      />
      <button
        type="button"
        className={estilo.olho}
        aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
        aria-pressed={mostrar}
        onClick={alternar}
      >
        {mostrar ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
      </button>
    </div>
    {maiusculas ? (
      <p className={estilo.capsLock} role="status">
        <ArrowUp size={13} aria-hidden="true" /> Caps Lock está ligado
      </p>
    ) : null}
    </>
  );
}

function Rotulo({ para, icone, children }: { para: string; icone: ReactNode; children: ReactNode }) {
  return (
    <label htmlFor={para} className={estilo.rotulo}>
      <span className={estilo.rotuloIcone}>{icone} {children}</span>
    </label>
  );
}

export function FormularioConta({ google }: { google: boolean }) {
  const [erroEntrar, entrar, entrando] = useActionState(entrarConta, "");
  const [erroCriar, criar, criando] = useActionState(criarConta, "");
  const [modo, setModo] = useState<Modo>("entrar");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [abriuSenha, setAbriuSenha] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const campoNome = useRef<HTMLInputElement>(null);
  const campoEmail = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const forca = forcaSenha(senha);
  // No modo entrar, a senha fica recolhida até o e-mail parecer completo, o campo ganhar foco ou o
  // gerenciador de senhas preencher; com erro de login ela já aparece aberta.
  const senhaAberta = modo === "criar" || abriuSenha || EMAIL_VALIDO.test(email.trim()) || Boolean(erroEntrar);

  // Os campos são não controlados; ao trocar de aba, nome e e-mail digitados passam para o outro formulário.
  function trocarModo(proximo: Modo) {
    if (proximo === modo) return;
    setNome(campoNome.current?.value ?? nome);
    setEmail(campoEmail.current?.value ?? email);
    setModo(proximo);
    setMostrarSenha(false);
    setSenha("");
  }

  // O React limpa o formulário depois de uma action. Fixar o defaultValue antes do envio faz nome e
  // e-mail sobreviverem a esse reset; só a senha volta vazia.
  function preservarIdentidade() {
    setTentativa((valor) => valor + 1);
    if (campoNome.current) {
      campoNome.current.defaultValue = campoNome.current.value;
      setNome(campoNome.current.value);
    }
    if (campoEmail.current) {
      campoEmail.current.defaultValue = campoEmail.current.value;
      setEmail(campoEmail.current.value);
    }
  }

  const campoEmailComum = (id: string) => (
    <div className={estilo.campoIcone}>
      <Mail size={16} aria-hidden="true" className={estilo.iconeCampo} />
      <input
        ref={campoEmail}
        id={id}
        name="email"
        className={`y-campo ${estilo.entrada}`}
        type="email"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={80}
        placeholder="voce@exemplo.com"
        defaultValue={email}
        onInput={(evento) => setEmail(evento.currentTarget.value)}
        onKeyDown={(evento) => {
          if (evento.key === "Enter" || evento.key === "Tab") setAbriuSenha(true);
        }}
      />
    </div>
  );
  const sugestao = sugestaoDeEmail(email);
  const avisoEmail = sugestao ? (
    <p className={estilo.sugestaoEmail} role="status">
      Você quis dizer{" "}
      <button
        type="button"
        onClick={() => {
          if (campoEmail.current) campoEmail.current.value = sugestao;
          setEmail(sugestao);
          campoEmail.current?.focus();
        }}
      >
        {sugestao}
      </button>
      ?
    </p>
  ) : null;

  return (
    <div className={estilo.conta}>
      <div className={estilo.separador} role="separator">
        <span>{google ? "ou continue com e-mail" : "acesse com e-mail"}</span>
      </div>
      <Segmento
        className={estilo.modos}
        rotulo="Acesso por e-mail"
        valor={modo}
        mudar={trocarModo}
        opcoes={[
          { valor: "entrar", rotulo: "Entrar" },
          { valor: "criar", rotulo: "Criar conta" },
        ]}
      />
      {modo === "entrar" ? (
        <form
          key="entrar"
          action={entrar}
          className={estilo.form}
          aria-busy={entrando}
          onSubmitCapture={preservarIdentidade}
          onReset={() => setMostrarSenha(false)}
        >
          <div className={estilo.passo}>
            <Rotulo para="entrar-email" icone={<Mail size={14} aria-hidden="true" />}>E-mail</Rotulo>
            {campoEmailComum("entrar-email")}
            {avisoEmail}
          </div>
          <div className={estilo.expansivel} data-aberto={senhaAberta} onFocusCapture={() => setAbriuSenha(true)}>
            <div className={estilo.expansivelMiolo}>
              <div className={estilo.passo}>
                <div className={estilo.rotuloLinha}>
                  <Rotulo para="entrar-senha" icone={<Lock size={14} aria-hidden="true" />}>Senha</Rotulo>
                  <a href="/entrar/senha" className={estilo.esqueci}>Esqueci a senha</a>
                </div>
                <CampoSenha
                  id="entrar-senha"
                  autoComplete="current-password"
                  mostrar={mostrarSenha}
                  alternar={() => setMostrarSenha((valor) => !valor)}
                  aoDigitar={(valor) => { if (valor) setAbriuSenha(true); }}
                />
              </div>
            </div>
          </div>
          <Erro texto={erroEntrar} tentativa={tentativa} />
          <button
            type="submit"
            className="y-btn y-btn--primario y-btn--lg y-btn--bloco"
            disabled={entrando}
            data-carregando={entrando}
          >
            <span>Entrar no Yoka</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {entrando ? <span className="sr-only" role="status">Entrando…</span> : null}
        </form>
      ) : (
        <form
          key="criar"
          action={criar}
          className={estilo.form}
          aria-busy={criando}
          onSubmitCapture={preservarIdentidade}
          onReset={() => {
            setSenha("");
            setMostrarSenha(false);
          }}
        >
          <div className={`${estilo.passo} y-entra`}>
            <Rotulo para="criar-nome" icone={<User size={14} aria-hidden="true" />}>Como quer ser chamado?</Rotulo>
            <div className={estilo.campoIcone}>
              <User size={16} aria-hidden="true" className={estilo.iconeCampo} />
              <input
                ref={campoNome}
                id="criar-nome"
                name="nome"
                className={`y-campo ${estilo.entrada}`}
                type="text"
                autoComplete="nickname"
                required
                minLength={2}
                maxLength={40}
                placeholder="Seu nome"
                defaultValue={nome}
                onInput={(evento) => setNome(evento.currentTarget.value)}
              />
            </div>
          </div>
          <div className={estilo.passo}>
            <Rotulo para="criar-email" icone={<Mail size={14} aria-hidden="true" />}>E-mail</Rotulo>
            {campoEmailComum("criar-email")}
            {avisoEmail}
          </div>
          <div className={estilo.passo}>
            <Rotulo para="criar-senha" icone={<Lock size={14} aria-hidden="true" />}>Senha</Rotulo>
            <CampoSenha
              id="criar-senha"
              autoComplete="new-password"
              descricao="criar-senha-forca"
              mostrar={mostrarSenha}
              alternar={() => setMostrarSenha((valor) => !valor)}
              aoDigitar={setSenha}
            />
            <div className={estilo.forca} id="criar-senha-forca" data-forca={senha ? forca : "vazia"} aria-live="polite">
              <span className={estilo.forcaBarras} aria-hidden="true">
                {[1, 2, 3].map((nivel) => (
                  <i key={nivel} data-cheio={Boolean(senha) && NIVEL[forca] >= nivel} />
                ))}
              </span>
              <span>{senha ? `Senha ${rotuloForca(forca).toLowerCase()}` : "Use pelo menos 8 caracteres."}</span>
            </div>
          </div>
          <Erro texto={erroCriar} tentativa={tentativa} />
          <button
            type="submit"
            className="y-btn y-btn--primario y-btn--lg y-btn--bloco"
            disabled={criando}
            data-carregando={criando}
          >
            <span>Criar conta</span>
            <ArrowRight size={17} aria-hidden="true" />
          </button>
          {criando ? <span className="sr-only" role="status">Criando conta…</span> : null}
        </form>
      )}
    </div>
  );
}
