import "@fontsource-variable/inter/index.css";
import "./globals.css";
export const viewport = { themeColor: "#123B80" };
export const metadata = {
  title: "PG360 · Property management",
  description: "Rooms, residents and rent in one place",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
