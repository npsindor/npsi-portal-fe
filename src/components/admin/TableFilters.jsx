import { useMemo } from "react";
import { MapPin } from "lucide-react";
import { useLang } from "@/lib/i18n";

// Shared admin table filters: Village (the villages present in the table's own rows, spellings that differ only in
// case or spaces grouped together) and a status select. Both are client-side, like the tables' search and dates.

export const villageKey = (value) => String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// Sorted village options from the rows: [{ key, label, count }], the most common spelling as the label.
export const villageOptions = (rows, getVillage) => {
  const groups = new Map();
  for (const row of rows || []) {
    const raw = String(getVillage(row) ?? "").replace(/\s+/g, " ").trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    const group = groups.get(key) || { key, count: 0, spellings: new Map() };
    group.count += 1;
    group.spellings.set(raw, (group.spellings.get(raw) || 0) + 1);
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({ key: group.key, count: group.count, label: [...group.spellings].sort((a, b) => b[1] - a[1])[0][0] }))
    .sort((a, b) => a.label.localeCompare(b.label, "en", { sensitivity: "base" }));
};

// "" = all villages; "-" = rows without a village.
export const matchesVillage = (selected, value) => !selected || (selected === "-" ? !villageKey(value) : villageKey(value) === selected);

const select = "h-10 max-w-[16rem] rounded-xl border border-border bg-card px-3 text-sm outline-none focus:border-maroon";

export function VillageFilter({ rows, getVillage, value, onChange }) {
  const { lang } = useLang();
  const hi = lang === "hi";
  const options = useMemo(() => villageOptions(rows, getVillage), [rows, getVillage]);
  const missing = useMemo(() => (rows || []).some((row) => !villageKey(getVillage(row))), [rows, getVillage]);
  return (
    <label className="relative inline-flex items-center">
      <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground" aria-hidden="true" />
      <select aria-label={hi ? "गाँव" : "Village"} className={`${select} pl-9`} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{hi ? "गाँव: सभी" : "Village: All"}</option>
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.label} ({option.count})
          </option>
        ))}
        {missing && <option value="-">{hi ? "गाँव नहीं दिया" : "No village"}</option>}
      </select>
    </label>
  );
}

// statuses: [value] or [{ value, label }]; label(value) can translate.
export function StatusFilter({ statuses, value, onChange, label }) {
  const { lang } = useLang();
  const hi = lang === "hi";
  return (
    <select aria-label={hi ? "स्थिति" : "Status"} className={select} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{hi ? "स्थिति: सभी" : "Status: All"}</option>
      {statuses.map((status) => {
        const v = typeof status === "string" ? status : status.value;
        return (
          <option key={v} value={v}>
            {label ? label(v) : typeof status === "string" ? status : status.label}
          </option>
        );
      })}
    </select>
  );
}
