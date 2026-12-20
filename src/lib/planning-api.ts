import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createCreneau,
  deleteCreneau,
  demanderChangement,
  fetchDemandesChangement,
  fetchPlanning,
  fetchPlanningOptions,
  repondreDemande,
  updateCreneau,
  type Creneau,
  type CreneauInput,
  type DemandeChangement,
  type PlanningOptions,
} from "@/lib/planning-api";

import { useEduTek } from "./store";

const DAYS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

const STATUT_LABEL: Record<string, string> = {
  EN_ATTENTE: "En attente",
  ACCEPTEE: "Acceptée",
  REFUSEE: "Refusée",
};

const emptyForm: CreneauInput = {
  dayIndex: 0,
  matiereId: "",
  classeId: "",
  enseignantId: "",
  salle: "",
  debut: "09:00",
  fin: "10:30",
};

export function Planning() {
  const s = useEduTek();
  const role = s.user?.role;
  const isAdmin = role === "admin";
  const isTeacher = role === "enseignant";
  const planning: Creneau[] = s.planning ?? [];

  const [options, setOptions] = useState<PlanningOptions>({
    matieres: [],
    classes: [],
    enseignants: [],
  });
  const [editing, setEditing] = useState<Creneau | null>(null);
  const [form, setForm] = useState<CreneauInput>(emptyForm);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [demandes, setDemandes] = useState<DemandeChangement[]>([]);
  const [requestFor, setRequestFor] = useState<Creneau | null>(null);
  const [motif, setMotif] = useState("");
  const [answering, setAnswering] = useState<DemandeChangement | null>(null);
  const [reponse, setReponse] = useState("");
  const [requestError, setRequestError] = useState("");
  const [requestBusy, setRequestBusy] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    fetchPlanningOptions()
      .then(setOptions)
      .catch((e) => console.error("Options du planning", e));
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin && !isTeacher) return;
    let active = true;

    const load = () =>
      fetchDemandesChangement()
        .then((list) => {
          if (active) setDemandes(list);
        })
        .catch((e) => console.error("Demandes de changement", e));

    void load();
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 10000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [isAdmin, isTeacher]);

  const byDay = useMemo(() => {
    const groups: Creneau[][] = DAYS.map(() => []);
    planning.forEach((c) => {
      if (groups[c.dayIndex]) groups[c.dayIndex].push(c);
    });
    return groups;
  }, [planning]);

  const pendingBySeance = useMemo(() => {
    const ids = new Set<string>();
    demandes.forEach((d) => {
      if (d.statut === "EN_ATTENTE") ids.add(d.seanceId);
    });
    return ids;
  }, [demandes]);

  const pendingCount = demandes.filter((d) => d.statut === "EN_ATTENTE").length;

  async function refresh() {
    s.setPlanning(await fetchPlanning());
  }

  async function refreshDemandes() {
    setDemandes(await fetchDemandesChangement());
  }

  function openNew(dayIndex = 0) {
    setEditing(null);
    setForm({ ...emptyForm, dayIndex });
    setError("");
    setOpen(true);
  }

  function openEdit(c: Creneau) {
    setEditing(c);
    setForm({
      dayIndex: c.dayIndex,
      matiereId: c.matiereId,
      classeId: c.classeId,
      enseignantId: c.enseignantId,
      salle: c.salle ?? "",
      debut: c.debut,
      fin: c.fin,
    });
    setError("");
    setOpen(true);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      if (editing) await updateCreneau(editing.id, form);
      else await createCreneau(form);
      await refresh();
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: Creneau) {
    if (!window.confirm(`Supprimer le cours « ${c.matiere} » ?`)) return;
    try {
      await deleteCreneau(c.id);
      await refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Suppression impossible.");
    }
  }

  function openRequest(c: Creneau) {
    setRequestFor(c);
    setMotif("");
    setRequestError("");
  }

  async function submitRequest(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!requestFor) return;
    setRequestBusy(true);
    setRequestError("");
    try {
      await demanderChangement(requestFor.id, motif.trim());
      await refreshDemandes();
      setRequestFor(null);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : "Envoi impossible.");
    } finally {
      setRequestBusy(false);
    }
  }

  function openAnswer(d: DemandeChangement) {
    setAnswering(d);
    setReponse("");
    setRequestError("");
  }

  async function answer(statut: "ACCEPTEE" | "REFUSEE") {
    if (!answering) return;
    setRequestBusy(true);
    setRequestError("");
    try {
      await repondreDemande(answering.id, statut, reponse.trim());
      await refreshDemandes();
      setAnswering(null);
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : "Réponse impossible.");
    } finally {
      setRequestBusy(false);
    }
  }

  const setField = <K extends keyof CreneauInput>(key: K, value: CreneauInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const selectClass = "h-10 rounded-md border bg-card px-3 text-sm";

  return (
    <>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Emploi du temps</h1>
          <p className="text-sm text-muted-foreground">
            {isAdmin
              ? "Planifiez les cours de la semaine. Les changements sont visibles par tous en quelques secondes."
              : isTeacher
                ? "Votre emploi du temps. Vous pouvez demander un changement à l’administration."
                : "Votre emploi du temps de la semaine."}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => openNew()}>
            <Plus />
            Ajouter un cours
          </Button>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
        {DAYS.map((day, index) => (
          <div key={day} className="min-w-0">
            <div className="mb-3 border-b pb-2 text-center text-sm font-semibold">{day}</div>

            <div className="space-y-3">
              {byDay[index].map((c) => (
                <div key={c.id} className="rounded-lg bg-secondary/50 p-3 text-sm">
                  <p className="text-xs font-medium text-primary">
                    {c.debut} — {c.fin}
                  </p>
                  <p className="mt-1 font-semibold">{c.matiere}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{c.classe}</p>
                  {c.salle && <p className="mt-1 text-xs">Salle {c.salle}</p>}
                  {isAdmin && <p className="mt-1 text-xs text-muted-foreground">{c.enseignant}</p>}

                  {isAdmin && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" onClick={() => openEdit(c)}>
                        Modifier
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => void remove(c)}>
                        Supprimer
                      </Button>
                    </div>
                  )}

                  {isTeacher && (
                    <div className="mt-2">
                      {pendingBySeance.has(c.id) ? (
                        <span className="text-xs font-medium text-amber-600">
                          Demande en attente
                        </span>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => openRequest(c)}>
                          Demander un changement
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {byDay[index].length === 0 && (
                <p className="text-center text-xs text-muted-foreground">Aucun cours</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {(isAdmin || isTeacher) && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">
            Demandes de changement
            {isAdmin && pendingCount > 0 && (
              <span className="ms-2 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                {pendingCount}
              </span>
            )}
          </h2>

          {demandes.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucune demande.</p>
          )}

          <ul className="space-y-3">
            {demandes.map((d) => (
              <li key={d.id} className="rounded-lg border bg-card p-4 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {d.matiere} · {d.classe}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {d.jour} {d.debut} — {d.fin}
                      {isAdmin ? ` · ${d.enseignant}` : ""} · demande du {d.date}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      d.statut === "ACCEPTEE"
                        ? "bg-green-100 text-green-700"
                        : d.statut === "REFUSEE"
                          ?