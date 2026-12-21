"use client";

import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";

export default function ProfilePage() {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-10 space-y-6">
        <h1 className="text-3xl font-bold">Fan Profile</h1>
        {loading ? (
          <div className="h-32 rounded-2xl animate-pulse bg-slate-800/60" />
        ) : !user ? (
          <div className="rounded-2xl border p-6 space-y-3" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <p className="text-slate-300">Sign in to view your profile, predictions, and preferences.</p>
            <div className="flex gap-3">
              <Link href="/login" className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white">Log In</Link>
              <Link href="/signup" className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold">Sign Up</Link>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
            <div>
              <h2 className="text-xl font-bold">{user.displayName}</h2>
              <p className="text-sm text-slate-400">@{user.username} • {user.email}</p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-400">Role: {user.role}</span>
              <span className="rounded-full bg-amber-500/20 px-3 py-1 font-semibold text-amber-300">Reputation: {user.reputation} pts</span>
            </div>
            <Link href="/onboarding" className="inline-block rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold hover:bg-slate-800">
              Update Favorite Teams & Preferences
            </Link>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
