import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";
import { DemoBanner, Footer, Header, Splash } from "@/components/ui";
import { CapacitorInit } from "@/components/capacitor-init";

const cormorant = Cormorant_Garamond({
  subsets: ["latin"], weight: ["500", "600", "700"], style: ["normal", "italic"],
  variable: "--font-cormorant", display: "swap",
});
const dmSans = DM_Sans({
  subsets: ["latin"], weight: ["400", "500", "700"],
  variable: "--font-dm-sans", display: "swap",
});

export const metadata: Metadata = {
  title: "FAIS JAHIT — Permak & Perbaikan Pakaian di Weru Lor, Cirebon",
  description:
    "Layanan permak dan perbaikan pakaian: potong celana, permak ukuran, ganti kancing & resleting, perbaikan jahitan. Jahitan yang lebih pas.",
};
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#FFFFFF",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${cormorant.variable} ${dmSans.variable}`}>
      <body>
        <Splash />
        <DemoBanner />
        <Header />
        <main>{children}</main>
        <Footer />
        <CapacitorInit />
      </body>
    </html>
  );
}
