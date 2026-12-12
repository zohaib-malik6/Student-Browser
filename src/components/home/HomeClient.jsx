"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/student/Navbar";
import Footer from "@/components/layout/Footer";
import ChatWidget from "@/components/layout/ChatWidget";
import Hero from "@/components/home/Hero";
import FeatureStrip from "@/components/home/FeatureStrip";
import HowItWorks from "@/components/home/HowItWorks";
import WhyUs from "@/components/home/WhyUs";
import DataSection from "@/components/home/DataSection";
import FAQ from "@/components/home/FAQ";
import CTA from "@/components/home/CTA";

export default function HomeClient({ session }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const handleGoToBrowser = () => {
    router.push("/browser");
  };

  useEffect(() => {
    if (searchParams?.get("start") === "1") {
      router.replace("/browser");
    }
  }, [router, searchParams]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-page)] text-[var(--text-main)]">
      <Navbar
        hasActiveSession={session?.status === "ACTIVE"}
        onGetStarted={handleGoToBrowser}
      />

      <main className="flex-1">
        <Hero onStart={handleGoToBrowser} />
        <FeatureStrip />
        <HowItWorks />
        <WhyUs />
        <DataSection />
        <FAQ />
        <CTA onStart={handleGoToBrowser} />
      </main>

      <Footer />
      <ChatWidget />
    </div>
  );
}