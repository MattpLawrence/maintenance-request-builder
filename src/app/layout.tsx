import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { loadConfig } from "../lib/config.ts";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "WorkOrder Express",
  description: "Create a facilities maintenance request using synthetic demo data.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const notice = loadConfig().EMERGENCY_NOTICE_TEXT;
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body>
        <a className="skip-link" href="#content">Skip to content</a>
        <header className="site-header">
          <Link className="brand" href="/">WorkOrder Express</Link>
          <nav aria-label="Main navigation"><Link href="/">Report an issue</Link><Link href="/coordinator">Coordinator demo</Link></nav>
        </header>
        <section className="shared-notices" aria-label="Site notices">
          <p className="emergency-notice">{notice}</p>
          <p>For facilities issues involving buildings, utilities, and shared spaces. Production equipment uses the site&apos;s established process.</p>
        </section>
        <div id="content">{children}</div>
      </body>
    </html>
  );
}
