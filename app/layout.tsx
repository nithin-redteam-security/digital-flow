import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'DIGITAL FLOW — Data Flow Intelligence', description: 'Understand everything that happens across your digital world.' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
