// Teclado da revisão de cartões: Espaço vira, 1 errei, 2 acertei (só com o cartão virado).
export function deveVirar(tecla: string, temCartao: boolean): boolean {
  return tecla === " " && temCartao;
}

export function atalhoDoCartao(
  tecla: string,
  temCartao: boolean,
  virado: boolean,
  noBotao: boolean,
): { virar: boolean; resultado: "acertei" | "errei" | null } {
  // Com foco num botão, o Espaço já aciona o próprio botão; aqui não vira.
  if (noBotao) return { virar: false, resultado: resultadoDaTecla(tecla, virado) };
  if (deveVirar(tecla, temCartao)) return { virar: true, resultado: null };
  return { virar: false, resultado: resultadoDaTecla(tecla, virado) };
}

export function proximoVirado(virado: boolean, tecla: string): boolean {
  return tecla === " " ? !virado : virado;
}

export function resultadoDaTecla(tecla: string, virado: boolean): "acertei" | "errei" | null {
  if (!virado) return null;
  if (tecla === "1") return "errei";
  if (tecla === "2") return "acertei";
  return null;
}
