import type { Metadata, Viewport } from "next";
import { Noto_Sans_JP } from "next/font/google";
import "./globals.css";

const noto = Noto_Sans_JP({ subsets: ["latin"], weight: ["400", "500", "700", "900"], display: "swap", preload: false, variable: "--font-noto" });

export const metadata: Metadata = {
  title: "補助金ナビ｜もらえる補助金・助成金を10秒で見つける",
  description: "個人も事業者も。地域と目的を選ぶだけで、国・都道府県・市区町村の補助金、助成金、給付金を一覧で確認できます。",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b2545" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" className={noto.variable}>
      <body>{children}</body>
    </html>
  );
}
