import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as P from "@/lib/planning-api";
import { useTr } from "./prefs";
import { useEduTek } from "./store";
import { Demandes, type Demande } from "./demandes";

const empty: P.CreneauInput = {
  dayIndex: 0, classeId: "", matiereId: "", enseignantId: "", salle: "", debut: "09:00", fin: "10:30",
};
const field = "h-10 rounded-md border bg-card px-3 text-sm";

export function Planning() {
  const tr = useTr();
  const role = useEduTek().user?.role;
  const isAdmin = role === "admin";
  const [list, setList] = useState<P.Creneau[]>([]);
  const [opts, setOpts] = useState<P.PlanningOptions>({ classes: [], matieres: [], enseignants: [] });
  const [form, setForm] = useState(empty);
  const [editId, setEditId] = useState<string>();
  const [classe, setClasse] = useState("");
  const [message, setMessage] = useState("");
  const [week, setWeek] = useState(0);
  const [changes, setChanges] = useState<Demande[]>([]);
  const days = tr("Lundi,Mardi,Mercredi,Jeudi,Vendredi,Samedi", "Monday,Tuesday,Wednesday,Thursday,Friday,Saturday").split(",");

  const load = useCallback(() => P.fetchPlanning().then(setList).catch((e) => setMessage(e.message)), []);
  useEffect(() => {
    void load();
    if (!isAdmin) return;
    const loadOptions = () => P.fetchPlanningOptions().then(setOpts).catch((e) => setMessage(e.message));
    void loadOptions();
    const timer = setInterval(loadOptions, 5000);
    return () => clearInterval(timer);
  }, [isAdmin, load]);

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      await load();
      setMessage(done);
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await run(() => P.saveCreneau(form, editId), tr("Enregistré en brouillon.", "Saved as draft."))) {
      setForm(empty);
      setEditId(undefined);
    }
  }

  const filiere = opts.classes.find((c) => String(c.id) === form.classeId)?.filiereId;
  const select = (key: "classeId" | "matiereId" | "enseignantId", label: string, items: P.Option[]) => (
    <select required aria-label={label} className={field} value={form[key]}
      onChange={(e) => setForm({ ...form, [key]: e.target.value })}>
      <option value="">{label}</option>
      {items.map((o) => <option key={o.id} value={o.id}>{o.nom}</option>)}
    </select>
  );
  const classes = [...new Map(list.map((c) => [String(c.classeId), c.classe]))];
  const shown = list.filter((c) => !classe || String(c.classeId) === classe);

  const mondayOf = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7));
  const current = mondayOf(new Date());
  const monday = new Date(current.getFullYear(), current.getMonth(), current.getDate() + week * 7);
  // arrondi : une semaine avec changement d’heure ne fait pas exactement 7 × 24 h
  const goTo = (value: string) => {
    if (value) setWeek(Math.max(0, Math.round((mondayOf(new Date(`${value}T12:00`)).getTime() - current.getTime()) / 604800000)));
  };
  const dayDate = (i: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).toLocaleDateString("fr-FR");

  const accepted = changes.filter((d) => d.statut === "VALIDEE" && d.type !== "PERMANENT");
  const isoDate = (i: number) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i).toLocaleDateString("en-CA");

  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">{tr("Emploi du temps", "Timetable")}</h1>
      {isAdmin && (
        <form onSubmit={submit} className="mb-4 flex flex-wrap gap-2">
          <select aria-label={tr("Jour", "Day")} className={field} value={form.dayIndex}
            onChange={(e) => setForm({ ...form, dayIndex: Number(e.target.value) })}>
            {days.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
          {select("classeId", tr("Classe", "Class"), opts.classes)}
          {select("matiereId", tr("Matière", "Subject"), opts.matieres.filter((m) => !filiere || m.filiereId === filiere))}
          {select("enseignantId", tr("Enseignant", "Teacher"), opts.enseignants)}
          {(["debut", "fin"] as const).map((k) => (
            <Input key={k} type="time" required className="w-32" value={form[k]}
              aria-label={k === "debut" ? tr("Début", "Start") : tr("Fin", "End")}
              onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
          ))}
          <Input className="w-32" maxLength={50} placeholder={tr("Salle", "Room")} value={form.salle}
            onChange={(e) => setForm({ ...form, salle: e.target.value })} />
          <Button type="submit">{editId ? tr("Modifier", "Update") : tr("Ajouter", "Add")}</Button>
        </form>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {role !== "etudiant" && (
          <select aria-label={tr("Filtrer par classe", "Filter by class")} className={field} value={classe}
            onChange={(e) => setClasse(e.target.value)}>
            <option value="">{tr("Toutes les classes", "All classes")}</option>
            {classes.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
        )}
        {isAdmin && (
          <Button onClick={() => void run(() => P.publishPlanning(classe), tr("Emploi du temps publié.", "Timetable published."))}>
            {classe ? tr("Publier cette classe", "Publish this class") : tr("Publier tout", "Publish all")}
          </Button>
        )}
        <p role="status" className="text-sm text-muted-foreground">{message}</p>
      </div>
      <Demandes role={role} seances={list} onChange={load} onList={setChanges} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={week === 0} onClick={() => setWeek(week - 1)}>
          {tr("Semaine précédente", "Previous week")}
        </Button>
        <Button variant="outline" onClick={() => setWeek(week + 1)}>{tr("Semaine suivante", "Next week")}</Button>
        <Input type="date" className="w-44" aria-label={tr("Aller à une date", "Go to date")}
          min={new Date().toLocaleDateString("en-CA")} onChange={(e) => goTo(e.target.value)} />
        {week > 0 && <Button variant="link" onClick={() => setWeek(0)}>{tr("Cette semaine", "This week")}</Button>}
        <span className="text-sm font-semibold">
          {tr("Semaine du", "Week of")} {dayDate(0)} {tr("au", "to")} {dayDate(5)}
        </span>
      </div>
      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        {days.map((day, i) => (
          <section key={day} className="space-y-2">
            <h2 className="border-b pb-2 text-center text-sm font-semibold">{day}<span className="block text-xs font-normal">{dayDate(i)}</span></h2>
            {shown.filter((c) => c.dayIndex === i && !accepted.some((d) => d.seanceId === c.id && d.dateOrigine === isoDate(i))).map((c) => (
              <div key={c.id} className="rounded-lg bg-secondary p-3 text-xs">
                <p className="font-medium">{c.debut}–{c.fin}</p>
                <p className="text-sm font-semibold">{c.matiere}</p>
                <p>{c.classe} {c.salle && `· ${c.salle}`}</p>
                <p className="text-muted-foreground">{c.enseignant}</p>
                {isAdmin && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {!c.publie && <span className="w-full font-semibold">{tr("Brouillon", "Draft")}</span>}
                    <button type="button" className="underline" onClick={() => {
                      setEditId(c.id);
                      setForm({ dayIndex: c.dayIndex, classeId: String(c.classeId), matiereId: String(c.matiereId),
                        enseignantId: String(c.enseignantId), salle: c.salle ?? "", debut: c.debut, fin: c.fin });
                    }}>{tr("Modifier", "Edit")}</button>
                    <button type="button" className="underline" onClick={() => {
                      if (window.confirm(tr("Supprimer ce créneau et ses présences ?", "Delete this slot and its attendance?")))
                        void run(() => P.deleteCreneau(c.id), tr("Supprimé.", "Deleted."));
                    }}>{tr("Supprimer", "Delete")}</button>
                  </div>
                )}
              </div>
            ))}
            {accepted.filter((d) => d.date === isoDate(i) && (!classe || String(d.classeId) === classe)).map((d) => (
              <div key={d.id} className="rounded-lg border-2 border-primary p-3 text-xs">
                <p className="font-semibold text-primary">
                  {d.type === "RATTRAPAGE" ? tr("Rattrapage", "Make-up") : tr("Changement temporaire", "Temporary change")}
                </p>
                <p className="font-medium">{d.debut}–{d.fin}</p>
                <p className="text-sm font-semibold">{d.matiere}</p>
                <p>{d.classe} {d.salle && `· ${d.salle}`}</p>
                <p className="text-muted-foreground">{d.enseignant}</p>
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  );
}
