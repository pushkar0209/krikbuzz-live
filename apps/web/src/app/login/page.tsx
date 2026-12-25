"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth, type AuthUser } from "@/components/Providers";
import { useToast } from "@/components/ui/Toast";
import { Button, Card } from "@/components/ui/Primitives";

const schema = z.object({
  emailOrUsername: z.string().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
});

type FormValues = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const { setSession } = useAuth();
  const { toast } = useToast();
  const [showPw, setShowPw] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const fillDemo = (role: "fan" | "admin") => {
    if (role === "admin") {
      setValue("emailOrUsername", "admin@krikbuzz.live");
      setValue("password", "AdminPassword123!");
    } else {
      setValue("emailOrUsername", "fan@krikbuzz.live");
      setValue("password", "FanPassword123!");
    }
  };

  const onSubmit = async (values: FormValues) => {
    setServerErr(null);
    try {
      const res = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>(
        "/api/v1/auth/login",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      setSession(res.user, res.accessToken, res.refreshToken);
      toast({ type: "success", title: `Welcome back, ${res.user.displayName}` });
      router.push("/");
    } catch (err) {
      setServerErr(err instanceof ApiError ? err.message : "Failed to sign in");
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <Card className="w-full p-6 sm:p-8 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-sm text-[var(--text-muted)]">
              Sign in to your Krikbuzz Live account
            </p>
          </div>

          {serverErr && (
            <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              {serverErr}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="emailOrUsername" className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Email or Username
              </label>
              <input
                id="emailOrUsername"
                type="text"
                {...register("emailOrUsername")}
                className="mt-1.5 h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none focus:border-[var(--accent)]"
              />
              {errors.emailOrUsername && (
                <p className="mt-1 text-xs text-rose-400">{errors.emailOrUsername.message}</p>
              )}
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
              {errors.password && (
                <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full" size="lg">
              <LogIn className="h-4 w-4" />
              {isSubmitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>

          <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-center text-[var(--text-muted)]">
              Quick Demo Access
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => fillDemo("fan")}>
                Fill Fan Demo
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => fillDemo("admin")}>
                Fill Admin Demo
              </Button>
            </div>
          </div>

          <p className="text-center text-xs text-[var(--text-muted)]">
            New to Krikbuzz Live?{" "}
            <Link href="/signup" className="font-semibold text-[var(--accent)] hover:underline">
              Create fan account
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
