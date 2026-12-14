import { useState } from "react";
import { Plus, Download, Upload, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Field, Select, Status, SearchField, ModalForm, Table, Empty } from "./ui";
import { useEduTek, type Assignment } from "./store";
import { isLate, type Role } from "./domain";
import { toast } from "sonner";
import {
  createAssignment,
  downloadSubmission,
  fetchAssignments,
  gradeSubmission,
  submitAssignment,
} from "@/lib/assignments-api";
export function Assignments({ role }: { role: Role }) {
  const s = useEduTek();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("À rendre");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [courseId, setCourseId] = useState("");
  const [deadline, setDeadline] = useState(() =>
    new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 16),
  );
  const [selected, setSelected] = useState<Assignment | null>(null);
  const [selectedSubmission, setSelectedSubmission] = useState<
    NonNullable<Assignment["submissions"]>[number] | null
  >(null);
  const [file, setFile] = useState<File | null>(null);
  const [score, setScore] = useState("16");
  const [comment, setComment] = useState("");
  const [submission, setSubmission] = useState(false);
  const [saving, setSaving] = useState(false);
  const [maxScore, setMaxScore] = useState("20");
  const rows = s.assignments.filter(
    (a) =>
      a.title.toLowerCase().includes(query.toLowerCase()) &&
      (role !== "etudiant" || (tab === "Rendus" ? !!a.file : !a.file)),
  );
  async function refreshAssignments() {
    s.setAssignments(await fetchAssignments());
  }
  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await createAssignment({
        titre: title.trim(),
        consigne: instructions.trim(),
        coursId: Number(courseId),
        bareme: Number(maxScore),
        dateLimite: deadline,
      });
      s.setAssignments((items) => [created, ...items]);
      setOpen(false);
      setTitle("");
      setInstructions("");
      toast.success("Devoir publié pour les étudiants");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de créer le devoir");
    } finally {
      setSaving(false);
    }
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      if (submission) {
        if (!file) throw new Error("Choisissez un fichier à déposer");
        await submitAssignment(selected.id, file);
        await refreshAssignments();
        setTab("Rendus");
        toast.success("Rendu envoyé à votre enseignant");
      } else if (role === "enseignant" && selectedSubmission) {
        await gradeSubmission(selectedSubmission.id, Number(score), comment);
        await refreshAssignments();
        toast.success("Note et correction enregistrées pour l’étudiant");
      }
      setSelected(null);
      setSelectedSubmission(null);
      setFile(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’enregistrer le devoir");
    } finally {
      setSaving(false);
    }
  }
  async function openAssignment(assignment: Assignment) {
    setSelected(assignment);
    setSelectedSubmission(null);
    setScore(String(assignment.score ?? 16));
    setComment(assignment.comment ?? "");
    setFile(null);
    setSubmission(role === "etudiant" && !assignment.file);
  }
  async function openSubmission(item: NonNullable<Assignment["submissions"]>[number]) {
    setSelectedSubmission(item);
    setScore(String(item.score ?? 16));
    setComment(item.comment ?? "");
  }
  return (
    <>
      <PageTitle
        title="Devoirs"
        subtitle={
          role === "etudiant"
            ? "Vos travaux, échéances et corrections."
            : "Consultez les rendus, notez-les et retournez les corrections aux étudiants."
        }
        action={
          role === "enseignant" && (
            <Button
              onClick={() => {
                setCourseId(s.courses[0]?.id ?? "");
                setOpen(true);
              }}
            >
              <Plus />
              Créer un devoir
            </Button>
          )
        }
      />
      {role === "etudiant" && (
        <div className="mb-6 flex border-b">
          {["À rendre", "Rendus"].map((v) => (
            <Button
              key={v}
              variant="ghost"
              className={`rounded-none px-6 ${tab === v ? "border-b-2 border-primary text-primary" : ""}`}
              onClick={() => setTab(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      )}
      <div className="mb-6">
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher un devoir…" />
      </div>
      <Table
        headers={[
          "Devoir",
          "Date limite",
          role === "etudiant" ? "Statut" : "Rendus",
          role === "etudiant" ? "Note" : "Avancement",
          "Action",
        ]}
      >
        {rows.map((a) => (
          <tr key={a.id}>
            <td>
              <p className="min-w-48 font-semibold">{a.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{a.course}</p>
            </td>
            <td className="whitespace-nowrap">
              {a.deadline ? new Date(a.deadline).toLocaleString("fr-FR") : "—"}
            </td>
            <td>
              {role === "etudiant" ? (
                <Status tone={a.file ? "accent" : "primary"}>
                  {a.file
                    ? a.submittedAt && isLate(a.submittedAt, a.deadline)
                      ? "Rendu en retard"
                      : "Rendu"
                    : "À rendre"}
                </Status>
              ) : (
                `${a.submitted} / ${a.total}`
              )}
            </td>
            <td>
              {role === "etudiant" ? (
                a.score !== undefined ? (
                  `${a.score} / ${a.maxScore ?? 20}`
                ) : (
                  "—"
                )
              ) : (
                <progress
                  value={a.submitted}
                  max={a.total || 1}
                  className="h-1.5 w-20 [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                />
              )}
            </td>
            <td>
              <Button variant="outline" size="sm" onClick={() => void openAssignment(a)}>
                {role === "enseignant" ? "Voir les rendus" : a.file ? "Voir le rendu" : "Déposer"}
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && (
        <Empty
          text={
            role === "etudiant"
              ? "Aucun devoir publié pour votre classe."
              : "Aucun devoir créé pour vos cours."
          }
        />
      )}
      <ModalForm
        title="Créer un devoir"
        open={open}
        onClose={() => setOpen(false)}
        submit={saving ? "Publication…" : "Créer et publier"}
        onSubmit={create}
      >
        <Field label="Titre">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            maxLength={200}
          />
        </Field>
        <Field label="Cours">
          <select
            aria-label="Cours"
            className="h-10 rounded-md border bg-card px-3"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            required
          >
            <option value="">Sélectionner un cours</option>
            {s.courses.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Consigne">
          <textarea
            required
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="min-h-24 rounded-md border bg-card p-3 text-sm"
          />
        </Field>
        <Field label="Barème">
          <Input
            type="number"
            min={1}
            max={100}
            step={0.5}
            required
            value={maxScore}
            onChange={(e) => setMaxScore(e.target.value)}
          />
        </Field>
        <Field label="Date limite">
          <Input
            type="datetime-local"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
            required
          />
        </Field>
      </ModalForm>
      <ModalForm
        title={
          submission
            ? "Déposer mon devoir"
            : role === "enseignant"
              ? "Rendus & correction"
              : "Correction du devoir"
        }
        open={!!selected}
        onClose={() => {
          setSelected(null);
          setSelectedSubmission(null);
        }}
        submit={
          saving
            ? "Enregistrement…"
            : submission
              ? "Envoyer le rendu"
              : role === "enseignant" && selectedSubmission
                ? "Enregistrer la note"
                : "Fermer"
        }
        onSubmit={submit}
      >
        <p className="font-semibold">{selected?.title}</p>
        <p className="text-xs text-muted-foreground">
          {selected?.course} · Échéance : {selected?.deadline.slice(0, 16).replace("T", " ")}
        </p>
        {submission ? (
          <>
            <p className="text-sm">{selected?.instructions}</p>
            <Field label="Fichier (PDF, ZIP, DOC, DOCX ou TXT; 20 Mo max)">
              <Input
                type="file"
                required
                accept=".pdf,.zip,.doc,.docx,.txt"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </Field>
            {file && <Status tone="primary">{file.name}</Status>}
          </>
        ) : role === "enseignant" ? (
          <div className="grid gap-4">
            <p className="text-sm">{selected?.instructions}</p>
            {selected?.submissions?.length ? (
              selected.submissions.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-md border p-3 ${selectedSubmission?.id === item.id ? "border-primary" : ""}`}
                >
                  <p className="font-semibold">{item.student}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.file} · rendu le {new Date(item.submittedAt).toLocaleString("fr-FR")}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void downloadSubmission(item.id, item.file)}
                    >
                      <Download />
                      Télécharger
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void openSubmission(item)}
                    >
                      {item.score === undefined ? "Noter" : "Modifier la note"}
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <Empty text="Aucun étudiant n’a encore rendu ce devoir." />
            )}
            {selectedSubmission && (
              <>
                <Field label={`Note / ${selected?.maxScore ?? 20}`}>
                  <Input
                    required
                    type="number"
                    min={0}
                    max={selected?.maxScore ?? 20}
                    step={0.5}
                    value={score}
                    onChange={(e) => setScore(e.target.value)}
                  />
                </Field>
                <Field label="Commentaire de correction">
                  <textarea
                    className="min-h-24 rounded-md border bg-card p-3 text-sm"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                  />
                </Field>
              </>
            )}
          </div>
        ) : (
          <>
            <Status tone="accent">
              {selected?.score !== undefined
                ? `${selected.score} / ${selected.maxScore ?? 20}`
                : "En attente de correction"}
            </Status>
            <p className="text-sm">
              {selected?.comment ?? "La correction sera disponible après évaluation."}
            </p>
            <p className="text-xs text-muted-foreground">Fichier : {selected?.file}</p>
            {selected?.submissionId && selected.file && (
              <Button
                type="button"
                variant="outline"
                onClick={() => void downloadSubmission(selected.submissionId!, selected.file!)}
              >
                <Download />
                Télécharger mon rendu
              </Button>
            )}
          </>
        )}
      </ModalForm>
    </>
  );
}
