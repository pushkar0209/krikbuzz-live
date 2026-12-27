"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  Radio,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { apiFetch, ApiError } from "@/lib/api";
import { useAuth, type AuthUser } from "@/components/Providers";
import { useToast } from "@/components/ui/Toast";
import { Badge, Button, Card } from "@/components/ui/Primitives";

const loginSchema = z.object({
  emailOrUsername: z.string().min(1, "Email or username is required"),
  password: z.string().min(1, "Password is required"),
});

const signupSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(50),
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

type LoginValues = z.infer<typeof loginSchema>;
type SignupValues = z.infer<typeof signupSchema>;

const FORMAT_OPTIONS = ["T20", "ODI", "Test", "IPL"] as const;
const POPULAR_TEAMS = [
  "India",
  "Australia",
  "England",
  "Mumbai Indians",
  "Royal Challengers Bengaluru",
  "Chennai Super Kings",
];

function getPasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  const colors = [
    "bg-rose-500",
    "bg-rose-400",
    "bg-amber-400",
    "bg-emerald-400",
    "bg-[var(--accent)]",
  ];
  return { score, label: labels[score], color: colors[score] };
}

function AuthExperienceInner({ initialMode }: { initialMode: "login" | "signup" }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextUrl = searchParams.get("next") || "/";
  const { user, setSession, logout } = useAuth();
  const { toast } = useToast();

  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [signupStep, setSignupStep] = useState<1 | 2>(1);
  const [showPw, setShowPw] = useState(false);
  const [serverErr, setServerErr] = useState<string | null>(null);
  const [selectedFormats, setSelectedFormats] = useState<string[]>(["T20", "IPL"]);
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const [completingSignup, setCompletingSignup] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const loginForm = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  const signupForm = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    mode: "onChange",
  });

  const watchedPw = signupForm.watch("password") || "";
  const pwStrength = useMemo(() => getPasswordStrength(watchedPw), [watchedPw]);

  const switchMode = (target: "login" | "signup") => {
    setServerErr(null);
    setMode(target);
    setSignupStep(1);
    const suffix = nextUrl && nextUrl !== "/" ? `?next=${encodeURIComponent(nextUrl)}` : "";
    router.replace(target === "login" ? `/login${suffix}` : `/signup${suffix}`);
  };

  const fillDemo = (role: "fan" | "admin") => {
    setServerErr(null);
    if (role === "admin") {
      loginForm.setValue("emailOrUsername", "admin@krikbuzz.live", { shouldValidate: true });
      loginForm.setValue("password", "AdminPassword123!", { shouldValidate: true });
    } else {
      loginForm.setValue("emailOrUsername", "fan@krikbuzz.live", { shouldValidate: true });
      loginForm.setValue("password", "FanPassword123!", { shouldValidate: true });
    }
  };

  const onLoginSubmit = async (values: LoginValues) => {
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
      router.push(nextUrl.startsWith("/") ? nextUrl : "/");
    } catch (err) {
      setServerErr(err instanceof ApiError ? err.message : "Failed to sign in");
    }
  };

  const handleNextSignupStep = async () => {
    setServerErr(null);
    const valid = await signupForm.trigger(["name", "email", "password"]);
    if (valid) {
      setSignupStep(2);
    }
  };

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const completeSignup = async () => {
    setServerErr(null);
    const values = signupForm.getValues();
    setCompletingSignup(true);
    try {
      const res = await apiFetch<{ user: AuthUser; accessToken: string; refreshToken: string }>(
        "/api/auth/signup",
        {
          method: "POST",
          body: JSON.stringify(values),
        }
      );
      setSession(res.user, res.accessToken, res.refreshToken);

      if (selectedFormats.length > 0 || selectedTeams.length > 0) {
        await apiFetch("/api/v1/preferences", {
          method: "PUT",
          token: res.accessToken,
          body: JSON.stringify({
            preferredFormats: selectedFormats,
            favoriteTeams: selectedTeams,
          }),
        }).catch(() => {});
      }

      toast({
        type: "success",
        title: `Welcome to Krikbuzz Live, ${res.user.displayName}!`,
        message: "Your fan profile and live feed are ready.",
      });
      router.push(nextUrl !== "/" && nextUrl.startsWith("/") ? nextUrl : "/matches/demo");
    } catch (err) {
      setServerErr(err instanceof ApiError ? err.message : "Signup failed");
      setSignupStep(1);
    } finally {
      setCompletingSignup(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:py-12 flex items-center">
        <div className="grid w-full gap-8 lg:grid-cols-12 items-stretch">
          {/* Left Showcase Panel */}
          <div className="lg:col-span-6 flex flex-col justify-between rounded-3xl border border-[var(--border)] bg-gradient-to-br from-[var(--surface)] via-[var(--bg-secondary)] to-[var(--bg)] p-6 sm:p-8 space-y-6">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/10 px-3 py-1 text-xs font-semibold text-[var(--accent)]">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Every Ball. Every Fan. Every Moment. Live.
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
                Your Command Center for{" "}
                <span className="text-[var(--accent)]">Live Cricket</span> &amp;{" "}
                <span className="text-[var(--accent-emerald)]">AI Intelligence</span>
              </h1>
              <p className="text-sm text-[var(--text-muted)] leading-relaxed">
                Sign in or create a free fan account to unlock over-by-over predictions, global leaderboards, real-time fan chat, and personalized Gemini 2.5 AI match insights.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: Radio,
                  title: "24/7 Live WebSocket",
                  desc: "Sub-second ball-by-ball replay & live scorecards",
                  color: "text-rose-400",
                },
                {
                  icon: Trophy,
                  title: "Over Predictions",
                  desc: "Score points, build streaks & climb the leaderboard",
                  color: "text-[var(--accent)]",
                },
                {
                  icon: Sparkles,
                  title: "Gemini AI Copilot",
                  desc: "ML win probability, DL projections & NLP telemetry",
                  color: "text-[var(--info)]",
                },
                {
                  icon: ShieldCheck,
                  title: "Zero-Trust Security",
                  desc: "JWT HS256 sessions, bcrypt-12 & WAF protection",
                  color: "text-[var(--accent-emerald)]",
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="group rounded-2xl border border-[var(--border)] bg-[var(--surface)]/70 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)]/50 hover:bg-[var(--surface-elevated)]"
                  >
                    <Icon className={`h-5 w-5 ${item.color} transition-transform duration-200 group-hover:scale-110`} />
                    <h3 className="mt-2.5 text-sm font-bold">{item.title}</h3>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            {user && (
              <div className="rounded-2xl border border-[var(--accent-emerald)]/40 bg-[var(--accent-emerald)]/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <UserCheck className="h-5 w-5 text-[var(--accent-emerald)]" />
                  <div>
                    <p className="text-xs font-bold">Signed in as {user.displayName}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{user.email} • {user.role}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => router.push("/matches/demo")}>
                    Go to Live Match
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => logout()}>
                    Sign out
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Right Auth Card with Tabbed Sign In / Sign Up & 2-Step Paging */}
          <Card glow className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-6">
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 rounded-2xl border border-[var(--border)] bg-[var(--bg)] p-1">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className={`rounded-xl py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer ${
                    mode === "login"
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className={`rounded-xl py-2.5 text-sm font-bold transition-all duration-200 cursor-pointer ${
                    mode === "signup"
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)] shadow-sm"
                      : "text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--surface)]"
                  }`}
                >
                  Sign Up
                </button>
              </div>

              {serverErr && (
                <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
                  {serverErr}
                </div>
              )}

              {mode === "login" ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-2xl font-extrabold tracking-tight">Welcome back</h2>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Sign in with your email or username to continue
                    </p>
                  </div>

                  <form onSubmit={loginForm.handleSubmit(onLoginSubmit)} className="space-y-4">
                    <div>
                      <label
                        htmlFor="login-email"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                      >
                        Email or Username
                      </label>
                      <input
                        id="login-email"
                        type="text"
                        placeholder="fan@krikbuzz.live"
                        {...loginForm.register("emailOrUsername")}
                        className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none transition-all duration-200 hover:border-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                      />
                      {loginForm.formState.errors.emailOrUsername && (
                        <p className="mt-1 text-xs text-rose-400">
                          {loginForm.formState.errors.emailOrUsername.message}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                      >
                        Password
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="login-password"
                          type={showPw ? "text" : "password"}
                          placeholder="••••••••"
                          {...loginForm.register("password")}
                          className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-10 text-sm outline-none transition-all duration-200 hover:border-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          aria-label={showPw ? "Hide password" : "Show password"}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {loginForm.formState.errors.password && (
                        <p className="mt-1 text-xs text-rose-400">
                          {loginForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <Button
                      type="submit"
                      disabled={loginForm.formState.isSubmitting}
                      className="w-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[var(--accent)]/15"
                      size="lg"
                    >
                      <LogIn className="h-4 w-4" />
                      {loginForm.formState.isSubmitting ? "Signing in..." : "Sign In"}
                    </Button>
                  </form>

                  <div className="border-t border-[var(--border)] pt-4 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-center text-[var(--text-muted)]">
                      Instant Demo Credentials
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => fillDemo("fan")}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--accent)] hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <p className="text-xs font-bold">Fan Demo</p>
                        <p className="text-[10px] text-[var(--text-muted)]">fan@krikbuzz.live</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => fillDemo("admin")}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-400/60 hover:bg-[var(--surface-elevated)] cursor-pointer"
                      >
                        <p className="text-xs font-bold text-amber-400">Admin Demo</p>
                        <p className="text-[10px] text-[var(--text-muted)]">admin@krikbuzz.live</p>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-2xl font-extrabold tracking-tight">Create Fan Account</h2>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        Step {signupStep} of 2 • {signupStep === 1 ? "Account Credentials" : "Cricket Preferences"}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`h-2 w-7 rounded-full transition-colors ${
                          signupStep >= 1 ? "bg-[var(--accent)]" : "bg-[var(--border)]"
                        }`}
                      />
                      <span
                        className={`h-2 w-7 rounded-full transition-colors ${
                          signupStep === 2 ? "bg-[var(--accent)]" : "bg-[var(--border)]"
                        }`}
                      />
                    </div>
                  </div>

                  {signupStep === 1 ? (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="signup-name"
                          className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                        >
                          Full Name
                        </label>
                        <input
                          id="signup-name"
                          placeholder="Virat Fan"
                          {...signupForm.register("name")}
                          className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none transition-all duration-200 hover:border-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                        />
                        {signupForm.formState.errors.name && (
                          <p className="mt-1 text-xs text-rose-400">
                            {signupForm.formState.errors.name.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="signup-email"
                          className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                        >
                          Email Address
                        </label>
                        <input
                          id="signup-email"
                          type="email"
                          placeholder="you@example.com"
                          {...signupForm.register("email")}
                          className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 text-sm outline-none transition-all duration-200 hover:border-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                        />
                        {signupForm.formState.errors.email && (
                          <p className="mt-1 text-xs text-rose-400">
                            {signupForm.formState.errors.email.message}
                          </p>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label
                            htmlFor="signup-password"
                            className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
                          >
                            Password
                          </label>
                          {watchedPw && (
                            <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                              Strength: {pwStrength.label}
                            </span>
                          )}
                        </div>
                        <div className="relative mt-1.5">
                          <input
                            id="signup-password"
                            type={showPw ? "text" : "password"}
                            placeholder="At least 8 characters"
                            {...signupForm.register("password")}
                            className="h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] pl-3.5 pr-10 text-sm outline-none transition-all duration-200 hover:border-[var(--text-muted)]/60 focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw((v) => !v)}
                            aria-label={showPw ? "Hide password" : "Show password"}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
                          >
                            {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                        {watchedPw && (
                          <div className="mt-2 grid grid-cols-4 gap-1.5">
                            {[1, 2, 3, 4].map((idx) => (
                              <div
                                key={idx}
                                className={`h-1.5 rounded-full transition-colors ${
                                  pwStrength.score >= idx ? pwStrength.color : "bg-[var(--border)]"
                                }`}
                              />
                            ))}
                          </div>
                        )}
                        {signupForm.formState.errors.password && (
                          <p className="mt-1 text-xs text-rose-400">
                            {signupForm.formState.errors.password.message}
                          </p>
                        )}
                      </div>

                      <Button
                        type="button"
                        onClick={handleNextSignupStep}
                        className="w-full transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[var(--accent)]/15"
                        size="lg"
                      >
                        Continue to Step 2 <ArrowRight className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Preferred Formats
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {FORMAT_OPTIONS.map((fmt) => {
                            const active = selectedFormats.includes(fmt);
                            return (
                              <button
                                key={fmt}
                                type="button"
                                onClick={() => toggleItem(selectedFormats, fmt, setSelectedFormats)}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer hover:-translate-y-0.5 ${
                                  active
                                    ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]"
                                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--text-muted)]/60"
                                }`}
                              >
                                {active && <Check className="h-3.5 w-3.5" />}
                                {fmt}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Follow Favorite Teams (Optional)
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {POPULAR_TEAMS.map((team) => {
                            const active = selectedTeams.includes(team);
                            return (
                              <button
                                key={team}
                                type="button"
                                onClick={() => toggleItem(selectedTeams, team, setSelectedTeams)}
                                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all duration-200 cursor-pointer hover:-translate-y-0.5 ${
                                  active
                                    ? "border-[var(--accent-emerald)] bg-[var(--accent-emerald)]/15 text-[var(--accent-emerald)]"
                                    : "border-[var(--border)] bg-[var(--bg)] text-[var(--text-muted)] hover:border-[var(--text-muted)]/60"
                                }`}
                              >
                                {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                                {team}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex gap-2.5 pt-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setSignupStep(1)}
                          className="transition-all duration-200 hover:-translate-y-0.5"
                          size="lg"
                        >
                          <ArrowLeft className="h-4 w-4" /> Back
                        </Button>
                        <Button
                          type="button"
                          onClick={completeSignup}
                          disabled={completingSignup}
                          className="flex-1 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-[var(--accent)]/15"
                          size="lg"
                        >
                          <UserPlus className="h-4 w-4" />
                          {completingSignup ? "Creating Account..." : "Complete Sign Up"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="border-t border-[var(--border)] pt-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
              <span>Protected by Zero-Trust JWT &amp; bcrypt-12</span>
              <Badge variant="info">
                {mode === "login" ? "Instant Session" : `Page ${signupStep} / 2`}
              </Badge>
            </div>
          </Card>
        </div>
      </main>
      <Footer />
    </div>
  );
}

export function AuthExperience({ initialMode }: { initialMode: "login" | "signup" }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg)]" />}>
      <AuthExperienceInner initialMode={initialMode} />
    </Suspense>
  );
}
