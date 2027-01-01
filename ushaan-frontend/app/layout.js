import '@fontsource-variable/noto-sans-bengali';
import '@fontsource-variable/noto-serif-bengali';
import './globals.css';
import Navbar from '@/components/Navbar';
import { ListProvider } from '@/lib/useList';

export const metadata = {
  title: { default: 'ঊষাণ', template: '%s | ঊষাণ' },
  description: 'ঊষাণ কমিউনিটি ফান্ড ম্যানেজমেন্ট সিস্টেম',
  icons: { icon: '/ushaan.webp', apple: '/ushaan.png' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="bn" data-theme="light">
      <body className="min-h-dvh flex flex-col">
        <a className="skip" href="#content">মূল অংশে যান</a>
        <ListProvider>
          <Navbar />
          <main id="content" className="flex-1">{children}</main>
        </ListProvider>
        <footer className="print:hidden border-t border-line">
          <div className="shell flex flex-wrap justify-between gap-2 py-6 text-sm text-muted">
            <p>© {new Date().getFullYear()} ঊষাণ। সর্বস্বত্ব সংরক্ষিত।</p>
            <p lang="en">Developed by <a className="font-semibold text-brand hover:underline" href="https://siktobiswas.netlify.app/" target="_blank" rel="noopener noreferrer">Sikto Biswas</a></p>
          </div>
        </footer>
      </body>
    </html>
  );
}
