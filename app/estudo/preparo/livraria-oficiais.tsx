"use client";

import { ExternalLink, FileCheck2, FileText, Landmark } from "lucide-react";
import { useState } from "react";
import type { EdicaoOficial, ExameOficial } from "@/lib/cliente/livraria";
import { exameDe } from "@/lib/vestibular/catalogo";
import { Modal } from "../../ui/modal";
import css from "./preparo.module.css";

export const siglaDe = (exame: string) => exameDe(exame)?.sigla ?? exame.toUpperCase();

export function ProvasOficiais({ exames }: { exames: ExameOficial[] }) {
  const [aberta, setAberta] = useState<{ exame: ExameOficial; edicao: EdicaoOficial } | null>(null);
  const sigla = aberta ? siglaDe(aberta.exame.exame) : "";

  return (
    <section className={css.oficiais} aria-labelledby="livraria-oficiais">
      <div className={css.oficiaisTopo}>
        <h2 id="livraria-oficiais">No site da banca</h2>
        <p>Escolha o ano. A prova e o gabarito abrem no PDF oficial, em outra aba.</p>
      </div>

      {exames.map((exame) => (
        <div key={exame.exame} className={css.oficialExame}>
          <div className={css.oficialCabeca}>
            <strong>{siglaDe(exame.exame)}</strong>
            <span>
              {exame.banca} · {exame.edicoes.length} {exame.edicoes.length === 1 ? "ano" : "anos"}
            </span>
          </div>
          <div className={css.anos} role="group" aria-label={`Anos de ${siglaDe(exame.exame)}`}>
            {exame.edicoes.map((edicao) => (
              <button key={edicao.ano} type="button" className={css.ano} aria-haspopup="dialog" onClick={() => setAberta({ exame, edicao })}>
                {edicao.ano}
              </button>
            ))}
          </div>
        </div>
      ))}

      <Modal
        aberto={Boolean(aberta)}
        fechar={() => setAberta(null)}
        titulo={aberta ? `${sigla} ${aberta.edicao.ano}` : ""}
        icone={<Landmark size={20} aria-hidden="true" />}
        rodape={
          aberta ? (
            <p className={css.oficialCredito}>
              Arquivos de {aberta.exame.banca}
              {aberta.exame.licenca ? ` (licença ${aberta.exame.licenca})` : ""}.{" "}
              <a href={aberta.edicao.acervo} target="_blank" rel="noopener noreferrer">
                Ver o acervo oficial<span className="sr-only"> (abre em outra aba)</span>
              </a>
            </p>
          ) : null
        }
      >
        {aberta ? (
          <ul className={css.partes}>
            {aberta.edicao.partes.map((parte) => (
              <li key={parte.prova} className={css.parte}>
                <div className={css.parteTexto}>
                  <strong>{parte.rotulo}</strong>
                  {parte.nota ? <span>{parte.nota}</span> : null}
                  {parte.gabarito ? null : <span>O acervo oficial não traz o gabarito desta prova.</span>}
                </div>
                <div className={css.parteAcoes}>
                  <a className="y-btn y-btn--primario y-btn--sm" href={parte.prova} target="_blank" rel="noopener noreferrer">
                    <FileText size={15} aria-hidden="true" /> Prova
                    <ExternalLink size={13} aria-hidden="true" />
                    <span className="sr-only"> de {parte.rotulo}, abre o PDF em outra aba</span>
                  </a>
                  {parte.gabarito ? (
                    <a className="y-btn y-btn--suave y-btn--sm" href={parte.gabarito} target="_blank" rel="noopener noreferrer">
                      <FileCheck2 size={15} aria-hidden="true" /> Gabarito
                      <ExternalLink size={13} aria-hidden="true" />
                      <span className="sr-only"> de {parte.rotulo}, abre em outra aba</span>
                    </a>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </Modal>
    </section>
  );
}
