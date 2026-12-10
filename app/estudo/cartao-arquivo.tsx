import { FileBraces, FileCode, FileSpreadsheet, FileText, type LucideIcon } from "lucide-react";
import { ROTULO_TIPO, tamanhoDoArquivo, type ArquivoLido, type TipoArquivo } from "@/lib/arquivos/texto";
import css from "./estudio.module.css";

export type ArquivoNaTela = Pick<ArquivoLido, "nome" | "tipo" | "paginas" | "caracteres" | "cortado">;

const ICONES: Record<TipoArquivo, LucideIcon> = {
  pdf: FileText,
  docx: FileText,
  texto: FileText,
  markdown: FileText,
  latex: FileText,
  csv: FileSpreadsheet,
  json: FileBraces,
  codigo: FileCode,
};

export function IconeArquivo({ tipo, tamanho = 18 }: { tipo: TipoArquivo; tamanho?: number }) {
  const Icone = ICONES[tipo] ?? FileText;
  return <Icone size={tamanho} aria-hidden="true" />;
}

export function metaDoArquivo(arquivo: ArquivoNaTela): string {
  return `${ROTULO_TIPO[arquivo.tipo] ?? "Arquivo"} · ${tamanhoDoArquivo(arquivo)}`;
}

export function CartaoArquivo({ arquivo }: { arquivo: ArquivoNaTela }) {
  return (
    <div className={css.alunoArquivo} role="group" aria-label="Arquivo enviado">
      <span className={css.arquivoIcone} data-tipo={arquivo.tipo}>
        <IconeArquivo tipo={arquivo.tipo} />
      </span>
      <span className={css.arquivoTexto}>
        <strong title={arquivo.nome}>{arquivo.nome}</strong>
        <small>
          {metaDoArquivo(arquivo)}
          {arquivo.cortado ? <span className={css.arquivoCortado} title="Passou do limite de leitura: a Yoka leu só o começo.">cortado</span> : null}
        </small>
      </span>
    </div>
  );
}
