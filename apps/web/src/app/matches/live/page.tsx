import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCentreView } from "@/components/MatchCentreView";

export const dynamic = "force-dynamic";

export default function LiveMatchPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1">
        <MatchCentreView matchId="demo" initialTab="overview" />
      </main>
      <Footer />
    </div>
  );
}
