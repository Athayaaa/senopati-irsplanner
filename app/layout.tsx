import type { Metadata } from "next";
import "./globals.css";
import "./extra.css";
import "./manual.css";
import "./manual-extra.css";
import "./manual-scroll.css";
import "./saved-schedules.css";
import "./print.css";
import "./config.css";
import "./category.css";

export const metadata: Metadata = {
  title: "Senopati IRS Planner",
  description: "Susun jadwal kuliah tanpa bentrok"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
