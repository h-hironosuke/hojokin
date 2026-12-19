import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "補助金ナビ｜地域と目的を選ぶだけで、使える補助金・助成金が分かる",
  description: "個人も事業者も。地域と目的を選ぶだけで、国・都道府県・市区町村の補助金、助成金、給付金を一覧で確認できます。",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
