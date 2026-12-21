import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { MatchCentreView } from "@/components/MatchCentreView";

export default async function MatchPredictionsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1"><MatchCentreView matchId={id} initialTab="predictions" /></main>
      <Footer />
    </div>
  );
}
