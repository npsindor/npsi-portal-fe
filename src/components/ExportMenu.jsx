import React, { useState } from "react";
import { Download, FileText, FileSpreadsheet, FileType, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { exportToCSV, exportToExcel, exportToPDF } from "@/lib/exportTable";
import { fullExport } from "@/lib/fullExport";
import { useAuth } from "@/lib/AuthContext";
import { isSuperAdmin } from "@/lib/admin-access";
import { useLang } from "@/lib/i18n";

// Drop this next to any admin table's search bar: <ExportMenu filename="families" title="Families" columns={...} rows={...} />
// columns: [{ key, label }] — label is the header text, key reads from each row.
// rows: the records (or loadRows: an async function returning them, for tables loaded page by page).
// The super admin's CSV / Excel carry the full details: these columns first, then every other field of the records
// (nested member lists in numbered columns). PDF keeps only these columns so it stays readable. Everyone else
// exports these columns only.
export default function ExportMenu({ filename, title, columns, rows, loadRows, labels }) {
  const { user } = useAuth();
  const { lang } = useLang();
  const full = isSuperAdmin(user);
  const [busy, setBusy] = useState(false);
  const hi = lang === "hi";
  const t = {
    export: labels?.export || (hi ? "एक्सपोर्ट" : "Export"),
    csv: labels?.csv || "CSV",
    excel: labels?.excel || "Excel (.xlsx)",
    pdf: labels?.pdf || "PDF",
    fullNote: hi ? "पूरी जानकारी (सभी फ़ील्ड) · केवल सुपर एडमिन" : "Full details (all fields) · super admin",
    pdfNote: hi ? "PDF: तालिका के कॉलम" : "PDF: table columns",
  };
  const disabled = busy || (!loadRows && (!rows || rows.length === 0));

  const run = async (kind) => {
    setBusy(true);
    try {
      const records = loadRows ? await loadRows() : rows;
      if (!records?.length) return;
      if (kind === "pdf") return await exportToPDF(filename, title || filename, columns, records);
      const data = full ? fullExport(columns, records, lang) : { columns, rows: records };
      const name = full ? `${filename}-full` : filename;
      if (kind === "csv") exportToCSV(name, data.columns, data.rows);
      else await exportToExcel(name, data.columns, data.rows);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={disabled} className="gap-1.5">
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
          {t.export}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {full && (
          <>
            <DropdownMenuLabel className="max-w-[16rem] text-xs font-normal text-muted-foreground">{t.fullNote}</DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onClick={() => run("csv")}>
          <FileText className="mr-2 h-4 w-4" /> {t.csv}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => run("excel")}>
          <FileSpreadsheet className="mr-2 h-4 w-4" /> {t.excel}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => run("pdf")}>
          <FileType className="mr-2 h-4 w-4" /> {t.pdf}
          {full && <span className="ml-2 text-[10px] text-muted-foreground">({t.pdfNote})</span>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
