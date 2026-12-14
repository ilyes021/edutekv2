import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Plus,
  ArrowUpRight,
  BookOpen,
  Download,
  Check,
  ChevronRight,
  FileText,
  Play,
  Link2,
  Pencil,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Field, Select, Status, SearchField, ModalForm, Empty } from "./ui";
import { useEduTek, initialCourses, type Course } from "./store";
import type { Role } from "./domain";
import { downloadReport } from "./export";
import { toast } from "sonner";
import {
  createCourse,
  fetchCourseOptions,
  updateCoursePublication,
  type CourseOptions,
} from "@/lib/courses-api";
export function Courses({ role }: { role: Role }) {
  const s = useEduTek();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Tous les cours");
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [courseOptions, setCourseOptions] = useState<CourseOptions | null>(null);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [saving, setSaving] = useState(false);
  const courses = s.courses.filter(
    (c) =>
      (role !== "etudiant" || c.published) &&
      c.title.toLowerCase().includes(query.toLowerCase()) &&
      (filter === "Tous les cours" || c.published === (filter === "Publiés")),
  );
  const selectedClass = courseOptions?.classes.find((item) => String(item.id) === classId);
  const availableSubjects =
    courseOptions?.matieres.filter((item) => item.filiereId === selectedClass?.filiereId) ?? [];
  async function openCreateForm() {
    setOpen(true);
    setCourseOptions(null);
    try {
      const options = await fetchCourseOptions();
      setCourseOptions(options);
      const firstClass = options.classes[0];
      const firstSubject = options.matieres.find(
        (item) => item.filiereId === firstClass?.filiereId,
      );
      setClassId(firstClass ? String(firstClass.id) : "");
      setSubjectId(firstSubject ? String(firstSubject.id) : "");
      if (!firstClass || !firstSubject)
        toast.error("Aucune classe avec une matière disponible dans le backend.");
    } catch (error) {
      setOpen(false);
      toast.error(
        error instanceof Error ? error.message : "Impossible de charger les classes et matières.",
      );
    }
  }
  async function submitCourse(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!classId || !subjectId) {
      toast.error("Sélectionnez une classe et une matière.");
      return;
    }
    setSaving(true);
    try {
      const created = await createCourse({
        intitule: title.trim(),
        classeId: Number(classId),
        matiereId: Number(subjectId),
      });
      const image = created.category.startsWith("BASES")
        ? (initialCourses[1]?.image ?? "")
        : (initialCourses[0]?.image ?? "");
      s.setCourses((current) => [...current, { ...created, image }]);
      setOpen(false);
      setTitle("");
      toast.success("Cours enregistré dans le backend.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de créer le cours.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Mes cours"
        subtitle={`${courses.length} cours · Semestre 1, 2026 — 2027`}
        action={
          role === "enseignant" && (
            <Button onClick={openCreateForm}>
              <Plus />
              Créer un cours
            </Button>
          )
        }
      />
      <div className="mb-6 flex flex-wrap gap-3">
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher un cours…" />
        <Select
          label="Statut des cours"
          value={filter}
          onChange={setFilter}
          options={
            role === "etudiant" ? ["Tous les cours"] : ["Tous les cours", "Publiés", "Brouillons"]
          }
        />
      </div>
      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {courses.map((c) => (
          <Link
            key={c.id}
            to="/$role/cours/$courseId"
            params={{ role, courseId: c.id }}
            className="overflow-hidden rounded-lg border bg-card"
          >
            <img
              src={c.image}
              width={1088}
              height={608}
              loading="lazy"
              alt={c.title}
              className="aspect-[1.8/1] w-full object-cover"
            />
            <div className="p-5">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-[10px] font-bold text-primary">{c.category}</p>
                <Status tone={c.published ? "accent" : "muted"}>
                  {c.published ? "Publié" : "Brouillon"}
                </Status>
              </div>
              <h2 className="min-h-14 text-xl font-semibold leading-snug">{c.title}</h2>
              <p className="mt-2 text-xs text-muted-foreground">{c.group}</p>
              {role === "etudiant" && (
                <div className="mt-5">
                  <div className="mb-2 flex justify-between text-xs">
                    <span>Progression</span>
                    <span>{c.progress}%</span>
                  </div>
                  <progress
                    value={c.progress}
                    max={100}
                    className="h-1.5 w-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
                  />
                </div>
              )}
              <div className="mt-5 flex justify-between border-t pt-4 text-xs text-muted-foreground">
                <span>
                  {c.chapters.length} chapitres · {c.students} étudiants
                </span>
                <ArrowUpRight size={16} className="text-primary" />
              </div>
            </div>
          </Link>
        ))}
      </div>
      {!courses.length && <Empty />}
      <ModalForm
        title="Créer un cours"
        open={open}
        onClose={() => setOpen(false)}
        submit={saving ? "Enregistrement…" : "Créer le cours"}
        onSubmit={submitCourse}
      >
        <Field label="Titre du cours">
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Classe">
          <select
            aria-label="Classe"
            className="h-10 rounded-md border bg-card px-3 text-sm"
            value={classId}
            onChange={(e) => {
              const value = e.target.value;
              setClassId(value);
              const selected = courseOptions?.classes.find((item) => String(item.id) === value);
              const first = courseOptions?.matieres.find(
                (item) => item.filiereId === selected?.filiereId,
              );
              setSubjectId(first ? String(first.id) : "");
            }}
          >
            {courseOptions?.classes.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.nom}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Matière">
          <select
            aria-label="Matière"
            className="h-10 rounded-md border bg-card px-3 text-sm"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
          >
            {availableSubjects.map((item) => (
              <option key={item.id} value={String(item.id)}>
                {item.intitule}
              </option>
            ))}
          </select>
        </Field>
      </ModalForm>
    </>
  );
}
export function CourseDetail({ role, courseId }: { role: Role; courseId: string }) {
  const s = useEduTek();
  const course = s.courses.find((c) => c.id === courseId);
  const [chapter, setChapter] = useState(0);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [edit, setEdit] = useState(false);
  const [resource, setResource] = useState(false);
  const [type, setType] = useState("PDF");
  const [resourceName, setResourceName] = useState("");
  const [url, setUrl] = useState("");
  if (!course || (role === "etudiant" && !course.published))
    return <Empty text="Ce cours n’est pas disponible." />;
  const selectedCourse = course;
  const update = (values: Partial<Course>) =>
    s.setCourses((p) => p.map((c) => (c.id === selectedCourse.id ? { ...c, ...values } : c)));
  async function togglePublication() {
    try {
      const updated = await updateCoursePublication(selectedCourse.id, !selectedCourse.published);
      s.setCourses((items) =>
        items.map((item) =>
          item.id === selectedCourse.id ? { ...item, ...updated, image: item.image } : item,
        ),
      );
      toast.success(
        updated.published ? "Cours publié pour les étudiants" : "Cours remis en brouillon",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Impossible de modifier la publication du cours",
      );
    }
  }
  return (
    <>
      <Button asChild variant="link" className="mb-5 p-0">
        <Link to="/$role/cours" params={{ role }}>
          ← Mes cours
        </Link>
      </Button>
      <PageTitle
        title={course.title}
        subtitle={course.group}
        action={
          role === "enseignant" && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setTitle(course.title);
                  setEdit(true);
                }}
              >
                <Pencil />
                Modifier
              </Button>
              <Button onClick={togglePublication}>
                {course.published ? "Dépublier" : "Publier"}
              </Button>
            </div>
          )
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <Status tone={course.published ? "accent" : "muted"}>
          {course.published ? "Publié" : "Brouillon"}
        </Status>
        <span>{course.chapters.length} chapitres</span>
        <span>{course.students} étudiants</span>
        <span>Prof. Amine Mansour</span>
      </div>
      <div className="grid gap-7 lg:grid-cols-[260px_1fr]">
        <aside className="border-e pe-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold">Contenu du cours</h2>
            {role === "enseignant" && (
              <Button
                variant="ghost"
                size="icon"
                aria-label="Ajouter un chapitre"
                title="Ajouter un chapitre"
                onClick={() => {
                  setTitle("");
                  setOpen(true);
                }}
              >
                <Plus />
              </Button>
            )}
          </div>
          {course.chapters.map((c, i) => (
            <Button
              key={c + i}
              variant="ghost"
              onClick={() => setChapter(i)}
              className={`mb-2 h-auto min-h-14 w-full justify-start whitespace-normal px-3 py-3 text-start text-xs ${chapter === i ? "bg-secondary/50 text-primary" : ""}`}
            >
              <span className="font-display text-lg text-muted-foreground">
                {String(i + 1).padStart(2, "0")}
              </span>
              {c}
            </Button>
          ))}
          {!course.chapters.length && (
            <p className="text-sm text-muted-foreground">Aucun chapitre.</p>
          )}
          {role === "etudiant" && (
            <div className="mt-5 border-t pt-5">
              <p className="text-xs">Progression · {course.progress}%</p>
              <progress
                value={course.progress}
                max={100}
                className="mt-3 h-1.5 w-full [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
              />
            </div>
          )}
        </aside>
        <section>
          <img
            src={course.image}
            width={1088}
            height={608}
            alt={course.title}
            className="mb-6 aspect-[2.3/1] w-full rounded-lg object-cover"
          />
          <p className="mb-2 text-xs font-semibold text-primary">CHAPITRE {chapter + 1}</p>
          <h2 className="text-2xl font-semibold">
            {course.chapters[chapter] ?? "Votre premier chapitre"}
          </h2>
          <p className="mt-4 text-sm leading-7 text-muted-foreground">
            Ce chapitre présente les notions essentielles de {course.title.toLowerCase()}. Consultez
            le support de cours, étudiez les exemples et réalisez les exercices pour approfondir
            votre compréhension.
          </p>
          <h3 className="mb-3 mt-7 text-lg font-semibold">Ressources du chapitre</h3>
          {s.resources
            .filter(
              (r) =>
                r.folder === course.title.split(" ")[0] ||
                (r.folder === "Bases de données" && course.id === "bdd") ||
                (r.folder === "Développement web" && course.id === "web") ||
                r.folder === course.title ||
                (r.folder === "Algorithmique" && course.id === "algo"),
            )
            .map((r) => (
              <div key={r.name} className="flex items-center gap-3 border-b py-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary/40 text-primary">
                  <FileText size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">{r.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {r.type} · {r.size}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Télécharger"
                  aria-label={`Télécharger ${r.name}`}
                  onClick={() =>
                    downloadReport(r.name, [
                      course.title,
                      course.chapters[chapter] ?? "",
                      "Support de cours - exemple pedagogique.",
                      "1. Definitions et concepts",
                      "2. Exemples pratiques",
                      "3. Exercices d’application",
                    ])
                  }
                >
                  <Download />
                </Button>
              </div>
            ))}
          <div className="mt-5 flex flex-wrap gap-3">
            {role === "enseignant" ? (
              <Button variant="outline" onClick={() => setResource(true)}>
                <Upload />
                Ajouter une ressource
              </Button>
            ) : (
              <Button
                onClick={() => {
                  update({
                    progress: Math.max(
                      course.progress,
                      Math.round(((chapter + 1) / Math.max(1, course.chapters.length)) * 100),
                    ),
                  });
                  toast.success("Chapitre marqué comme terminé");
                  if (chapter < course.chapters.length - 1) setChapter(chapter + 1);
                }}
              >
                <Check />
                Marquer comme terminé
              </Button>
            )}
            <Button
              variant="outline"
              disabled={chapter >= course.chapters.length - 1}
              onClick={() => setChapter(chapter + 1)}
            >
              Chapitre suivant
              <ChevronRight />
            </Button>
          </div>
        </section>
      </div>
      <ModalForm
        title="Ajouter un chapitre"
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={(e) => {
          e.preventDefault();
          update({ chapters: [...course.chapters, title] });
          setOpen(false);
          toast.success("Chapitre ajouté");
        }}
      >
        <Field label="Titre">
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </ModalForm>
      <ModalForm
        title="Modifier le cours"
        open={edit}
        onClose={() => setEdit(false)}
        onSubmit={(e) => {
          e.preventDefault();
          update({ title });
          setEdit(false);
          toast.success("Cours modifié");
        }}
      >
        <Field label="Titre">
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
      </ModalForm>
      <ModalForm
        title="Ajouter une ressource"
        open={resource}
        onClose={() => setResource(false)}
        onSubmit={(e) => {
          e.preventDefault();
          s.setResources((p) => [
            ...p,
            {
              name: resourceName,
              folder: course.title,
              type,
              size: type === "PDF" ? "Fichier local" : url,
            },
          ]);
          setResource(false);
          toast.success("Ressource ajoutée");
        }}
      >
        <Field label="Nom">
          <Input required value={resourceName} onChange={(e) => setResourceName(e.target.value)} />
        </Field>
        <Field label="Type">
          <Select label="Type" value={type} onChange={setType} options={["PDF", "Vidéo", "Lien"]} />
        </Field>
        {type === "PDF" ? (
          <Field label="Fichier">
            <Input
              type="file"
              accept=".pdf"
              required
              onChange={(e) => setResourceName(e.target.files?.[0]?.name ?? "")}
            />
          </Field>
        ) : (
          <Field label="Adresse URL">
            <Input required type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
          </Field>
        )}
      </ModalForm>
    </>
  );
}
