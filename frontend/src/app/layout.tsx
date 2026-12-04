
import type { Metadata } from 'next';
import type { CSSProperties } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Future Fusion Info Tech EMS — Employee & Operations Platform',
  description:
    'Enterprise employee management, attendance, leave, CRM, project delivery, and operations platform for Future Fusion Info Tech.',
};

const fontVariables = {
  '--font-display': '"Arial", sans-serif',
  '--font-sans': '"Arial", sans-serif',
  '--font-mono': '"Consolas", "Courier New", monospace',
} as CSSProperties;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      style={fontVariables}
    >
      <body>{children}</body>
    </html>
  );
}
