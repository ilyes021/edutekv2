import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { api } from "@/lib/api";
import { fetchPlanning, type Creneau } from "@/lib/planning-api";
import type { Demande } from "./demandes";
import type { Role } from "./domain";

export type Slot = { key: string; iso: string; debut: string; fin: string; matiere: string; classe: string; salle: string | null };

/** Séances publiées des 4 prochaines semaines, changements acceptés compris. */
export function useAgenda() {
  const [data, setData] = useState<{ weekly: Creneau[]; changes: Demande[] }>({ weekly: [], changes: [] });
  useEffect(() => {
    let active = true;
    const load = () =>
      Promise.all([fetchPlanning(), api<{ demandes: Demande[] }>("/api/demandes-planning")])
        .then(([weekly, r]) => { if (active) setData({ weekly, changes: r.demandes }); })
        .catch(() => {});
    void load();
    const timer = setInterval(load, 5000);
    return () => { active = false; clearInterval(timer); };
  }, []);

  const now = new Date();
  const accepted = data.changes.filter((d) => d.statut === "VALIDEE" && d.type !== "PERMANENT");
  const slots: Slot[] = [];
  for (let i = 0; i < 28; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const iso = day.toLocaleDateString("en-CA");
    const weekly = data.weekly.filter((c) => c.publie && c.dayIndex === (day.getDay() + 6) % 7
      && !accepted.some((d) => d.seanceId === c.id && d.dateOrigine === iso));
    slots.push(
      ...[
        ...weekly.map((c) => ({ key: `${c.id}-${iso}`, iso, debut: c.debut, fin: c.fin, matiere: c.matiere, classe: c.classe, salle: c.salle })),
        ...accepted.filter((d) => d.date === iso).map((d) => ({ key: `d${d.id}`, iso, debut: d.debut, fin: d.fin, matiere: d.matiere, classe: d.classe, salle: d.salle })),
      ].sort((a, b) => a.debut.localeCompare(b.debut)),
    );
  }
  const todayIso = now.toLocaleDateString("en-CA");
  const time = now.toTimeString().slice(0, 5);
  return {
    today: slots.filter((s) => s.iso === todayIso),
    next: slots.find((s) => s.iso > todayIso || s.fin > time),
  };
}

export function TodaySessions({ slots, role, title }: { slots: Slot[]; role: Role; title: string }) {
  return (
    <section className="mt-8">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-semibold">{title}</h2>
        <span className="rounded bg-secondary px-2 py-1 text-[10px] font-bold text-primary">{slots.length} AUJOURD’HUI</span>
      </div>
      {!slots.length && <p className="text-sm text-muted-foreground">Aucune séance publiée aujourd’hui.</p>}
      <div className="flex gap-4 overflow-x-auto">
        {slots.map((v) => (
          <Link key={v.key} to={role === "admin" ? "/$role/organisation" : "/$role/planning"} params={{ role }} className="min-w-[200px] flex-1 rounded-2xl border bg-card p-5">
            <p className="mb-4 text-[10px] font-bold text-primary">{v.debut} — {v.fin}</p>
            <h3 className="text-lg font-semibold">{v.matiere}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{v.classe} {v.salle && `· ${v.salle}`}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
