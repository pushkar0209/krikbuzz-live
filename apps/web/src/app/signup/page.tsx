"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { useAuth, type AuthUser } from "@/components/Providers";
import { useToast } from "@/components/ui/Toast";
import { apiFetch, ApiError } from "@/lib/api";
import { Button, Card } from "@/components/ui/Primitives";

const schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type FormValues = z.infer<typeof schema>;

export default function SignupPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { toast } = useToast();
  const [showPw, setShowPw] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    setServerErr(null);
    try {
      const res = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>(
        "/api/auth/signup",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      setSession(res.user, res.accessToken, res.refreshToken);
      toast({ type: "success", title: "Account created!", message: "Customize your favorite teams next." });
      router.push("/onboarding");
    } catch (err) {
      setServerErr(err instanceof ApiError ? err.message : "Signup failed");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <Card className="w-full p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Create Fan Account</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Join Krikbuzz Live for predictions, fan chat, and personalized feeds
            </p>
          </div>

          {serverErr && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              {serverErr}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="name" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Full Name
              </label>
              <input
                id="name"
                {...register("name")}
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name.message}</p>}
            </div>

            <div>
              <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Email
              </label>
              <input
                id="email"
                type="email"
                {...register("email")}
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
            </div>

            <div>
              <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="password"
                  type={showPw ? "text" : "password"}
                  {...register("password")}
                  className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-10 text-sm outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              <UserPlus className="h-4 w-4" />
              {isSubmitting ? "Creating account..." : "Sign Up"}
            </Button>
          </form>

          <p className="text-center text-xs text-[var(--text-muted)]">
            Already have an account?{" "}
            <Link href="/login" className="font-semibold text-[var(--accent)] hover:underline">
              Log in
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
