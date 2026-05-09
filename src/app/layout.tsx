import type { Metadata, Viewport } from "next";
import "./globals.css";
import { TopNav, MobileBottomNav } from "@/components/layout/navigation";

export const metadata: Metadata = {
  title: "女娲智库 · 蒸馏任何人的思维方式",
  description:
    "基于女娲 Skills，克隆任何人物作为虚拟专家，邀请他们回答你的问题。",
  icons: {
    icon: [{ url: "/favicon.ico" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#6d28d9",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <TopNav />
        <main className="min-h-[calc(100dvh-3.5rem)] pb-20 md:pb-0">
          {children}
        </main>
        <MobileBottomNav />
      </body>
    </html>
  );
}
