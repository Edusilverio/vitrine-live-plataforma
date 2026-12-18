import type { Metadata } from "next";
import { Jost } from "next/font/google";
import "./globals.css";

const jost = Jost({ subsets: ["latin"], variable: "--font-jost", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Vitrine Live", template: "%s · Vitrine Live" },
  description: "Plataforma interna da Vitrine Live",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/icone.svg" },
};

// Aplica o tema salvo (ou o do sistema) antes da primeira pintura, sem piscar.
const SCRIPT_TEMA = `try{var t=localStorage.getItem("vl:tema");if(t==="escuro"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={jost.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
