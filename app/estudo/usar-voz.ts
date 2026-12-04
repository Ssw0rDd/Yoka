"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ErroApi, mensagemDe } from "@/lib/cliente/api";
import { acaoDoMicrofone, calarNaPausa, deveSoltarGravador, transcreverDepoisDeSoltar } from "@/lib/voz/microfone";
import type { TipoAviso } from "../ui/avisos";

export type Voz = ReturnType<typeof useVoz>;

function soltarAudio(audio: HTMLAudioElement | null) {
  if (!audio) return;
  audio.pause();
  const url = audio.src;
  audio.src = "";
  if (url.startsWith("blob:")) URL.revokeObjectURL(url);
}

// Ditado no compositor e leitura em voz alta das respostas.
export function useVoz(avisar: (mensagem: string, tipo?: TipoAviso) => void) {
  const [gravando, setGravando] = useState(false);
  const [transcrevendo, setTranscrevendo] = useState(false);
  const [falando, setFalando] = useState(false);
  const [carregandoFala, setCarregandoFala] = useState(false);
  const [textoFalando, setTextoFalando] = useState("");
  const gravador = useRef<MediaRecorder | null>(null);
  const tocando = useRef<HTMLAudioElement | null>(null);
  const textoAtual = useRef("");
  const leitura = useRef<AbortController | null>(null);
  const ditado = useRef<AbortController | null>(null);
  // Liga quando a pausa ou o desmonte mandam calar: o que ainda estiver chegando (microfone, transcrição) é descartado.
  const calado = useRef(false);

  const cancelarDitado = useCallback(() => {
    ditado.current?.abort();
    ditado.current = null;
  }, []);

  const parar = useCallback(() => {
    leitura.current?.abort();
    leitura.current = null;
    const audio = tocando.current;
    tocando.current = null;
    textoAtual.current = "";
    soltarAudio(audio);
    setFalando(false);
    setCarregandoFala(false);
    setTextoFalando("");
  }, []);

  const soltarMicrofone = useCallback(() => {
    calado.current = true;
    cancelarDitado();
    const rec = gravador.current;
    if (rec && deveSoltarGravador(rec.state)) rec.stop();
  }, [cancelarDitado]);

  // Um botão só: grava, para de gravar ou, durante a transcrição, cancela.
  const alternarGravacao = useCallback(async (aoTranscrever: (texto: string) => void) => {
    if (acaoDoMicrofone(gravador.current?.state === "recording", ditado.current !== null) === "cancelar") {
      cancelarDitado();
      return;
    }
    if (gravador.current?.state === "recording") {
      gravador.current.stop();
      return;
    }
    let fluxo: MediaStream;
    calado.current = false;
    try {
      fluxo = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      avisar("O navegador não entregou o microfone. Libere o acesso nas permissões do site.", "erro");
      return;
    }
    // A pausa pode ter chegado enquanto o navegador pedia permissão.
    if (calado.current) {
      fluxo.getTracks().forEach((faixa) => faixa.stop());
      return;
    }
    const rec = new MediaRecorder(fluxo);
    const pedacos: Blob[] = [];
    rec.ondataavailable = (evento) => {
      if (evento.data.size) pedacos.push(evento.data);
    };
    // Ditado tem teto de um minuto; depois disso para sozinho e transcreve o que tem.
    const teto = window.setTimeout(() => {
      if (rec.state === "recording") rec.stop();
    }, 60_000);
    rec.onstop = async () => {
      window.clearTimeout(teto);
      setGravando(false);
      fluxo.getTracks().forEach((faixa) => faixa.stop());
      if (!transcreverDepoisDeSoltar(calado.current)) return;
      const blob = new Blob(pedacos, { type: rec.mimeType || "audio/webm" });
      // Menos de 800 bytes é clique sem fala; nem gasta a transcrição.
      if (blob.size < 800) return;
      const controle = new AbortController();
      ditado.current = controle;
      setTranscrevendo(true);
      try {
        const { texto } = await api.transcrever(blob, controle.signal);
        if (controle.signal.aborted) return;
        if (texto) aoTranscrever(texto);
      } catch (erro) {
        if (erro instanceof ErroApi && calarNaPausa(erro.codigo)) return;
        avisar(mensagemDe(erro, "A transcrição falhou. Tente falar de novo."), "erro");
      } finally {
        if (ditado.current === controle) ditado.current = null;
        setTranscrevendo(false);
      }
    };
    gravador.current = rec;
    // Fatias de 1s: os pedaços vão chegando durante a gravação, em vez de um blob só no stop.
    rec.start(1000);
    setGravando(true);
  }, [avisar, cancelarDitado]);

  const ouvir = useCallback(async (texto: string) => {
    calado.current = false;
    // Ouvir de novo a mesma resposta que está tocando funciona como parar.
    if (tocando.current && textoAtual.current === texto && !tocando.current.paused) {
      parar();
      return;
    }
    parar();
    const controle = new AbortController();
    leitura.current = controle;
    textoAtual.current = texto;
    setCarregandoFala(true);
    setTextoFalando(texto);
    try {
      const blob = await api.falar(texto, controle.signal);
      // A pessoa pode ter pedido outra leitura enquanto este áudio chegava.
      if (controle.signal.aborted || textoAtual.current !== texto) return;
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      tocando.current = audio;
      audio.onended = () => {
        if (tocando.current === audio) parar();
      };
      await audio.play();
      setCarregandoFala(false);
      setFalando(true);
    } catch (erro) {
      if (erro instanceof ErroApi && calarNaPausa(erro.codigo)) {
        parar();
        return;
      }
      if (textoAtual.current === texto) parar();
      avisar(erro instanceof ErroApi ? erro.message : "O navegador bloqueou o som. Toque em Ouvir de novo.", "erro");
    }
  }, [avisar, parar]);

  // Conta pausada no meio do uso: cala a leitura, cancela a transcrição e solta o microfone.
  useEffect(() => {
    const aoPausar = () => {
      calado.current = true;
      parar();
      cancelarDitado();
      if (gravador.current && deveSoltarGravador(gravador.current.state)) gravador.current.stop();
    };
    window.addEventListener("yoka-pausa", aoPausar);
    return () => {
      window.removeEventListener("yoka-pausa", aoPausar);
      calado.current = true;
      leitura.current?.abort();
      ditado.current?.abort();
      ditado.current = null;
      const rec = gravador.current;
      gravador.current = null;
      if (rec && deveSoltarGravador(rec.state)) rec.stop();
      const audio = tocando.current;
      tocando.current = null;
      soltarAudio(audio);
    };
  }, [cancelarDitado, parar]);

  return useMemo(
    () => ({ gravando, transcrevendo, falando, carregandoFala, textoFalando, alternarGravacao, ouvir, parar, cancelarDitado, soltarMicrofone }),
    [gravando, transcrevendo, falando, carregandoFala, textoFalando, alternarGravacao, ouvir, parar, cancelarDitado, soltarMicrofone],
  );
}
