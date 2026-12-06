import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Repo Hub",
  description: "Quién está en qué, y el trabajo duplicado antes del PR. Para equipos remotos y sus agentes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`dark ${inter.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full bg-background font-body text-text">{children}</body>
    </html>
  );
}
