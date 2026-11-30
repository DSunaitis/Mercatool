import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "MercaTool AI — Gestão Inteligente da Despensa",
  description:
    "Assistente inteligente de gestão alimentar doméstica: inventário, receitas IA, listas de compras automáticas e comparador de preços em Portugal.",
  keywords: ["MercaTool", "despensa", "receitas IA", "lista de compras", "comparador preços", "Portugal", "SaaS"],
  authors: [{ name: "MercaTool AI" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "MercaTool AI",
    description: "Saiba o que tem. Saiba o que cozinhar. Saiba o que comprar.",
    siteName: "MercaTool AI",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
      </body>
    </html>
  );
}
