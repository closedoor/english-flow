import type { Metadata } from "next";
import "./globals.css";
import { APP_BUILD_COMMIT } from "./version-utils";
import { TOTAL_SENTENCE_COUNT } from "./sentence-ranges";

const OFFICIAL_SITE = "https://english-flow-mwnn.onrender.com";
const socialDescription = "高频词 · 日常长短句 · 看中文说英文";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.ENGLISH_FLOW_RENDER_EXPORT === "1" && process.env.RENDER_EXTERNAL_URL
      ? process.env.RENDER_EXTERNAL_URL
      : OFFICIAL_SITE,
  ),
  title: "词流英语",
  other: {
    "english-flow-build": APP_BUILD_COMMIT,
    viewport: "width=device-width, initial-scale=1, viewport-fit=cover",
  },
  description: `用 NGSL 高频词和 ${TOTAL_SENTENCE_COUNT.toLocaleString("en-US")} 组英汉句练习听力与口语。`,
  openGraph: {
    title: "词流英语",
    description: socialDescription,
    url: "/",
    siteName: "词流英语",
    images: [{ url: "/og.png", width: 1731, height: 909, alt: "词流英语学习内容概览" }],
    locale: "zh_CN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "词流英语",
    description: socialDescription,
    images: ["/og.png"],
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "词流英语",
  },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/apple-touch-icon.png",
  },
};

// Vinext supplies default width/scale but its viewport serializer omits
// viewport-fit. Disable that tag so the complete declaration above is the only one.
export const viewport = {
  width: undefined,
  initialScale: undefined,
  themeColor: "#f7f6f1",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
