import { Code2 } from "lucide-react";

// AGPL-3.0 §13: quem usa uma cópia hospedada pode pegar o código dela.
// O endereço vem de NEXT_PUBLIC_YOKA_REPOSITORIO; sem ele, o link não aparece.
const REPOSITORIO = process.env.NEXT_PUBLIC_YOKA_REPOSITORIO ?? "";

export function enderecoDoCodigo(): string {
  return /^https:\/\/[^\s"'<>]+$/.test(REPOSITORIO) ? REPOSITORIO : "";
}

export function LinkCodigoFonte({ className }: { className?: string }) {
  const endereco = enderecoDoCodigo();
  if (!endereco) return null;
  return (
    <a href={endereco} target="_blank" rel="noopener noreferrer" className={className}>
      <Code2 size={14} aria-hidden="true" />
      Código-fonte
    </a>
  );
}
