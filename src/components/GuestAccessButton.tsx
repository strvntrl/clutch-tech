"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function GuestAccessButton({ nextPath = "/pmc", className }: { nextPath?: string; className?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleGuest() {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/guest", { method: "POST" });
      if (!res.ok) {
        setLoading(false);
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setLoading(false);
    }
  }

  return (
    <button type="button" onClick={handleGuest} disabled={loading} className={className} style={className ? undefined : {
      padding: "10px 18px",
      borderRadius: 10,
      border: "1px solid #93a7c8",
      background: "#fff",
      color: "#1f4f91",
      fontWeight: 700,
      cursor: loading ? "not-allowed" : "pointer",
      fontSize: 14,
    }}>
      {loading ? "Memuat..." : "Masuk sebagai Tamu (Lihat Saja)"}
    </button>
  );
}
