import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import type { Creneau } from "@/lib/planning-api";

export type Demande = {
  seanceId: string; classeId: number; classe: string; matiere: string;
  id: number; type: string; statut: string; date: string; dateOrigine: string | null;
  debut: string; fin: string; salle: string | null; motif: string; cours: string; enseignant: string;
};
const URL = "/api/demandes-planning";
const empty = { seanceId: "", type: "RATTRAPAGE", date: "", dateOrigine: "", debut: "", fin: "", salle: "", motif: "" };
const field = "h-10 rounded-md border bg-card px-3 text-sm";
const fr = (d: string) => d.split("-").reverse().join("/");

export function Demandes({ role, seances, onChange, onList }: {
  role?: string | undefined; seances: Creneau[]; onChange: () => unknown; onList: (list: Demande[]) => void;
}) {
  const [list, setList] = useState<Demande[]>([]);
  const [form, setForm] = useState(empty);
  const [message, setMessage] = useState("");
  const today = new Date().toLocaleDateString("en-CA");
  const load = useCallback(
    () => api<{ demandes: Demande[] }>(URL).then((r) => { setList(r.demandes); onList(r.demandes); }).catch((e) => setMessage(e.message)),
    [onList],
  );
  useEffect(() => {
    void load();
    const timer = setInterval(() => { void load(); void onChange(); }, 5000);
    return () => clearInterval(timer);
  }, [load, onChange]);

  async function send(path: string, method: string, body: unknown, done: string) {
    try {
      await api(path, { method, body: JSON.stringify(body) });
      await load();
      await onChange();
      setMessage(done);
      return true;
    } catch (e) {
      setMessage((e as Error).message);
      return false;
    }
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await send(URL, "POST", form, "Demande envoyée à l’administration.")) setForm(empty);
  }
  const input = (key: keyof typeof empty, type: string, label: string, required = true) => (
    <label className="grid gap-1 text-xs">
      {label}
      <Input type={type} required={required} min={type === "date" ? today : undefined} value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
    </label>
  );

  const pending = list.filter((d) => d.statut === "EN_ATTENTE").sort((a, b) => b.id - a.id);
  if (role === "etudiant") return null;

  return (
    <section className="mb-6 space-y-3">
      <h2 className="text-lg font-semibold">Changements et rattrapages</h2>
      {role === "enseignant" && (
        <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
          <select required aria-label="Séance" className={field} value={form.seanceId}
            onChange={(e) => setForm({ ...form, seanceId: e.target.value })}>
            <option value="">Séance concernée</option>
            {seances.map((s) => (
              <option key={s.id} value={s.id}>{s.matiere} · {s.classe} · {s.debut}</option>
            ))}
          </select>
          <select aria-label="Type" className={field} value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="RATTRAPAGE">Rattrapage</option>
            <option value="TEMPORAIRE">Changement temporaire</option>
            <option value="PERMANENT">Changement permanent</option>
          </select>
          {form.type === "TEMPORAIRE" && input("dateOrigine", "date", "Séance remplacée le")}
          {input("date", "date", "Nouvelle date")}
          {input("debut", "time", "Début")}
          {input("fin", "time", "Fin")}
          {input("salle", "text", "Salle", false)}
          {input("motif", "text", "Motif")}
          <Button type="submit">Envoyer</Button>
        </form>
      )}
      <p role="status" className="text-sm text-muted-foreground">{message}</p>
      {pending.slice(0, 1).map((d) => (
        <div key={d.id} className="flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
          <p className="me-auto">
            <strong>{d.type.toLowerCase()}</strong> : {d.cours}, {d.enseignant}.{" "}
            {d.dateOrigine && `Séance du ${fr(d.dateOrigine)} déplacée au `}
            {fr(d.date)}, {d.debut}–{d.fin} {d.salle && `(salle ${d.salle})`}. {d.motif}
          </p>
          <span>{d.statut === "VALIDEE" ? "Publiée" : d.statut === "REFUSEE" ? "Refusée" : "En attente"}</span>
          {role === "admin" && d.statut === "EN_ATTENTE" && (
            <>
              <Button size="sm" onClick={() => send(`${URL}/${d.id}`, "PATCH", { statut: "VALIDEE" }, "Demande acceptée et publiée.")}>Accepter</Button>
              <Button size="sm" variant="outline" onClick={() => send(`${URL}/${d.id}`, "PATCH", { statut: "REFUSEE" }, "Demande refusée.")}>Refuser</Button>
            </>
          )}
        </div>
      ))}
      {pending.length > 1 && (
        <p className="text-xs text-muted-foreground">{pending.length - 1} autre(s) demande(s) en attente après celle-ci.</p>
      )}
    </section>
  );
}
