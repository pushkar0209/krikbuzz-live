"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";
import { apiFetch } from "@/lib/api";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";

interface Notif {
  id: string;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export default function NotificationsPage() {
  const { accessToken } = useAuth();
  const query = useQuery({
    queryKey: ["notifications", Boolean(accessToken)],
    enabled: Boolean(accessToken),
    queryFn: () => apiFetch<{ notifications: Notif[] }>("/api/notifications", { token: accessToken }),
  });

  const markRead = async (id: string) => {
    if (!accessToken) return;
    await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH", token: accessToken }).catch(() => {});
    query.refetch();
  };

  const items = query.data?.notifications ?? [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-elevated)] text-[var(--accent)]">
            <Bell className="h-5 w-5" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Notifications</h1>
        </div>

        {!accessToken ? (
          <EmptyState
            title="Sign in to view notifications"
            description="Receive wicket alerts, prediction settlements, and match updates."
            action={
              <Link href="/login">
                <Button size="sm">Log In</Button>
              </Link>
            }
          />
        ) : query.isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20" />)}
          </div>
        ) : items.length === 0 ? (
          <EmptyState title="All caught up" description="No notifications yet." />
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <Card key={n.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-bold text-sm">{n.title}</p>
                    {!n.isRead && <Badge variant="success">New</Badge>}
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1">{n.body}</p>
                </div>
                {!n.isRead && (
                  <Button size="sm" variant="outline" onClick={() => markRead(n.id)}>
                    <Check className="h-3.5 w-3.5" /> Read
                  </Button>
                )}
              </Card>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
