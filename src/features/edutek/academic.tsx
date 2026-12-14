import { useState } from "react";
import {
  Plus,
  Download,
  Check,
  Users,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Paperclip,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Field, Select, Status, Table, ModalForm, Empty } from "./ui";
import { useEduTek, sessions } from "./store";
import { weightedAverage, type Role, type AttendanceStatus } from "./domain";
import { downloadReport, downloadCsv } from "./export";
import { toast } from "sonner";
import { assignStudentToClass, createClass } from "@/lib/classes-api";
export function Classes({ role }: { role: Role }) {
  const s = useEduTek();
  const [selectedId, setSelectedId] = useState("");
  const [assignOpen, setAssignOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [level, setLevel] = useState("1");
  const [departmentId, setDepartmentId] = useState("");
  const [yearId, setYearId] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = s.classes.find((item) => String(item.id) === selectedId) ?? s.classes[0];
  const students = selected?.students ?? [];
  async function saveClass(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    try {
      const created = await createClass({
        code: code.trim(),
        nom: name.trim(),
        niveau: Number(level),
        filiereId: Number(departmentId),
        anneeId: Number(yearId),
      });
      s.setClasses((items) => [...items, created]);
      s.setOrganisations((items) => ({ ...items, classes: [...items.classes, created.name] }));
      setSelectedId(String(created.id));
      setCreateOpen(false);
      setCode("");
      setName("");
      toast.success("Classe créée et enregistrée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de créer la classe");
    } finally {
      setSaving(false);
    }
  }
  async function saveStudent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected || !studentId) return;
    setSaving(true);
    try {
      const updated = await assignStudentToClass(selected.id, Number(studentId));
      s.setClasses((items) => items.map((item) => (item.id === updated.id ? updated : item)));
      s.setPeople((items) =>
        items.map((person) =>
          person.id === studentId
            ? { ...person, group: updated.name, classId: updated.id }
            : person,
        ),
      );
      setAssignOpen(false);
      setStudentId("");
      toast.success("Étudiant affecté à la classe");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’affecter l’étudiant");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Classes"
        subtitle="Effectifs, matières et étudiants enregistrés dans le campus."
        action={
          role === "admin" && (
            <Button
              onClick={() => {
                setDepartmentId(String(s.departments[0]?.id ?? ""));
                setYearId(String(s.academicYears[0]?.id ?? ""));
                setCreateOpen(true);
              }}
            >
              <Plus />
              Créer une classe
            </Button>
          )
        }
      />
      <div className="mb-8 grid gap-4 md:grid-cols-3">
        {s.classes.map((item) => (
          <Button
            key={item.id}
            variant="outline"
            onClick={() => setSelectedId(String(item.id))}
            className={`h-auto min-h-28 justify-start whitespace-normal p-5 text-start ${selected?.id === item.id ? "border-primary bg-primary/5" : ""}`}
          >
            <Users className="shrink-0 text-primary" />
            <span>
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className="mt-2 block text-xs text-muted-foreground">
                {item.department} · {item.level}e année · {item.students.length} étudiants
              </span>
            </span>
          </Button>
        ))}
      </div>
      {!s.classes.length && <Empty text="Aucune classe enregistrée pour votre compte." />}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{selected?.name ?? "Sélectionnez une classe"}</h2>
          {selected && (
            <p className="mt-1 text-sm text-muted-foreground">
              {selected.code} · {selected.department} · {selected.year}
            </p>
          )}
        </div>
        {role === "admin" && selected && (
          <Button onClick={() => setAssignOpen(true)}>
            <Plus />
            Affecter un étudiant
          </Button>
        )}
      </div>
      {selected && (
        <>
          <Table headers={["Étudiant", "Email", "Statut"]}>
            {students.map((p) => (
              <tr key={p.id}>
                <td className="font-medium">{p.name}</td>
                <td>{p.email}</td>
                <td>
                  <Status tone={p.active ? "accent" : "muted"}>
                    {p.active ? "Actif" : "Inactif"}
                  </Status>
                </td>
              </tr>
            ))}
          </Table>
          {!students.length && <Empty text="Aucun étudiant inscrit dans cette classe." />}
          <div className="mt-8 border-t pt-6">
            <h2 className="mb-4 text-xl font-semibold">Cours associés</h2>
            <div className="flex flex-wrap gap-3">
              {s.courses
                .filter((c) => c.group === selected.name)
                .map((c) => (
                  <Status key={c.id} tone="primary">
                    {c.title}
                  </Status>
                ))}
            </div>
          </div>
        </>
      )}
      <ModalForm
        title="Affecter un étudiant"
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        submit={saving ? "Enregistrement…" : "Affecter"}
        onSubmit={saveStudent}
      >
        <Field label="Étudiant">
          <select
            className="h-10 rounded-md border bg-card px-3"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            required
          >
            <option value="">Sélectionner</option>
            {s.people
              .filter((p) => p.role === "etudiant" && !p.deleted)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.group || "Sans classe"}
                </option>
              ))}
          </select>
        </Field>
        <p className="text-sm text-muted-foreground">Classe : {selected?.name}</p>
      </ModalForm>
      <ModalForm
        title="Créer une classe"
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        submit={saving ? "Création…" : "Créer la classe"}
        onSubmit={saveClass}
      >
        <Field label="Code de classe">
          <Input required maxLength={20} value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
        <Field label="Nom de la classe">
          <Input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Niveau">
          <Input
            required
            type="number"
            min={1}
            max={8}
            value={level}
            onChange={(e) => setLevel(e.target.value)}
          />
        </Field>
        <Field label="Département">
          <select
            className="h-10 rounded-md border bg-card px-3"
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            required
          >
            <option value="">Sélectionner</option>
            {s.departments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Année scolaire">
          <select
            className="h-10 rounded-md border bg-card px-3"
            value={yearId}
            onChange={(e) => setYearId(e.target.value)}
            required
          >
            <option value="">Sélectionner</option>
            {s.academicYears.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Field>
      </ModalForm>
    </>
  );
}
export function Attendance({ role }: { role: Role }) {
  const s = useEduTek();
  const [tab, setTab] = useState("Feuille de présence");
  const [date, setDate] = useState("2026-10-07");
  const [group, setGroup] = useState(s.organisations.classes[0] ?? "");
  const [session, setSession] = useState("Algorithmique · 09:00");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [file, setFile] = useState("");
  const [justified, setJustified] = useState(false);
  const students = s.people.filter((p) => p.role === "etudiant" && p.group === group);
  if (role === "etudiant")
    return (
      <>
        <PageTitle
          title="Mes présences"
          subtitle="Votre historique de présence et vos justificatifs."
        />
        <div className="mb-7 grid gap-5 sm:grid-cols-3">
          {[
            ["Taux de présence", "92 %"],
            ["Absences", "2"],
            ["Retards", "1"],
          ].map(([l, v]) => (
            <div key={l} className="border-b py-5">
              <p className="text-sm text-muted-foreground">{l}</p>
              <p className="mt-3 font-display text-3xl font-semibold">{v}</p>
            </div>
          ))}
        </div>
        <Table headers={["Date", "Séance", "Statut", "Justificatif"]}>
          <tr>
            <td>07/10/2026</td>
            <td>Algorithmique · 09:00</td>
            <td>
              <Status tone="accent">Présent</Status>
            </td>
            <td>—</td>
          </tr>
          <tr>
            <td>05/10/2026</td>
            <td>Bases de données · 11:00</td>
            <td>
              <Status tone={justified ? "primary" : "destructive"}>
                {justified ? "Justifié" : "Absent"}
              </Status>
            </td>
            <td>
              {justified ? (
                <span className="text-xs text-muted-foreground">
                  {file} · {reason}
                </span>
              ) : (
                <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
                  <Paperclip />
                  Justifier
                </Button>
              )}
            </td>
          </tr>
          <tr>
            <td>01/10/2026</td>
            <td>Développement web · 09:00</td>
            <td>
              <Status>Retard</Status>
            </td>
            <td>—</td>
          </tr>
        </Table>
        <ModalForm
          title="Justifier mon absence"
          open={open}
          onClose={() => setOpen(false)}
          onSubmit={(e) => {
            e.preventDefault();
            setJustified(true);
            setOpen(false);
            s.setAttendance((p) => ({ ...p, s1: "Justifié" }));
            toast.success("Justificatif déposé");
          }}
        >
          <Field label="Motif">
            <textarea
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-24 rounded-md border bg-card p-3"
            />
          </Field>
          <Field label="Justificatif">
            <Input
              required
              type="file"
              accept=".pdf,.jpg,.png"
              onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")}
            />
          </Field>
        </ModalForm>
      </>
    );
  return (
    <>
      <PageTitle
        title="Présences & absences"
        subtitle="Effectuez l’appel et consultez les feuilles de présence."
        action={
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv("presences", [
                ["Date", "Séance", "Étudiant", "Statut"],
                ...students.map((p) => [date, session, p.name, s.attendance[p.id] ?? "Présent"]),
              ])
            }
          >
            <Download />
            Exporter
          </Button>
        }
      />
      <div className="mb-6 flex border-b">
        {["Feuille de présence", "Historique"].map((v) => (
          <Button
            key={v}
            variant="ghost"
            className={`rounded-none ${v === tab ? "border-b-2 border-primary text-primary" : ""}`}
            onClick={() => setTab(v)}
          >
            {v}
          </Button>
        ))}
      </div>
      {tab === "Historique" ? (
        <>
          <Table headers={["Date", "Séance", "Présents", "Absents"]}>
            {s.attendanceHistory.map((h, i) => (
              <tr key={i}>
                <td>{h.date}</td>
                <td>{h.session}</td>
                <td>{Object.values(h.values).filter((v) => v === "Présent").length}</td>
                <td>{Object.values(h.values).filter((v) => v === "Absent").length}</td>
              </tr>
            ))}
          </Table>
          {!s.attendanceHistory.length && (
            <Empty text="Aucune feuille enregistrée pour le moment." />
          )}
        </>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap gap-3">
            <Input
              aria-label="Date de la séance"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-auto"
            />
            <Select
              label="Classe"
              value={group}
              onChange={setGroup}
              options={s.organisations.classes}
            />
            <Select
              label="Séance"
              value={session}
              onChange={setSession}
              options={[
                "Algorithmique · 09:00",
                "Bases de données · 11:00",
                "Développement web · 14:30",
              ]}
            />
          </div>
          <div className="mb-4 flex justify-end">
            <Button
              variant="outline"
              onClick={() =>
                s.setAttendance((p) => ({
                  ...p,
                  ...Object.fromEntries(students.map((p) => [p.id, "Présent" as const])),
                }))
              }
            >
              <Check />
              Tous présents
            </Button>
          </div>
          <Table headers={["Étudiant", "Présent", "Absent", "Retard", "Justifié"]}>
            {students.map((p) => (
              <tr key={p.id}>
                <td className="font-semibold">{p.name}</td>
                {(["Présent", "Absent", "Retard", "Justifié"] as AttendanceStatus[]).map((v) => (
                  <td key={v}>
                    <input
                      type="radio"
                      aria-label={`${p.name} ${v}`}
                      checked={(s.attendance[p.id] ?? "Présent") === v}
                      onChange={() => s.setAttendance((n) => ({ ...n, [p.id]: v }))}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </Table>
          <div className="mt-6 flex justify-end">
            <Button
              onClick={() => {
                s.setAttendanceHistory((p) => [
                  ...p,
                  {
                    date,
                    session,
                    values: Object.fromEntries(
                      students.map((p) => [p.id, s.attendance[p.id] ?? "Présent"]),
                    ),
                  },
                ]);
                toast.success("Feuille de présence enregistrée");
                setTab("Historique");
              }}
            >
              <Check />
              Enregistrer l’appel
            </Button>
          </div>
        </>
      )}
    </>
  );
}
export function Grades({ role }: { role: Role }) {
  const s = useEduTek();
  const [open, setOpen] = useState(false);
  const [subject, setSubject] = useState("Algorithmique");
  const [score, setScore] = useState("15");
  const [coefficient, setCoefficient] = useState("1");
  const average = weightedAverage(s.grades);
  return (
    <>
      <PageTitle
        title="Notes & résultats"
        subtitle={
          role === "etudiant"
            ? "Votre bulletin et vos résultats du semestre."
            : "Évaluation et suivi des résultats · Sarah Ben Ali"
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadReport("Bulletin Sarah Ben Ali", [
                  ...s.grades.map(
                    (g) => `${g.subject} : ${g.score}/20 - coefficient ${g.coefficient}`,
                  ),
                  `Moyenne ponderee : ${average}/20`,
                ])
              }
            >
              <Download />
              Bulletin PDF
            </Button>
            {role === "enseignant" && (
              <Button onClick={() => setOpen(true)}>
                <Plus />
                Saisir une note
              </Button>
            )}
          </div>
        }
      />
      <div className="mb-8 flex flex-wrap items-center gap-6 border-y py-7">
        <div>
          <p className="text-xs text-muted-foreground">Moyenne générale pondérée</p>
          <p className="mt-2 font-display text-4xl font-semibold text-primary">
            {average.toLocaleString("fr-FR")}{" "}
            <span className="text-lg text-muted-foreground">/ 20</span>
          </p>
        </div>
        <Status tone="accent">
          {average >= 10 ? "Semestre validé" : "En cours de validation"}
        </Status>
      </div>
      <Table headers={["Matière", "Note / 20", "Coefficient", "Résultat"]}>
        {s.grades.map((g, i) => (
          <tr key={i}>
            <td className="font-semibold">{g.subject}</td>
            <td>{g.score}</td>
            <td>{g.coefficient}</td>
            <td>
              <Status tone={g.score >= 10 ? "accent" : "destructive"}>
                {g.score >= 10 ? "Validé" : "À améliorer"}
              </Status>
            </td>
          </tr>
        ))}
      </Table>
      <ModalForm
        title="Saisir une note"
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={(e) => {
          e.preventDefault();
          s.setGrades((p) => [
            ...p,
            { subject, score: Number(score), coefficient: Number(coefficient) },
          ]);
          setOpen(false);
          toast.success("Note enregistrée");
        }}
      >
        <Field label="Matière">
          <Select
            label="Matière"
            value={subject}
            onChange={setSubject}
            options={s.organisations.matieres}
          />
        </Field>
        <Field label="Note / 20">
          <Input
            type="number"
            min={0}
            max={20}
            step={0.5}
            required
            value={score}
            onChange={(e) => setScore(e.target.value)}
          />
        </Field>
        <Field label="Coefficient">
          <Input
            type="number"
            min={1}
            max={10}
            required
            value={coefficient}
            onChange={(e) => setCoefficient(e.target.value)}
          />
        </Field>
      </ModalForm>
    </>
  );
}
export function Planning() {
  const [mode, setMode] = useState("Semaine");
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<(typeof sessions)[number] | null>(null);
  const days = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi"];
  const start = new Date(2026, 9, 5 + offset * 7);
  const end = new Date(start);
  end.setDate(start.getDate() + 4);
  return (
    <>
      <PageTitle title="Emploi du temps" subtitle="Vos séances, salles et classes." />
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            title="Période précédente"
            aria-label="Période précédente"
            onClick={() => setOffset((v) => v - (mode === "Mois" ? 4 : 1))}
          >
            <ChevronLeft />
          </Button>
          <h2 className="min-w-44 text-center text-sm font-semibold">
            {mode === "Mois"
              ? start.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })
              : `${start.getDate()} — ${end.getDate()} ${start.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}`}
          </h2>
          <Button
            variant="outline"
            size="icon"
            title="Période suivante"
            aria-label="Période suivante"
            onClick={() => setOffset((v) => v + (mode === "Mois" ? 4 : 1))}
          >
            <ChevronRight />
          </Button>
          <Button variant="ghost" onClick={() => setOffset(0)}>
            Aujourd’hui
          </Button>
        </div>
        <div className="flex gap-1 rounded-md bg-muted p-1">
          {["Semaine", "Mois"].map((v) => (
            <Button
              key={v}
              variant={mode === v ? "outline" : "ghost"}
              size="sm"
              onClick={() => setMode(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      </div>
      {mode === "Semaine" ? (
        <div className="overflow-x-auto">
          <div className="grid min-w-[800px] grid-cols-5 divide-x border-y">
            {days.map((day, i) => (
              <section key={day} className="px-3 pb-6">
                <div className="mb-4 border-b py-4 text-center">
                  <h3 className="text-sm font-medium">{day}</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {start.getDate() + i} {start.toLocaleDateString("fr-FR", { month: "short" })}
                  </p>
                </div>
                <div className="grid gap-3">
                  {sessions
                    .filter((s) => s.day === i)
                    .map((s, j) => (
                      <Button
                        key={j}
                        variant="ghost"
                        onClick={() => setDetail(s)}
                        className="h-auto min-h-32 flex-col items-start justify-start whitespace-normal rounded-lg bg-secondary/50 p-4 text-start"
                      >
                        <span className="text-xs text-primary">
                          {s.time} — {s.end}
                        </span>
                        <span className="mt-2 text-sm font-semibold">{s.title}</span>
                        <span className="text-xs text-muted-foreground">{s.group}</span>
                        <span className="mt-2 text-xs">Salle {s.room}</span>
                      </Button>
                    ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-7 overflow-x-auto rounded-lg border">
          {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
            <div key={d} className="bg-muted py-3 text-center text-xs">
              {d}
            </div>
          ))}
          {Array.from({ length: 35 }, (_, i) => {
            const first = new Date(start.getFullYear(), start.getMonth(), 1);
            const num = i - ((first.getDay() + 6) % 7) + 1;
            const valid =
              num > 0 && num <= new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate();
            return (
              <div key={i} className="min-h-24 border-t p-2">
                <p className="text-xs text-muted-foreground">{valid ? num : ""}</p>
                {valid &&
                  i % 7 < 5 &&
                  sessions
                    .filter((s) => s.day === i % 7)
                    .slice(0, 1)
                    .map((s, j) => (
                      <Button
                        key={j}
                        variant="ghost"
                        className="mt-2 h-auto w-full whitespace-normal bg-secondary/40 p-1 text-[10px]"
                        onClick={() => setDetail(s)}
                      >
                        {s.time}
                        <br />
                        {s.title}
                      </Button>
                    ))}
              </div>
            );
          })}
        </div>
      )}
      <ModalForm
        title={detail?.title ?? "Séance"}
        open={!!detail}
        onClose={() => setDetail(null)}
        submit="Fermer"
        onSubmit={(e) => {
          e.preventDefault();
          setDetail(null);
        }}
      >
        <p className="text-sm">{detail?.group}</p>
        <p className="text-sm">
          {detail?.time} — {detail?.end} · Salle {detail?.room}
        </p>
        <p className="text-sm text-muted-foreground">Enseignant : Amine Mansour</p>
      </ModalForm>
    </>
  );
}
