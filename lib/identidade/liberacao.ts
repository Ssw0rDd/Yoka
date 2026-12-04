import { cache } from "react";

// Uma marca por pedido. O refresh seguinte traz outra e solta a pausa que o navegador ainda mostra.
export const marcaDeLiberacao = cache(() => Date.now());
