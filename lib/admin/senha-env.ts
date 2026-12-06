import { diarioAtual } from "@/lib/diario/arquivo";

export async function aplicarSenhaAdmin(): Promise<void> {
  const senha = process.env.ADMIN_SENHA ?? "";
  if (!senha) return;
  const lista = (nome: string) => (process.env[nome] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const emails = lista("ADMIN_EMAILS");
  const ids = lista("ADMIN_USER_IDS");
  if (!emails.length) {
    console.warn("[admin] ADMIN_SENHA está definida, mas ADMIN_EMAILS está vazio.");
    return;
  }
  const diario = await diarioAtual();
  for (const [indice, email] of emails.entries()) {
    try {
      const resultado = await diario.garantirContaAdmin(email, senha, ids[indice]);
      if (resultado === "igual") continue;
      const conta = (await diario.autenticar(email, senha))!;
      console.info(`[admin] ${resultado === "criada" ? "conta criada" : "senha atualizada"} para ${email}.`);
      if (!ids.includes(conta.id)) {
        console.warn(`[admin] Para ${email} ter acesso ao painel, coloque ${conta.id} em ADMIN_USER_IDS.`);
      }
    } catch (erro) {
      console.error(`[admin] Não consegui aplicar ADMIN_SENHA para ${email}:`, (erro as Error).message);
    }
  }
}
