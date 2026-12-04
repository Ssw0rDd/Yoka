// Envio de e-mail por SMTP com a configuração do ambiente. Devolve false em vez de lançar.
// "smtp-nodemailer" é um alias do nodemailer no package.json; os tipos estão em nodemailer.d.ts.
import nodemailer from "smtp-nodemailer";
import { smtpPronto } from "./smtp";

export { smtpPronto };

type Carta = { para: string; assunto: string; texto: string };
type Transportar = (carta: Carta) => Promise<boolean>;

// Os testes trocam o transporte por um falso; em produção fica null e o envio usa o SMTP.
let transporte: Transportar | null = null;

export function definirTransporte(fn: Transportar | null) {
  transporte = fn;
}

export async function enviarCorreio(para: string, assunto: string, texto: string): Promise<boolean> {
  if (!smtpPronto()) return false;
  try {
    if (transporte) return await transporte({ para, assunto, texto });
    const porta = Number(process.env.SMTP_PORT || 587);
    if (!Number.isInteger(porta) || porta < 1 || porta > 65535) return false;
    const seguro = process.env.SMTP_SECURE === "1" || porta === 465;
    const transmissor = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: porta,
      secure: seguro,
      requireTLS: !seguro,
      // Nada de anexo vindo de arquivo local ou URL; o conteúdo do e-mail sai só do texto.
      disableFileAccess: true,
      disableUrlAccess: true,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" }
        : undefined,
    });
    await transmissor.sendMail({
      from: process.env.SMTP_FROM!.trim(),
      to: para,
      subject: assunto,
      text: texto,
    });
    return true;
  } catch {
    return false;
  }
}
