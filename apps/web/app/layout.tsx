import "./globals.css";
export const metadata = { title: "DocChat" };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body className="bg-slate-50 text-slate-900 min-h-screen">{children}</body></html>;
}
