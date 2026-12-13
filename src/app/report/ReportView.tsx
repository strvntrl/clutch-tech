"use client";

import { useCallback, useEffect, useState } from "react";
import { GRANULARITIES, REPORT_STAGE_CODES, isReportError, type Granularity, type ReportResponse, type ReportStageCode } from "@/types/report";
import StageSection from "./components/StageSection";
import PmcTitle from "@/components/PmcTitle";
import pmcLogo from "@/assets/logo-pmc.webp";
import { exportReportExcel } from "@/lib/report/export";

const STAGE_LABEL: Record<ReportStageCode, string> = { DRILLING: "Drilling", HOTPRESS: "Hot Press" };

/** Tanggal kalender Jakarta, terlepas dari timezone browser. */
function jakartaToday(): string {
  return new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

const field: React.CSSProperties = { padding: "9px 10px", borderRadius: 8, border: "1px solid #cbd5e1", fontSize: 14, background: "#fff" };
const label: React.CSSProperties = { display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 700, color: "#475569" };

const btnBase: React.CSSProperties = {
  padding: "10px 16px",
  borderRadius: 8,
  border: "1px solid #cbd5e1",
  background: "#fff",
  color: "#1e3a5f",
  fontWeight: 700,
  fontSize: 13,
  cursor: "pointer",
  whiteSpace: "nowrap",
};

export default function ReportView({ initialAuthed = true }: { initialAuthed?: boolean }) {
  const today = jakartaToday();
  // Default sampai 15 Des 2026 agar data Desember bisa ditinjau penuh (termasuk tanggal 15).
  const defaultTo = today <= "2026-12-15" ? "2026-12-15" : today;
  const defaultFrom = `${defaultTo.slice(0, 8)}01`;
  const [granularity, setGranularity] = useState<Granularity>("harian");
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [stages, setStages] = useState<ReportStageCode[]>([...REPORT_STAGE_CODES]);

  const [data, setData] = useState<ReportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"excel" | "pdf" | null>(null);

  const load = useCallback(async (g: Granularity, f: string, t: string, s: ReportStageCode[]) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ granularity: g, from: f, to: t, stages: s.join(",") });
      const res = await fetch(`/api/report?${qs.toString()}`);
      if (res.status === 401) {
        setError("Sesi belum login / sudah berakhir. Silakan login atau masuk sebagai tamu untuk melihat laporan.");
        setData(null);
        return;
      }
      const json = await res.json();
      if (isReportError(json)) {
        setError(json.error);
        return;
      }
      setData(json as ReportResponse);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  }, []);

  // Muat laporan bawaan (bulan berjalan, semua seksi) saat halaman dibuka
  useEffect(() => {
    if (!initialAuthed) {
      // Banner di halaman sudah menampilkan CTA login/tamu.
      return;
    }
    load("harian", defaultFrom, defaultTo, [...REPORT_STAGE_CODES]);
  }, [load, defaultFrom, defaultTo, initialAuthed]);

  function toggleStage(code: ReportStageCode) {
    setStages((cur) => (cur.includes(code) ? cur.filter((c) => c !== code) : [...cur, code]));
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!from || !to) return setError("Tanggal awal dan akhir wajib diisi.");
    if (from > to) return setError("Tanggal awal tidak boleh setelah tanggal akhir.");
    if (stages.length === 0) return setError("Pilih minimal satu seksi.");
    load(granularity, from, to, stages);
  }

  async function handleExportExcel() {
    if (!data) return;
    setExporting("excel");
    try {
      await exportReportExcel(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal export Excel");
    } finally {
      setExporting(null);
    }
  }

  function handlePrint() {
    const prev = document.title;
    document.title = `Laporan Produksi ${from} sd ${to}`;
    window.print();
    setTimeout(() => { document.title = prev; }, 600);
  }

  const totalRows = data?.sections.reduce((n, s) => n + s.rows.length, 0) ?? 0;

  return (
    <div className="report-page" style={{ padding: "20px 20px 40px", maxWidth: 1480, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18, fontFamily: "'Segoe UI', Tahoma, Geneva, Verdana, sans-serif" }}>
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 8mm; }
          body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .no-print { display: none !important; }
          .report-page { padding: 0 !important; max-width: none !important; gap: 6px !important; }
          .report-page > header { gap: 6px !important; margin: 0 !important; padding: 0 !important; }
          .report-card { box-shadow: none !important; border: 1px solid #d7dde5 !important; break-inside: avoid; padding: 8px 10px !important; }
          .report-section { break-inside: avoid-page; page-break-inside: avoid; gap: 8px !important; }
          .report-chart-grid { break-inside: avoid; gap: 8px !important; }
          .report-page h2 { margin: 0 !important; }
          .report-page .recharts-responsive-container { height: 160px !important; max-height: 160px !important; }
          .report-page .recharts-wrapper { font-size: 10px !important; }
          .report-kpi-value { font-size: 18px !important; }
          .report-page table th, .report-page table td { padding: 4px 6px !important; font-size: 10px !important; }
          .report-page p { margin: 2px 0 !important; }
        }
        @media (max-width: 900px) {
          .report-filter-grid { flex-direction: column; align-items: stretch !important; }
          .report-actions { width: 100%; justify-content: stretch !important; }
          .report-actions button { flex: 1; }
        }
      `}</style>

      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div>
          <PmcTitle title="Laporan Produksi" crumb="Laporan" logo={pmcLogo} />
          <p style={{ margin: "6px 0 0", color: "#64748b", fontSize: 13 }}>
            Ringkasan output, achievement, NG, dan akar masalah per seksi.
          </p>
        </div>
        <div className="no-print report-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!data || loading || exporting !== null}
            style={{ ...btnBase, background: !data || loading ? "#f1f5f9" : "#ecfdf5", borderColor: "#86efac", color: "#166534", opacity: !data || loading ? 0.7 : 1 }}
            title="Download laporan sebagai file Excel (.xlsx)"
          >
            {exporting === "excel" ? "Menyiapkan Excel..." : "Download Excel"}
          </button>
          <button
            type="button"
            onClick={handlePrint}
            disabled={!data || loading}
            style={{ ...btnBase, background: !data || loading ? "#f1f5f9" : "#eff6ff", borderColor: "#93c5fd", color: "#1d4ed8", opacity: !data || loading ? 0.7 : 1 }}
            title="Buka dialog cetak / simpan sebagai PDF"
          >
            Download PDF
          </button>
        </div>
      </header>

      <form
        onSubmit={onSubmit}
        className="no-print report-card"
        style={{ background: "#fff", borderRadius: 12, padding: 16, boxShadow: "0 2px 8px rgba(15,23,42,0.06)", border: "1px solid #e5eaf1" }}
      >
        <div className="report-filter-grid" style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={label}>
            Granularitas
            <select aria-label="Granularitas" value={granularity} onChange={(e) => setGranularity(e.target.value as Granularity)} style={field}>
              {GRANULARITIES.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </label>

          <label style={label}>
            Dari tanggal
            <input type="date" aria-label="Dari tanggal" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} style={field} />
          </label>
          <label style={label}>
            Sampai tanggal
            <input type="date" aria-label="Sampai tanggal" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} style={field} />
          </label>

          <fieldset style={{ border: "none", padding: 0, margin: 0, minWidth: 180, ...label }}>
            <legend style={{ padding: 0, marginBottom: 4 }}>Seksi</legend>
            <div style={{ display: "flex", gap: 14, padding: "8px 0", flexWrap: "wrap" }}>
              {REPORT_STAGE_CODES.map((code) => (
                <label key={code} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 14, fontWeight: 600, color: "#1e293b", cursor: "pointer" }}>
                  <input type="checkbox" checked={stages.includes(code)} onChange={() => toggleStage(code)} />
                  {STAGE_LABEL[code]}
                </label>
              ))}
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={loading}
            style={{ padding: "10px 26px", borderRadius: 8, border: "none", background: loading ? "#94a3b8" : "#1e3a8a", color: "#fff", fontWeight: 800, cursor: loading ? "wait" : "pointer", minHeight: 42 }}
          >
            {loading ? "MEMUAT..." : "TAMPILKAN"}
          </button>
        </div>
      </form>

      {data && !error && (
        <div className="report-card" style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "10px 14px", fontSize: 13, color: "#475569", display: "flex", gap: 10, flexWrap: "wrap" }}>
          <span><strong>Periode:</strong> {data.date_from} s/d {data.date_to}</span>
          <span>•</span>
          <span><strong>Granularitas:</strong> {GRANULARITIES.find((g) => g.value === data.granularity)?.label ?? data.granularity}</span>
          <span>•</span>
          <span><strong>Total baris:</strong> {totalRows}</span>
        </div>
      )}

      {error && (
        <div role="alert" style={{ background: "#fee2e2", color: "#b91c1c", padding: "10px 14px", borderRadius: 8, fontSize: 14, border: "1px solid #fecaca" }}>
          {error}
        </div>
      )}

      <div style={{ opacity: loading ? 0.5 : 1, transition: "opacity .2s", display: "flex", flexDirection: "column", gap: 24 }}>
        {data?.sections.map((s) => (
          <div key={s.stage_code} className="report-section">
            <StageSection section={s} from={data.date_from} to={data.date_to} />
          </div>
        ))}
        {!data && !error && loading && <p style={{ color: "#64748b" }}>Memuat laporan...</p>}
      </div>
    </div>
  );
}
