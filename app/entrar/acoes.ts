"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { emailReservadoParaAdmin } from "@/lib/admin/emails";
import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import { emailLimpo } from "@/lib/identidade/conta";
import { permitir } from "@/lib/limite";

export async function entrarGoogle() {
  await signIn("google", { redirectTo: "/" });
}

export async function entrarConta(_estado: string, formData: FormData): Promise<string> {
  const email = emailLimpo(String(formData.get("email") ?? ""));
  const senha = String(formData.get("senha") ?? "");
  if (!email) return "E-mail ou senha não conferem.";
  try {
    await signIn("conta", { email, senha, redirectTo: "/" });
  } catch (erro) {
    if (erro instanceof AuthError) return "E-mail ou senha não conferem.";
    throw erro;
  }
  return "";
}

export async function criarConta(_estado: string, formData: FormData): Promise<string> {
  const nome = String(formData.get("nome") ?? "");
  const email = emailLimpo(String(formData.get("email") ?? ""));
  const senha = String(formData.get("senha") ?? "");
  if (!email) return "Use um e-mail válido, um nome e uma senha de 8 a 72 caracteres.";
  if (!permitir("criar-conta", 20) || !permitir(`nova-${email}`, 5)) return "Muitas tentativas. Espere um minuto.";
  if (emailReservadoParaAdmin(email)) return "Já existe uma conta com esse e-mail.";
  let criada: Awaited<ReturnType<DiarioArquivo["criarContaConfirmada"]>>;
  try {
    criada = await (await diarioAtual()).criarContaConfirmada(nome, email, senha);
  } catch {
    return "Não consegui guardar a conta. Tente de novo.";
  }
  if (!criada.ok) {
    if (criada.motivo === "manutencao") return "O Yoka está em manutenção. Tente de novo em instantes.";
    return criada.motivo === "existe"
      ? "Já existe uma conta com esse e-mail."
      : "Use um e-mail válido, um nome e uma senha de 8 a 72 caracteres.";
  }
  try {
    await signIn("conta", { email, senha, redirectTo: "/" });
  } catch (erro) {
    if (erro instanceof AuthError) return "A conta foi criada, mas a entrada falhou. Tente entrar.";
    throw erro;
  }
  return "";
}

export async function sair() {
  await signOut({ redirectTo: "/entrar" });
}
