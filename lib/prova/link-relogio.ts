export function agendarVencimento(expiraEm: string, aoVencer: () => void): () => void {
  const espera = Math.max(0, Date.parse(expiraEm) - Date.now());
  const timer = setTimeout(aoVencer, Number.isFinite(espera) ? espera : 0);
  return () => clearTimeout(timer);
}
