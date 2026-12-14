import "./globals.css";

export const metadata = {
  title: "Pax ontmoet Maas en Waal",
  description: "Inschrijven voor de matchingsdag van Pax ontmoet Maas en Waal",
};

export default function RootLayout({ children }) {
  return (
    <html lang="nl">
      <body className="min-h-screen font-body">
        <div className="fixed inset-x-0 top-0 z-40 flex h-1.5">
          <div className="flex-1 bg-magenta" />
          <div className="flex-1 bg-leaf" />
          <div className="flex-1 bg-brass" />
          <div className="flex-1 bg-azure" />
          <div className="flex-1 bg-forest" />
        </div>
        {children}
      </body>
    </html>
  );
}
