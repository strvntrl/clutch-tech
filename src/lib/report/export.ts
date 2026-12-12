import type { ReportResponse, ReportSection } from "@/types/report";
import { buildAnalysis, buildChart, buildKpi } from "@/lib/report/analysis";
import { statusOf } from "@/app/report/components/DetailTable";

function fileStamp() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function sectionToRows(section: ReportSection) {
  return section.rows.map((r) => {
    const ach = r.target > 0 ? Math.round((r.actual / r.target) * 1000) / 10 : 0;
    const st = statusOf(ach);
    return {
      Periode: r.periode,
      Mesin: r.mesin,
      Shift: `Shift ${r.shift}`,
      Target: r.target,
      IOT: r.iot,
      Actual: r.actual,
      NG: r.ng,
      "Ach (%)": ach,
      Status: st.text,
    };
  });
}

export async function exportReportExcel(report: ReportResponse) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // Ringkasan
  const summary = report.sections.map((s) => ({
    Seksi: s.stage_name,
    "Total Target": s.kpi.total_target,
    "Total IOT": s.kpi.total_iot,
    "Total Actual": s.kpi.total_actual,
    "Total NG": s.kpi.total_ng,
    "Achievement (%)": s.kpi.achievement,
    "Jumlah Baris": s.rows.length,
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summary.length ? summary : [{ Info: "Tidak ada data" }]);
  wsSummary["!cols"] = [
    { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan");

  // Detail per seksi
  for (const section of report.sections) {
    const rows = sectionToRows(section);
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ Info: "Tidak ada data pada periode ini" }]);
    ws["!cols"] = [
      { wch: 14 }, { wch: 14 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 16 },
    ];
    // Sheet name max 31 chars
    const name = section.stage_name.slice(0, 31) || "Seksi";
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  // Analisis ringkas
  const analysisRows = report.sections.map((s) => {
    const chart = buildChart(s.rows);
    const a = buildAnalysis(chart, s.kpi);
    return {
      Seksi: s.stage_name,
      "Rata-rata Achievement (%)": a.hasAch ? a.avgAch : "-",
      "Status Pencapaian": a.achStatus,
      Tren: a.trend,
      "NG Rate (%)": a.ngRate,
      "Level NG": a.ngLevel,
      "Rata-rata Actual": a.avgActual,
      "Rata-rata Target": a.avgTarget,
      Rekomendasi: a.recommendation,
    };
  });
  const wsA = XLSX.utils.json_to_sheet(analysisRows.length ? analysisRows : [{ Info: "Tidak ada data" }]);
  wsA["!cols"] = [
    { wch: 14 }, { wch: 20 }, { wch: 16 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 14 }, { wch: 14 }, { wch: 70 },
  ];
  XLSX.utils.book_append_sheet(wb, wsA, "Analisis");

  const from = report.date_from;
  const to = report.date_to;
  XLSX.writeFile(wb, `Laporan-Produksi_${from}_sd_${to}_${fileStamp()}.xlsx`);
}
