"use client";

import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Modal } from "@/app/ui/modal";
import { useRecurso } from "./api";
import { idCurto, NOME_PLANO } from "./formato";
import type { Pagina, PessoaAdmin } from "./tipos";
import estilo from "./admin.module.css";

const TAMANHO = 8;

// Busca rápida de pessoas (Ctrl/Cmd+K): nome, e-mail ou ID. Setas escolhem, Enter abre a ficha.
export function BuscaGlobal({ fechar, escolher }: { fechar: () => void; escolher: (pessoa: PessoaAdmin) => void }) {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [ativo, setAtivo] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  const idLista = useId();

  // O <dialog> põe o foco no primeiro botão; a busca quer o campo.
  useEffect(() => {
    entrada.current?.focus();
  }, []);

  // Só busca depois de 200 ms sem digitar.
  useEffect(() => {
    const limpo = busca.trim().slice(0, 100);
    if (limpo === termo) return;
    const espera = window.setTimeout(() => setTermo(limpo), 200);
    return () => window.clearTimeout(espera);
  }, [busca, termo]);

  const lista = useRecurso<Pagina<PessoaAdmin>>(termo ? `/api/admin/pessoas?pagina=1&tamanho=${TAMANHO}&q=${encodeURIComponent(termo)}` : null);
  const itens = termo ? lista.dados?.itens ?? [] : [];
  // O item ativo não pode passar do fim de uma lista que encolheu.
  const indice = itens.length ? Math.min(ativo, itens.length - 1) : -1;
  const digitando = busca.trim().slice(0, 100) !== termo || lista.carregando;

  return (
    <Modal aberto fechar={fechar} titulo="Buscar pessoa" icone={<Search size={20} aria-hidden="true" />}>
      <div className={estilo.buscaGlobal}>
        <label className={estilo.busca}>
          <span className="sr-only">Nome, e-mail ou ID</span>
          <Search size={16} aria-hidden="true" />
          <input
            ref={entrada}
            className="y-campo"
            type="search"
            role="combobox"
            aria-expanded={itens.length > 0}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-activedescendant={indice >= 0 ? `${idLista}-${indice}` : undefined}
            placeholder="Nome, e-mail ou ID"
            maxLength={100}
            value={busca}
            onChange={(evento) => {
              setBusca(evento.currentTarget.value);
              setAtivo(0);
            }}
            onKeyDown={(evento) => {
              if (evento.key === "ArrowDown" && itens.length) {
                evento.preventDefault();
                setAtivo((indice + 1) % itens.length);
              } else if (evento.key === "ArrowUp" && itens.length) {
                evento.preventDefault();
                setAtivo((indice - 1 + itens.length) % itens.length);
              } else if (evento.key === "Enter" && indice >= 0) {
                evento.preventDefault();
                escolher(itens[indice]!);
              }
            }}
          />
        </label>

        <ul id={idLista} role="listbox" aria-label="Pessoas encontradas" className={estilo.buscaResultados} aria-busy={digitando}>
          {itens.map((pessoa, i) => (
            <li
              key={pessoa.id}
              id={`${idLista}-${i}`}
              role="option"
              aria-selected={i === indice}
              className={estilo.buscaItem}
              onMouseEnter={() => setAtivo(i)}
              onClick={() => escolher(pessoa)}
            >
              <span className="y-avatar" aria-hidden="true">{(pessoa.nome || pessoa.email || "?").trim()[0]?.toLocaleUpperCase("pt-BR") ?? "?"}</span>
              <span className={estilo.pessoaTexto}>
                <strong>{pessoa.nome || "Sem nome"}</strong>
                <span>{pessoa.email || "sem e-mail"} · <code>{idCurto(pessoa.id)}</code></span>
              </span>
              <span className="y-badge" data-cor={pessoa.planoAtual}>{NOME_PLANO[pessoa.planoAtual]}</span>
              {i === indice ? <CornerDownLeft size={14} aria-hidden="true" className={estilo.buscaEnter} /> : null}
            </li>
          ))}
        </ul>
        <p className={estilo.buscaEstado} aria-live="polite">
          {!termo
            ? "Digite para buscar. Setas escolhem, Enter abre a ficha."
            : lista.erro
              ? lista.erro
              : digitando && !itens.length
                ? "Buscando…"
                : itens.length === 0
                  ? "Ninguém com esse nome, e-mail ou ID."
                  : lista.dados && lista.dados.total > itens.length
                    ? `Mostrando ${itens.length} de ${lista.dados.total}. Refine a busca para achar mais rápido.`
                    : itens.length === 1 ? "1 pessoa encontrada." : `${itens.length} pessoas encontradas.`}
        </p>
      </div>
    </Modal>
  );
}
