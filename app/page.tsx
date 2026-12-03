<<<<<<< HEAD
import { Suspense } from "react";
import { AnalyticsPreview, AnalyticsPreviewFallback } from "@/components/landing/analytics-preview";
=======
import { AnalyticsPreview } from "@/components/landing/analytics-preview";
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
import { Features } from "@/components/landing/features";
import { Footer } from "@/components/landing/footer";
import { Hero } from "@/components/landing/hero";
import { Navbar } from "@/components/landing/navbar";
import { StatsStrip } from "@/components/landing/stats-strip";
import { Workflow } from "@/components/landing/workflow";

export default function Home() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <StatsStrip />
        <Workflow />
        <Features />
<<<<<<< HEAD
        <Suspense fallback={<AnalyticsPreviewFallback />}><AnalyticsPreview /></Suspense>
=======
        <AnalyticsPreview />
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      </main>
      <Footer />
    </>
  );
}
