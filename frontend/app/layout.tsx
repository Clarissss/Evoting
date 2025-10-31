export const metadata = {
  title: "E-Voting",
  description: "E-Voting System"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Noto Sans, Ubuntu, Cantarell, Helvetica Neue, Arial, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"', margin: 0, background: '#f8fafc', color: '#0f172a' }}>{children}</body>
    </html>
  );
}

