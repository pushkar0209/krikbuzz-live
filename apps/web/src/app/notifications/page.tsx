"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/components/Providers";
import { apiFetch } from "@/lib/api";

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
  const [items, setItems] = useState<Notif[]>([]);

  useEffect(() => {
    if (!accessToken) return;
    apiFetch<{ notifications: Notif[] }>("/api/notifications", { token: accessToken })
      .then((res) => setItems(res.notifications))
      .catch(() => {});
  }, [accessToken]);

  const markRead = async (id: string) => {
    if (!accessToken) return;
    await apiFetch(`/api/notifications/${id}/read`, { method: "PATCH", token: accessToken }).catch(() => {});
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 mx-auto w-full max-w-3xl px-4 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <Bell className="w-6 h-6 text-emerald-400" />
          <h1 className="text-3xl font-bold">Notifications</h1>
        </div>
        {!accessToken ? (
          <p className="text-sm text-slate-400">Log in to view your match, wicket, and prediction notifications.</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-400">You are all caught up! No notifications yet.</p>
        ) : (
          <div className="space-y-3">
            {items.map((n) => (
              <div key={n.id} className="rounded-xl border p-4 flex items-start justify-between gap-4" style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}>
                <div>
                  <p className="font-semibold text-sm">{n.title}</p>
                  <p className="text-xs text-slate-400 mt-1">{n.body}</p>
                </div>
                {!n.isRead && (
                  <button onClick={() => markRead(n.id)} className="text-xs text-emerald-400 underline shrink-0">
                    Mark read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
