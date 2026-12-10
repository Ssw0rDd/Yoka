import { ImageResponse } from "next/og";

export const alt = "Yoka · Tutor de IA para ENEM e vestibular";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagem() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", background: "#000", display: "flex", alignItems: "center", padding: 96 }}>
        <svg width="340" height="340" viewBox="0 0 32 32">
          <path d="M11 4.5h10a7.5 7.5 0 0 1 7.5 7.5v4a7.5 7.5 0 0 1-7.5 7.5h-7.2l-5.1 4.3c-.7.6-1.7 0-1.5-.9l.9-4.1A7.5 7.5 0 0 1 3.5 16v-4A7.5 7.5 0 0 1 11 4.5Z" fill="#7C3AED" />
          <rect x="11.2" y="10.2" width="3.2" height="6.4" rx="1.6" fill="#fff" />
          <rect x="17.6" y="10.2" width="3.2" height="6.4" rx="1.6" fill="#fff" />
          <path d="M14 19.2q2 1.4 4 0" stroke="#fff" strokeWidth="1.5" fill="none" strokeLinecap="round" />
          <path d="M27.2 1c.65 2.95.65 2.95 3.6 3.6-2.95.65-2.95.65-3.6 3.6-.65-2.95-.65-2.95-3.6-3.6 2.95-.65 2.95-.65 3.6-3.6Z" fill="#EC4899" />
        </svg>
        <div style={{ display: "flex", flexDirection: "column", marginLeft: 72 }}>
          <div style={{ fontSize: 150, fontWeight: 800, color: "#fff", lineHeight: 1 }}>Yoka</div>
          <div style={{ width: 160, height: 10, background: "#EC4899", marginTop: 28 }} />
          <div style={{ fontSize: 44, color: "#fff", marginTop: 28 }}>Tutor de IA para ENEM e vestibular</div>
        </div>
      </div>
    ),
    size,
  );
}
