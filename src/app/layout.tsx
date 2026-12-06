import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Repo Hub",
  description: "Quién está en qué, y el trabajo duplicado antes del PR. Para equipos remotos y sus agentes.",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`dark ${inter.variable} ${mono.variable} h-full antialiased`}>
      <head>
        {/* Íconos del diseño (Material Symbols Outlined) */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font, @next/next/google-font-display -- fuente de íconos: display=block evita ver el nombre del ícono */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=block"
        />
      </head>
      <body className="min-h-full bg-background font-body text-text">{children}</body>
    </html>
  );
}
