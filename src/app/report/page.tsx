import ReportView from "./ReportView";
import NavBar from "@/components/NavBar";
import GuestAccessButton from "@/components/GuestAccessButton";
import { getCurrentUser } from "@/lib/get-current-user";
import Link from "next/link";

export const metadata = {
  title: "Laporan Produksi | Clutch Tech",
};

export default async function ReportPage() {
  const user = await getCurrentUser();

  return (
    <>
      {user && <NavBar fullName={user.fullName} role={user.role} />}
      {!user && (
        <div style={{ margin: "16px 20px 0", display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", background: "#f8fafc", border: "1px solid #d7e3f3", borderRadius: 10, padding: "10px 14px" }}>
          <div>
            <div style={{ fontWeight: 800, color: "#0f2a5f", fontSize: 16 }}>Laporan Produksi</div>
            <div style={{ fontSize: 12, color: "#64748b" }}>Login atau masuk sebagai tamu untuk melihat data laporan.</div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <Link href="/login?redirect=%2Freport" style={{ fontSize: 13, color: "#1f4f91", fontWeight: 700 }}>Login</Link>
            <GuestAccessButton nextPath="/report" />
          </div>
        </div>
      )}
      {user?.role === "guest" && (
        <div style={{ margin: "16px 20px 0", background: "#fff8e1", border: "1px solid #f2d98a", color: "#6b4f00", padding: "8px 12px", borderRadius: 8, fontSize: 12, fontWeight: 600 }}>
          Mode tamu: Anda hanya dapat melihat laporan (read-only).
        </div>
      )}
      <ReportView initialAuthed={!!user} />
    </>
  );
}