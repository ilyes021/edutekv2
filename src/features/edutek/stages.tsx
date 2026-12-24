import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { useTr } from "./prefs";
import { useEduTek } from "./store";

type Person = { id: number; nom: string; prenom: string; role?: string };
type Stage = {
  id: number; entreprise: string; sujet: string; dateDebut: string; dateFin: string;
  etudiant: Person; enseignantEncadrant: Person | null;
  rapport: { fichier: string; statut: string; feedback: string } | null;
  soutenance: { date: string; salle: string; jury: string | null; noteSur20: number | null } | null;
};
const box = "rounded-md bg-muted p-3 text-sm space-y-2";
const full = (p: Person | null) => (p ? `${p.prenom} ${p.nom}` : "");

export function Stages() {
  const tr = useTr();
  const role = useEduTek().user?.role;
  const [list, setList] = useState<Stage[]>([]);
  const [teachers, setTeachers] = useState<Person[]>([]);
  const [message, setMessage] = useState("");

  const load = useCallback(
    () => api<{ stages: Stage[] }>("/api/stages").then((r) => setList(r.stages)).catch((e) => setMessage(e.message)),
    [],
  );
  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 4000);
    return () => window.clearInterval(timer);
  }, [load]);
  useEffect(() => {
    if (role !== "etudiant") return;
    api<{ contacts: Person[] }>("/api/messages/contacts")
      .then((r) => setTeachers(r.contacts.filter((c) => c.role === "ROLE_ENSEIGNANT")))
      .catch((e) => setMessage(e.message));
  }, [role]);

  async function send(path: string, method: string, body: unknown) {
    try {
      await api(`/api/stages${path}`, { method, body: JSON.stringify(body) });
      await load();
      setMessage(tr("Enregistré.", "Saved."));
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    }
  }
  const values = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
  };

  return (
    <>
      <h1 className="mb-4 text-2xl font-semibold">{tr("Stages et soutenances", "Internships and defenses")}</h1>
      <p role="status" className="mb-3 text-sm">{message}</p>
      {role === "etudiant" && (
        <form className="mb-6 flex flex-wrap gap-2" onSubmit={async (e) => {
          const form = e.currentTarget;
          if (await send("", "POST", values(e))) form.reset();
        }}>
          <Input name="entreprise" required maxLength={150} className="w-48" placeholder={tr("Entreprise", "Company")} />
          <Input name="sujet" required maxLength={255} className="w-64" placeholder={tr("Sujet", "Subject")} />
          <select name="enseignantEncadrantId" required className="rounded-md border bg-card px-3 text-sm">
            <option value="">{tr("Encadrant", "Supervisor")}</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{full(t)}</option>)}
          </select>
          <Input name="dateDebut" type="date" required className="w-40" aria-label={tr("Début", "Start")} />
          <Input name="dateFin" type="date" required className="w-40" aria-label={tr("Fin", "End")} />
          <Button type="submit">{tr("Déclarer le stage", "Declare internship")}</Button>
        </form>
      )}
      {!list.length && <p className="text-sm text-muted-foreground">{tr("Aucun stage.", "No internship.")}</p>}
      <div className="grid gap-4">
        {list.map((s) => (
          <article key={s.id} className="rounded-lg border bg-card p-4">
            <h2 className="font-semibold">{s.entreprise} : {s.sujet}</h2>
            <p className="mb-3 text-xs text-muted-foreground">
              {full(s.etudiant)}, {tr("encadrant", "supervisor")} {full(s.enseignantEncadrant)}, {s.dateDebut} → {s.dateFin}
            </p>
            <div className="grid gap-3 md:grid-cols-2">
              <div className={box}>
                <b>{tr("Rapport", "Report")}</b>
                <p>{s.rapport ? `${s.rapport.fichier} (${s.rapport.statut})` : tr("Non déposé", "Not submitted")}</p>
                {s.rapport?.feedback && <p>{s.rapport.feedback}</p>}
                {role === "etudiant" && s.rapport?.statut !== "VALIDE" && (
                  <input type="file" accept=".pdf,.doc,.docx" aria-label={tr("Déposer le rapport", "Submit report")}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void send(`/${s.id}/rapport`, "POST", { fichier: f.name });
                    }} />
                )}
                {role === "enseignant" && s.rapport && (
                  <form className="flex flex-wrap gap-2" onSubmit={(e) => {
                    const ok = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "oui";
                    void send(`/${s.id}/rapport`, "PATCH", { valide: ok, ...values(e) });
                  }}>
                    <Input name="feedback" placeholder={tr("Commentaire", "Comment")} />
                    <Button size="sm" type="submit" value="oui">{tr("Valider", "Approve")}</Button>
                    <Button size="sm" type="submit" value="non" variant="outline">{tr("À corriger", "Needs changes")}</Button>
                  </form>
                )}
              </div>
              <div className={box}>
                <b>{tr("Soutenance", "Defense")}</b>
                <p>
                  {s.soutenance
                    ? `${s.soutenance.date}, ${s.soutenance.salle}${s.soutenance.jury ? `, ${s.soutenance.jury}` : ""}`
                    : tr("Non planifiée", "Not scheduled")}
                </p>
                {s.soutenance?.noteSur20 != null && <p>{tr("Note", "Grade")} : {s.soutenance.noteSur20}/20</p>}
                {role === "admin" && (
                  <form key={s.soutenance?.date} className="flex flex-wrap gap-2"
                    onSubmit={(e) => void send(`/${s.id}/soutenance`, "POST", values(e))}>
                    <Input name="date" type="datetime-local" required defaultValue={s.soutenance?.date.replace(" ", "T")} />
                    <Input name="salle" required placeholder={tr("Salle", "Room")} defaultValue={s.soutenance?.salle} />
                    <Input name="jury" placeholder="Jury" defaultValue={s.soutenance?.jury ?? ""} />
                    <Button size="sm" type="submit">{tr("Planifier", "Schedule")}</Button>
                  </form>
                )}
                {role === "enseignant" && s.soutenance && (
                  <form className="flex gap-2" onSubmit={(e) => void send(`/${s.id}/soutenance`, "POST", { ...s.soutenance, ...values(e) })}>
                    <Input name="noteSur20" type="number" min={0} max={20} step={0.25} required
                      defaultValue={s.soutenance.noteSur20 ?? ""} aria-label={tr("Note sur 20", "Grade out of 20")} />
                    <Button size="sm" type="submit">{tr("Noter", "Grade")}</Button>
                  </form>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
