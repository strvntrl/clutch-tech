import type { ReportResponse, ReportSection } from "@/types/report";
import { buildAnalysis, buildChart, buildKpi, segmentsToText } from "@/lib/report/analysis";
import { statusOf } from "@/app/report/components/DetailTable";

const STAGE_LABEL: Record<string, string> = { DRILLING: "Drilling", HOTPRESS: "Hot Press" };
const GRANULARITY_LABEL: Record<string, string> = { harian: "Harian", mingguan: "Mingguan", bulanan: "Bulanan" };

function fileStamp() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

function achOfRow(target: number, actual: number) {
  return target > 0 ? Math.round((actual / target) * 1000) / 10 : 0;
}

function buildNarrative(section: ReportSection) {
  if (section.rows.length === 0) {
    return `Belum ada data PMC pada periode ini untuk seksi ${section.stage_name}.`;
  }
  const chart = buildChart(section.rows);
  const kpi = buildKpi(section.rows);
  const a = buildAnalysis(chart, kpi);
  const head = a.hasAch
    ? `Rata-rata pencapaian produksi (Actual ÷ Target) pada periode ini sebesar ${a.avgAch}% (${a.achStatus}), `
    : "Pencapaian produksi (Actual ÷ Target) ";
  return `${head}${segmentsToText(a.trendSentence)} ${segmentsToText(a.ngSentence)}`;
}

function buildRecommendation(section: ReportSection) {
  if (section.rows.length === 0) return "-";
  const chart = buildChart(section.rows);
  const kpi = buildKpi(section.rows);
  const a = buildAnalysis(chart, kpi);
  return a.recommendation;
}

function sectionDetailRows(section: ReportSection) {
  return section.rows.map((r) => {
    const ach = achOfRow(r.target, r.actual);
    const st = statusOf(ach);
    return [
      r.periode,
      r.mesin,
      `Shift ${r.shift}`,
      r.target,
      r.iot,
      r.actual,
      r.ng,
      ach,
      st.text,
    ];
  });
}

