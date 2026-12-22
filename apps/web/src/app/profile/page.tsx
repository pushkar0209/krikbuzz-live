"use client";

import Link from "next/link";
import { User, SlidersHorizontal, Trophy, LogOut } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";
import { Badge, Button, Card, Skeleton } from "@/components/ui/Primitives";

export default function ProfilePage() {
  const { user, loading, logout } = useAuth();

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 space-y-6">
        <h1 className="text-3xl font-extrabold tracking-tight">Fan Profile</h1>
        {loading ? (
          <Skeleton className="h-44 w-full" />
        ) : !user ? (
          <Card className="p-6 space-y-4">
            <p className="text-sm text-[var(--text-muted)]">
              Sign in to view your profile, prediction reputation, and personalized team preferences.
            </p>
            <div className="flex gap-3">
              <Link href="/login">
                <Button>Log In</Button>
              </Link>
              <Link href="/signup">
                <Button variant="outline">Sign Up</Button>
              </Link>
            </div>
          </Card>
        ) : (
          <Card className="p-6 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-elevated)] text-[var(--accent)]">
                  <User className="h-6 w-6" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">{user.displayName}</h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    @{user.username} • {user.email}
                  </p>
                </div>
              </div>
              <Badge variant="success">{user.role}</Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 flex items-center gap-3">
                <Trophy className="h-5 w-5 text-amber-400" />
                <div>
                  <p className="text-xs text-[var(--text-muted)]">Prediction Reputation</p>
                  <p className="text-lg font-extrabold tabular-nums">{user.reputation} pts</p>
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <SlidersHorizontal className="h-5 w-5 text-[var(--accent-emerald)]" />
                  <div>
                    <p className="text-xs text-[var(--text-muted)]">Personalization</p>
                    <p className="text-sm font-bold">Teams &amp; Alerts</p>
                  </div>
                </div>
                <Link href="/onboarding">
                  <Button size="sm" variant="outline">Edit</Button>
                </Link>
              </div>
            </div>

            <div className="border-t border-[var(--border)] pt-4 flex justify-end">
              <Button variant="danger" size="sm" onClick={() => logout()}>
                <LogOut className="h-4 w-4" /> Sign Out
              </Button>
            </div>
          </Card>
        )}
      </main>
      <Footer />
    </div>
  );
}
