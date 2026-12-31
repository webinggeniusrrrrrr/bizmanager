"use client";

import { useState } from "react";

type ReportMetric = { label: string; value: string; note: string };
type Props = { businessName: string; period: string; metrics: ReportMetric[]; categories: { category: string; amount: string }[] };

function pdfText(value: string) {
  return value
    .replace(/₦/g, "NGN ")
    .replace(/[–—]/g, "-")
    .replace(/·/g, "-")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function makePdf(lines: string[]) {
  const pages: string[][] = [];
  for (let i = 0; i < lines.length; i += 42) pages.push(lines.slice(i, i + 42));
  if (!pages.length) pages.push(["No report data available."]);

  const objects: string[] = [];
  const pageIds: number[] = [];
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";

  pages.forEach((page, index) => {
    const pageId = 5 + index * 2;
    const contentId = pageId + 1;
    pageIds.push(pageId);
    const commands = page.map((line, lineIndex) => {
      const y = 790 - lineIndex * 17;
      const isHeading = index === 0 && lineIndex === 0;
      return `BT /${isHeading ? "F2" : "F1"} ${isHeading ? 18 : 10} Tf 48 ${y} Td (${pdfText(line)}) Tj ET`;
    }).join("\n");
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${new TextEncoder().encode(commands).length} >>\nstream\n${commands}\nendstream`;
  });

  objects[2] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
  const maxId = objects.length - 1;
  let output = "%PDF-1.4\n";
  const offsets = [0];
  for (let id = 1; id <= maxId; id++) {
    offsets[id] = new TextEncoder().encode(output).length;
    output += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xrefOffset = new TextEncoder().encode(output).length;
  output += `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) output += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  output += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return new Blob([output], { type: "application/pdf" });
}

export default function ReportExport({ businessName, period, metrics, categories }: Props) {
  const [downloading, setDownloading] = useState(false);

  function downloadPdf() {
    setDownloading(true);
    try {
      const lines = [
        "BizManager - Financial Report",
        businessName,
        `Reporting period: ${period}`,
        `Generated: ${new Date().toLocaleString("en-NG", { timeZone: "Africa/Lagos" })}`,
        "",
        "FINANCIAL SUMMARY",
        ...metrics.flatMap(metric => [`${metric.label}: ${metric.value}`, metric.note]),
        "",
        "EXPENSE BREAKDOWN",
        ...(categories.length ? categories.map(item => `${item.category}: ${item.amount}`) : ["No expenses recorded for this month."]),
        "",
        "Note: Operating profit is an estimate based on completed sales and recorded expenses. It excludes taxes, financing costs and unrecorded costs. Receivables are shown separately."
      ];
      const blob = makePdf(lines);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `BizManager-Financial-Report-${period.replace(/[^a-z0-9-]/gi, "-")}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setDownloading(false);
    }
  }

  return <div className="report-export-actions no-print"><button className="primary-button" type="button" onClick={downloadPdf} disabled={downloading}>{downloading ? "Preparing PDF..." : "Download PDF"}</button></div>;
}
