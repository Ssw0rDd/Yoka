"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiPreparo } from "@/lib/cliente/preparo";
import type { ResumoPreparo } from "@/lib/preparo/resumo";
import type { CategoriaVestibular } from "@/lib/vestibular/categorias";
import { Calendario } from "./calendario";
import type { AbaPreparo } from "./comum";
import { Erros } from "./erros";
import { Hoje } from "./hoje";
import { MinhaProva } from "./minha-prova";
import { Redacao } from "./redacao";
import { Simulado } from "./simulado";
import css from "./preparo.module.css";

type Props = {
  aba: AbaPreparo;
  mudarAba: (aba: AbaPreparo) => void;
  nome: string;
  categorias: CategoriaVestibular[];
  abrirMateria: (chave: string, materia: string) => void;
  escolherProva: () => void;
  revisarNoChat: (materia: string, texto: string, origem?: string) => void;
  estudar: (materia: string, texto: string) => void;
  consentir: (ligado: boolean) => Promise<void>;
  avisar: (texto: string, tipo: "ok" | "erro") => void;
  versao: number;
  aoResumo?: (resumo: ResumoPreparo) => void;
};

export function AreaPreparo({ aba, mudarAba, nome, categorias, abrirMateria, escolherProva, revisarNoChat, estudar, consentir, avisar, versao, aoResumo }: Props) {
  const [resumo, setResumo] = useState<ResumoPreparo | null>(null);
  const [erro, setErro] = useState("");
  const rolagem = useRef<HTMLDivElement>(null);
  const subir = useRef(aoResumo);
  useEffect(() => {
    subir.current = aoResumo;
  }, [aoResumo]);

  const recarregar = useCallback(async () => {
    try {
      const dados = await apiPreparo.resumo();
      setResumo(dados);
      subir.current?.(dados);
      setErro("");
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir a área Vestibular."));
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    apiPreparo.resumo()
      .then((dados) => {
        if (!vivo) return;
        setResumo(dados);
        subir.current?.(dados);
        setErro("");
      })
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir a área Vestibular.")));
    return () => {
      vivo = false;
    };
  }, [versao]);

  useEffect(() => {
    rolagem.current?.scrollTo({ top: 0 });
  }, [aba]);

  const marcarItem = async (id: string, feito: boolean) => {
    setResumo((atual) => atual && { ...atual, agenda: { ...atual.agenda, hoje: atual.agenda.hoje.map((item) => (item.id === id ? { ...item, feito } : item)) } });
    try {
      await apiPreparo.mudarItem(id, { feito });
    } catch (falha) {
      avisar(mensagemDe(falha, "Não consegui marcar."), "erro");
    }
    void recarregar();
  };

  const explicar = (texto: string, materia: string, origem?: string) => revisarNoChat(materia, texto, origem);
  const carregando = <p className={css.vazio}><span className="y-girador" /></p>;

  return (
    <div className={css.area} ref={rolagem} data-rolo-preparo>
      <div className={css.miolo}>
        {aba === "hoje" ? (
          resumo ? (
            <Hoje
              resumo={resumo}
              nome={nome}
              irPara={mudarAba}
              abrirMateria={abrirMateria}
              escolherProva={escolherProva}
              marcarItem={(id, feito) => void marcarItem(id, feito)}
              consentir={(ligado) => void consentir(ligado).then(recarregar)}
            />
          ) : erro ? (
            <p className={css.vazio} role="alert">{erro} <button type="button" className={css.cartaoAcao} onClick={() => void recarregar()}>Tentar de novo</button></p>
          ) : carregando
        ) : null}
        {aba === "simulado" ? <Simulado explicarNoChat={explicar} avisar={avisar} aoEntregar={() => void recarregar()} /> : null}
        {aba === "prova" ? <MinhaProva categorias={categorias} escolherProva={escolherProva} revisarNoChat={revisarNoChat} avisar={avisar} aoEntregar={() => void recarregar()} /> : null}
        {aba === "calendario" ? (
          resumo ? <Calendario hoje={resumo.hoje} estudar={estudar} avisar={avisar} aoMudar={() => void recarregar()} /> : carregando
        ) : null}
        {aba === "erros" ? <Erros explicarNoChat={explicar} revisarNoChat={revisarNoChat} avisar={avisar} aoMudar={() => void recarregar()} /> : null}
        {aba === "redacao" ? <Redacao avisar={avisar} aoCorrigir={() => void recarregar()} /> : null}
      </div>
    </div>
  );
}
