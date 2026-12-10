import { ActionRow, Container, LinkButton, Section, TextDisplay, Thumbnail, toComponentEmbed } from "discord-component-embed";
import { ComponentEmbed } from "discord-component-embed/react";

export function enderecoPublico(): string | null {
  const bruto = (process.env.AUTH_URL || process.env.NEXTAUTH_URL || "").trim().replace(/\/+$/, "");
  try {
    const url = new URL(bruto);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}

export function CartaoYoka({ base }: { base: string }) {
  return (
    <Container accentColor={0x7c3aed}>
      <Section accessory={<Thumbnail url={`${base}/yoka-logo.png`} description="Logo da Yoka" />}>
        <TextDisplay>
          # Yoka{"\n"}
          Tutor de IA para ENEM e vestibular: explica com fonte, fecha cada dúvida com uma prova curta e tem simulado do dia e redação. Grátis para começar.
        </TextDisplay>
        <TextDisplay>-# Tutor com IA que pergunta antes de explicar.</TextDisplay>
      </Section>
      <ActionRow>
        <LinkButton url={`${base}/entrar`} label="Entrar" />
      </ActionRow>
    </Container>
  );
}

export function CartaoDiscord() {
  const base = enderecoPublico();
  if (!base) return null;
  const cartao = <CartaoYoka base={base} />;
  try {
    toComponentEmbed(cartao);
  } catch {
    return null;
  }
  return <ComponentEmbed>{cartao}</ComponentEmbed>;
}
