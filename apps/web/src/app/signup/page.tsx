"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Navbar } from "@/components/Navbar";
import { useAuth, type AuthUser } from "@/components/Providers";
import { apiFetch, ApiError } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>("/api/auth/signup", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      setSession(res.user, res.accessToken, res.refreshToken);
      router.push("/onboarding");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Signup failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl border p-6 space-y-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
          <h1 className="text-2xl font-bold">Create Fan Account</h1>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Full Name</label>
            <input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }} />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password (min 8 chars)</label>
            <input required minLength={8} type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm" style={{ borderColor: "var(--border)" }} />
          </div>
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button disabled={submitting} type="submit" className="w-full rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white">
            {submitting ? "Creating account..." : "Sign Up"}
          </button>
          <p className="text-xs text-center text-slate-400">
            Already have an account? <Link href="/login" className="text-emerald-400 underline">Log in</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
