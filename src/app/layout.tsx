import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "FramePilot Studio", description: "استوديو ذكي لإنتاج القصص والفيديوهات" };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}