function buildSectionSheet(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  XLSX: any,
  report: ReportResponse,
  section: ReportSection,
) {
  const chart = buildChart(section.rows);
  const kpi = buildKpi(section.rows);
  const a = buildAnalysis(chart, kpi);

  const aoa: (string | number)[][] = [
    [`LAPORAN PRODUKSI - ${section.stage_name.toUpperCase()}`],
    ["Periode", `${report.date_from} s/d ${report.date_to}`],
    ["Granularitas", GRANULARITY_LABEL[report.granularity] ?? report.granularity],
    ["Seksi", section.stage_name],
    ["Jumlah Baris", section.rows.length],
    [],
    ["RINGKASAN KPI"],
    ["Total IOT (pcs)", kpi.total_iot],
    ["Total Actual (pcs)", kpi.total_actual],
    ["Total NG (pcs)", kpi.total_ng],
    ["Total Target (pcs)", kpi.total_target],
    ["Achievement / Actual ÷ Target (%)", kpi.achievement],
    ["Rata-rata Actual per Periode", a.avgActual],
    ["Rata-rata Target per Periode", a.avgTarget],
    ["NG Rate (%)", a.ngRate],
    [],
    ["RINGKASAN EKSEKUTIF"],
    [buildNarrative(section)],
    ["Rekomendasi", buildRecommendation(section)],
    [],
    ["AKAR MASALAH"],
    ["Keterangan", "Jumlah"],
  ];

  if (section.akar.length === 0) {
    aoa.push(["(Tidak ada data)", 0]);
  } else {
    for (const it of section.akar) aoa.push([it.label, it.count]);
  }

  aoa.push([]);
  aoa.push(["MESIN BERMASALAH"]);
  aoa.push(["Mesin", "Jumlah"]);
  if (section.mesin.length === 0) {
    aoa.push(["(Tidak ada data)", 0]);
  } else {
    for (const it of section.mesin) aoa.push([it.label, it.count]);
  }

  aoa.push([]);
  aoa.push(["DETAIL LAPORAN PRODUKSI"]);
  aoa.push(["Periode", "Mesin", "Shift", "Target", "IOT", "Actual", "NG", "Ach (%)", "Status"]);

  const detail = sectionDetailRows(section);
  if (detail.length === 0) {
    aoa.push(["Tidak ada data pada periode ini.", "", "", "", "", "", "", "", ""]);
  } else {
    for (const row of detail) aoa.push(row);
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [
    { wch: 26 },
    { wch: 14 },
    { wch: 12 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 10 },
    { wch: 18 },
  ];
  // Merge title and executive summary rows for readability
  ws["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }, // title
    { s: { r: 16, c: 0 }, e: { r: 16, c: 8 } }, // "RINGKASAN EKSEKUTIF"
    { s: { r: 17, c: 0 }, e: { r: 17, c: 8 } }, // narrative
    { s: { r: 18, c: 1 }, e: { r: 18, c: 8 } }, // recommendation value
  ];
  return ws;
}

export async function exportReportExcel(report: ReportResponse) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();

  // ===== Ringkasan sheet (sesuai info utama sistem) =====
  const summaryAoa: (string | number)[][] = [
    ["LAPORAN PRODUKSI"],
    ["Periode", `${report.date_from} s/d ${report.date_to}`],
    ["Granularitas", GRANULARITY_LABEL[report.granularity] ?? report.granularity],
    ["Seksi", report.sections.map((s) => STAGE_LABEL[s.stage_code] ?? s.stage_name).join(", ")],
    ["Total Baris", report.sections.reduce((n, s) => n + s.rows.length, 0)],
    [],
    ["RINGKASAN PER SEKSI"],
    ["Seksi", "Total IOT (pcs)", "Total Actual (pcs)", "Total NG (pcs)", "Total Target (pcs)", "Achievement (%)", "Rata-rata Actual", "Rata-rata Target", "NG Rate (%)", "Jumlah Baris"],
  ];

  for (const s of report.sections) {
    const chart = buildChart(s.rows);
    const kpi = buildKpi(s.rows);
    const a = buildAnalysis(chart, kpi);
    summaryAoa.push([
      STAGE_LABEL[s.stage_code] ?? s.stage_name,
      kpi.total_iot,
      kpi.total_actual,
      kpi.total_ng,
      kpi.total_target,
      kpi.achievement,
      a.avgActual,
      a.avgTarget,
      a.ngRate,
      s.rows.length,
    ]);
  }

  if (report.sections.length === 0) {
    summaryAoa.push(["(Tidak ada seksi dipilih)", "", "", "", "", "", "", "", "", ""]);
  }

  // Add executive summaries per section (same content as system)
  for (const s of report.sections) {
    const chart = buildChart(s.rows);
    const kpi = buildKpi(s.rows);
    const a = buildAnalysis(chart, kpi);
    summaryAoa.push([]);
    summaryAoa.push([`RINGKASAN EKSEKUTIF - ${(STAGE_LABEL[s.stage_code] ?? s.stage_name).toUpperCase()}`]);
    summaryAoa.push([buildNarrative(s)]);
    summaryAoa.push(["Rekomendasi", a.recommendation]);
  }

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryAoa);
  wsSummary["!cols"] = [
    { wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 12 }, { wch: 12 },
  ];
  // Merge title + executive summary rows
  const merges: { s: { r: number; c: number }; e: { r: number; c: number } }[] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 9 } },
  ];
  summaryAoa.forEach((row, idx) => {
    const v = row[0];
    if (typeof v === "string" && v.startsWith("RINGKASAN EKSEKUTIF - ")) {
      merges.push({ s: { r: idx, c: 0 }, e: { r: idx, c: 9 } }); // heading
      merges.push({ s: { r: idx + 1, c: 0 }, e: { r: idx + 1, c: 9 } }); // narrative
      merges.push({ s: { r: idx + 2, c: 1 }, e: { r: idx + 2, c: 9 } }); // recommendation value
    }
  });
  wsSummary["!merges"] = merges;
  XLSX.utils.book_append_sheet(wb, wsSummary, "Ringkasan");

  // ===== Per-section sheets (detail sesuai tampilan sistem) =====
  for (const section of report.sections) {
    const ws = buildSectionSheet(XLSX, report, section);
    const name = (STAGE_LABEL[section.stage_code] ?? section.stage_name).slice(0, 31) || "Seksi";
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  const from = report.date_from;
  const to = report.date_to;
  XLSX.writeFile(wb, `Laporan-Produksi_${from}_sd_${to}_${fileStamp()}.xlsx`);
}
