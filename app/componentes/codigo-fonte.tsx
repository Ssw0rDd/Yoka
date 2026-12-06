import { Code2 } from "lucide-react";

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
