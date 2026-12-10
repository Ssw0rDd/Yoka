"use client";

import { BookOpen, CheckCircle2, FileText, ScrollText } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { mensagemDe } from "@/lib/cliente/api";
import { apiLivraria, type ExameOficial, type ItemLivraria } from "@/lib/cliente/livraria";
import type { CategoriaVestibular } from "@/lib/vestibular/categorias";
import { Segmento } from "../../ui/segmento";
import { Carregando, ErroCarregando } from "./comum";
import { ProvasOficiais, siglaDe } from "./livraria-oficiais";
import css from "./preparo.module.css";

type Props = {
  categorias: CategoriaVestibular[];
};

export function Livraria({ categorias }: Props) {
  const [dados, setDados] = useState<{ itens: ItemLivraria[]; oficiais: ExameOficial[] } | null>(null);
  const [erro, setErro] = useState("");
  const [tipo, setTipo] = useState<"prova" | "edital">("prova");
  const [exame, setExame] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setErro("");
    try {
      const resposta = await apiLivraria.lista();
      setDados({ itens: resposta.itens, oficiais: resposta.oficiais ?? [] });
    } catch (falha) {
      setErro(mensagemDe(falha, "Não consegui abrir a Livraria."));
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    apiLivraria.lista()
      .then((resposta) => vivo && setDados({ itens: resposta.itens, oficiais: resposta.oficiais ?? [] }))
      .catch((falha) => vivo && setErro(mensagemDe(falha, "Não consegui abrir a Livraria.")));
    return () => {
      vivo = false;
    };
  }, []);

  const itens = dados?.itens;
  const doTipo = useMemo(() => (itens ?? []).filter((item) => item.tipo === tipo), [itens, tipo]);
  const oficiais = useMemo(() => {
    if (tipo !== "prova") return [];
    const meus = categorias.map((categoria) => categoria.exame);
    const posicao = (id: string) => (meus.includes(id) ? meus.indexOf(id) : 99);
    return [...(dados?.oficiais ?? [])].sort((a, b) => posicao(a.exame) - posicao(b.exame));
  }, [dados, tipo, categorias]);
  const exames = useMemo(() => {
    const meus = categorias.map((categoria) => categoria.exame);
    const siglas = new Map(doTipo.map((item) => [item.exame, item.sigla]));
    for (const oficial of oficiais) if (!siglas.has(oficial.exame)) siglas.set(oficial.exame, siglaDe(oficial.exame));
    return [...siglas.entries()].sort((a, b) => {
      const ia = meus.indexOf(a[0]);
      const ib = meus.indexOf(b[0]);
      if (ia !== ib) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return a[1].localeCompare(b[1], "pt-BR");
    });
  }, [doTipo, oficiais, categorias]);
  const filtroValido = exame && exames.some(([id]) => id === exame) ? exame : null;
  const lista = filtroValido ? doTipo.filter((item) => item.exame === filtroValido) : doTipo;
  const oficiaisVisiveis = filtroValido ? oficiais.filter((oficial) => oficial.exame === filtroValido) : oficiais;
  const anosOficiais = (dados?.oficiais ?? []).reduce((soma, oficial) => soma + oficial.edicoes.length, 0);
  const provas = (itens ?? []).filter((item) => item.tipo === "prova").length + anosOficiais;
  const editais = (itens ?? []).filter((item) => item.tipo === "edital").length;

  return (
    <>
      <div className={css.saudacao}>
        <div>
          <h1>Livraria</h1>
          <p>Provas anteriores direto do site da banca, com o gabarito oficial. As que têm cartão-resposta corrigem aqui mesmo e mandam os erros para o caderno.</p>
        </div>
        <Segmento
          rotulo="Tipo"
          valor={tipo}
          mudar={(valor) => {
            setTipo(valor);
            setExame(null);
          }}
          opcoes={[{ valor: "prova", rotulo: `Provas antigas (${provas})` }, { valor: "edital", rotulo: `Editais (${editais})` }]}
        />
      </div>

      {exames.length > 1 ? (
        <div className={css.chips} role="group" aria-label="Prova">
          <button type="button" className={css.chip} aria-pressed={filtroValido === null} onClick={() => setExame(null)}>Todas</button>
          {exames.map(([id, sigla]) => (
            <button key={id} type="button" className={css.chip} aria-pressed={filtroValido === id} onClick={() => setExame(id)}>{sigla}</button>
          ))}
        </div>
      ) : null}

      {!dados && erro ? <ErroCarregando texto={erro} tentar={() => void carregar()} /> : !dados ? <Carregando /> : null}
      {dados && !lista.length && !oficiaisVisiveis.length ? (
        <p className={css.vazio}>
          {tipo === "prova"
            ? "Nenhuma prova antiga publicada ainda. A equipe vai colocando as provas aqui aos poucos."
            : "Nenhum edital publicado ainda."}
        </p>
      ) : null}

      {lista.length ? (
        <section className={css.livrariaSecao} aria-label={tipo === "prova" ? "Com cartão-resposta" : "Editais"}>
          {tipo === "prova" && oficiaisVisiveis.length ? <h2 className={css.livrariaSecaoTitulo}>Com cartão-resposta na Yoka</h2> : null}
          <div className={css.livrariaGrade}>
            {lista.map((item) => (
              <Link key={item.id} href={`/livraria/${item.id}`} className={css.livrariaItem} data-feita={Boolean(item.feita)}>
                <span className={css.exameTipo}>
                  {item.tipo === "prova" ? <FileText size={12} aria-hidden="true" /> : <ScrollText size={12} aria-hidden="true" />} {item.tipo === "prova" ? "Prova" : "Edital"}
                </span>
                <strong className={css.livrariaTitulo}>{item.sigla} <span>{item.ano}</span></strong>
                {item.rotulo ? <span className={css.livrariaRotulo}>{item.rotulo}</span> : null}
                <span className={css.livrariaMeta}>
                  {item.tipo === "prova" ? `${item.questoes} questões · ` : ""}{item.paginas} {item.paginas === 1 ? "página" : "páginas"}
                </span>
                {item.feita ? (
                  <span className={css.livrariaFeita}>
                    <CheckCircle2 size={14} aria-hidden="true" /> {item.feita.acertos}/{item.feita.total}
                    {item.feita.vezes > 1 ? ` · feita ${item.feita.vezes} vezes` : ""}
                  </span>
                ) : (
                  <span className={css.livrariaAbrir}><BookOpen size={14} aria-hidden="true" /> {item.tipo === "prova" ? "Abrir e fazer" : "Ver o que cobra"}</span>
                )}
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {oficiaisVisiveis.length ? <ProvasOficiais exames={oficiaisVisiveis} /> : null}
    </>
  );
}
