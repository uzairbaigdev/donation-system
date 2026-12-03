import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
<<<<<<< HEAD
  title: "Donation Manager",
=======
  title: "Donation Management System & Analytics Platform | Saylani",
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  description: "Manage Sadqa boxes, coordinate collection teams, and understand donation performance across locations.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className="h-full antialiased">
      <body className="min-h-full bg-background font-sans text-foreground">{children}</body>
    </html>
  );
}
