"use server";

import { AuthError } from "next-auth";
import { loginEstourado, signIn, signOut } from "@/auth";
import { emailReservadoParaAdmin } from "@/lib/admin/emails";
import { diarioAtual, type DiarioArquivo } from "@/lib/diario/arquivo";
import { emailLimpo } from "@/lib/identidade/conta";
import { hashLotado } from "@/lib/identidade/senha";
import { permitir } from "@/lib/limite";

export async function entrarGoogle() {
  await signIn("google", { redirectTo: "/" });
}

function barreiraDeEntrada(email: string): "limite" | "ocupado" | null {
  if (loginEstourado(email)) return "limite";
  if (hashLotado()) return "ocupado";
  return null;
}

export async function entrarConta(_estado: string, formData: FormData): Promise<string> {
  const email = emailLimpo(String(formData.get("email") ?? ""));
  const senha = String(formData.get("senha") ?? "");
  if (!email) return "E-mail ou senha não conferem.";
  const barreira = barreiraDeEntrada(email);
  if (barreira === "limite") return "Muitas tentativas. Espere um minuto e tente de novo.";
  if (barreira === "ocupado") return "O servidor está ocupado. Tente em alguns segundos.";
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
    if (criada.motivo === "manutencao") return "A Yoka está em manutenção. Tente de novo em instantes.";
    return criada.motivo === "existe"
      ? "Já existe uma conta com esse e-mail."
      : "Use um e-mail válido, um nome e uma senha de 8 a 72 caracteres.";
  }
  const barreira = barreiraDeEntrada(email);
  if (barreira === "limite") return "A conta foi criada. Muitas tentativas de entrada: espere um minuto e entre.";
  if (barreira === "ocupado") return "A conta foi criada. O servidor está ocupado: entre em alguns segundos.";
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
