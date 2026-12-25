import { Planning } from "./planning";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Plus, Download, LockKeyhole, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageTitle, Field, Select, Status, Table, ModalForm, SearchField, Empty } from "./ui";
import { useEduTek, type Person } from "./store";
import { roleNames, sectionTitles, type Role, type Section } from "./domain";
import { downloadCsv } from "./export";
import { toast } from "sonner";
import { createUser, deleteUser, setUserActive, updateUser } from "@/lib/users-api";
export function Users() {
  const s = useEduTek();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("Tous");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("etudiant");
  const [groupId, setGroupId] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editGroupId, setEditGroupId] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const rows = s.people.filter(
    (p) =>
      (p.name + " " + p.email).toLowerCase().includes(query.toLowerCase()) &&
      (filter === "Tous" || roleNames[p.role] === filter),
  );
  const options =
    role === "etudiant"
      ? s.classes.map((item) => ({ id: item.id, name: item.name }))
      : role === "enseignant"
        ? s.departments
        : [];
  const editOptions =
    editing?.role === "etudiant"
      ? s.classes.map((item) => ({ id: item.id, name: item.name }))
      : editing?.role === "enseignant"
        ? s.departments
        : [];
  function defaultGroupId(selectedRole: Role) {
    return String(
      selectedRole === "etudiant"
        ? (s.classes[0]?.id ?? "")
        : selectedRole === "enseignant"
          ? (s.departments[0]?.id ?? "")
          : "",
    );
  }

  async function addUser(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const parts = name.trim().split(/\s+/);
    const prenom = parts.shift() ?? "";
    const nom = parts.join(" ") || prenom;
    try {
      const result = await createUser({
        role,
        nom,
        prenom,
        email: email.trim().toLowerCase(),
        password,
        ...(role === "etudiant"
          ? { classeId: Number(groupId) }
          : role === "enseignant"
            ? { filiereId: Number(groupId) }
            : {}),
      });
      s.setPeople((users) => [...users, result.user]);
      if (result.user.role === "etudiant" && result.user.classId) {
        s.setClasses((classes) =>
          classes.map((item) =>
            item.id === result.user.classId
              ? { ...item, students: [...item.students, result.user] }
              : item,
          ),
        );
      }
      setOpen(false);
      setName("");
      setEmail("");
      setPassword("");
      toast.success("Utilisateur ajouté");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’ajouter l’utilisateur");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(person: Person) {
    try {
      const updated = await setUserActive(person.id, !person.active);
      s.setPeople((users) => users.map((user) => (user.id === updated.id ? updated : user)));
      toast.success(person.active ? "Compte désactivé" : "Compte activé");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de modifier le compte");
    }
  }

  function editPerson(person: Person) {
    setEditing(person);
    setEditName(person.name);
    setEditEmail(person.email);
    setEditGroupId(String(person.classId ?? person.departmentId ?? ""));
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const [prenom, ...nomParts] = editName.trim().split(/\s+/);
    if (!prenom) {
      toast.error("Le nom complet est requis");
      return;
    }
    setEditSaving(true);
    try {
      const updated = await updateUser(editing.id, {
        prenom,
        nom: nomParts.join(" ") || prenom,
        email: editEmail.trim().toLowerCase(),
        ...(editing.role === "etudiant"
          ? { classeId: Number(editGroupId) }
          : editing.role === "enseignant"
            ? { filiereId: Number(editGroupId) }
            : {}),
      });
      s.setPeople((users) => users.map((user) => (user.id === updated.id ? updated : user)));
      if (updated.role === "etudiant") {
        s.setClasses((classes) =>
          classes.map((item) => {
            const students = item.students.filter((student) => student.id !== updated.id);
            return item.id === updated.classId
              ? { ...item, students: [...students, updated] }
              : { ...item, students };
          }),
        );
      }
      setEditing(null);
      toast.success("Compte modifié");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de modifier le compte");
    } finally {
      setEditSaving(false);
    }
  }

  async function removePerson(person: Person) {
    if (
      !window.confirm(
        `Supprimer le compte de ${person.name} ? Les données scolaires liées seront conservées.`,
      )
    )
      return;
    try {
      const updated = await deleteUser(person.id);
      s.setPeople((users) => users.map((user) => (user.id === updated.id ? updated : user)));
      toast.success("Compte supprimé; les données scolaires sont conservées");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de supprimer le compte");
    }
  }

  return (
    <>
      <PageTitle
        title="Utilisateurs"
        subtitle="Comptes, rôles, classes et départements."
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() =>
                downloadCsv("utilisateurs", [
                  ["Nom", "Email", "Rôle", "Classe / département", "Statut"],
                  ...rows.map((p) => [
                    p.name,
                    p.email,
                    roleNames[p.role],
                    p.group,
                    p.deleted ? "Supprimé" : p.active ? "Actif" : "Désactivé",
                  ]),
                ])
              }
            >
              <Download />
              Exporter
            </Button>
            <Button
              onClick={() => {
                setGroupId(defaultGroupId(role));
                setOpen(true);
              }}
            >
              <Plus />
              Ajouter
            </Button>
          </div>
        }
      />
      <div className="mb-6 flex flex-wrap gap-3">
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher un utilisateur…" />
        <Select
          label="Rôle"
          value={filter}
          onChange={setFilter}
          options={["Tous", ...Object.values(roleNames)]}
        />
      </div>
      <Table headers={["Nom", "Email", "Rôle", "Classe / département", "Statut", "Actions"]}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="font-semibold">{p.name}</td>
            <td>{p.email}</td>
            <td>
              <Status tone="primary">{roleNames[p.role]}</Status>
            </td>
            <td>{p.group || "Non affecté"}</td>
            <td>
              <Status tone={p.deleted ? "destructive" : p.active ? "accent" : "muted"}>
                {p.deleted ? "Supprimé" : p.active ? "Actif" : "Désactivé"}
              </Status>
            </td>
            <td>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => editPerson(p)}
                  disabled={p.deleted}
                >
                  <Pencil />
                  Modifier
                </Button>
                <Button variant="outline" size="sm" onClick={() => toggleActive(p)}>
                  {p.deleted ? "Restaurer" : p.active ? "Désactiver" : "Activer"}
                </Button>
                {!p.deleted && (
                  <Button
                    variant="ghost"
                    size="icon"
                    title={`Supprimer ${p.name}`}
                    aria-label={`Supprimer ${p.name}`}
                    onClick={() => removePerson(p)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <ModalForm
        title="Ajouter un utilisateur"
        open={open}
        onClose={() => setOpen(false)}
        submit={saving ? "Création…" : "Créer"}
        onSubmit={addUser}
      >
        <Field label="Nom complet">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Mot de passe">
          <Input
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
        </Field>
        <Field label="Rôle">
          <select
            aria-label="Rôle du compte"
            className="h-10 rounded-md border bg-card px-3"
            value={role}
            onChange={(e) => {
              const next = e.target.value as Role;
              setRole(next);
              setGroupId(defaultGroupId(next));
            }}
          >
            {Object.entries(roleNames).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        {role !== "admin" && (
          <Field label={role === "etudiant" ? "Classe" : "Département"}>
            <select
              aria-label="Classe ou département"
              className="h-10 rounded-md border bg-card px-3"
              value={groupId}
              onChange={(e) => setGroupId(e.target.value)}
              required
            >
              <option value="">Sélectionner</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </ModalForm>
      <ModalForm
        title="Modifier un compte"
        open={!!editing}
        onClose={() => setEditing(null)}
        submit={editSaving ? "Enregistrement…" : "Enregistrer"}
        onSubmit={saveEdit}
      >
        <Field label="Nom complet">
          <Input required value={editName} onChange={(e) => setEditName(e.target.value)} />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            required
            value={editEmail}
            onChange={(e) => setEditEmail(e.target.value)}
          />
        </Field>
        {editing && editing.role !== "admin" && (
          <Field label={editing.role === "etudiant" ? "Classe" : "Département"}>
            <select
              aria-label="Classe ou département"
              className="h-10 rounded-md border bg-card px-3"
              value={editGroupId}
              onChange={(e) => setEditGroupId(e.target.value)}
              required
            >
              <option value="">Sélectionner</option>
              {editOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </Field>
        )}
      </ModalForm>
    </>
  );
}
export function Organisation() {
  const s = useEduTek();
  const [tab, setTab] = useState<"classes" | "filieres" | "matieres" | "annees" | "emploi">("classes");
  const list = tab === "emploi" ? "classes" : tab;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const labels = {
    classes: "Classes",
    filieres: "Filières",
    matieres: "Matières",
    annees: "Années scolaires",
    emploi: "Emploi du temps",
  };
  return (
    <>
      <PageTitle
        title="Organisation"
        subtitle="Structure pédagogique et années scolaires."
        action={
          tab === "emploi" ? null : tab === "classes" ? (
            <Button asChild>
              <Link to="/$role/classes" params={{ role: "admin" }}>
                <Plus />
                Gérer les classes
              </Link>
            </Button>
          ) : (
            <Button onClick={() => setOpen(true)}>
              <Plus />
              Ajouter
            </Button>
          )
        }
      />
      <div className="mb-6 flex flex-wrap border-b">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
          <Button
            key={k}
            variant="ghost"
            className={`rounded-none ${tab === k ? "border-b-2 border-primary text-primary" : ""}`}
            onClick={() => setTab(k)}
          >
            {labels[k]}
          </Button>
        ))}
      </div>
      {tab === "emploi" ? <Planning /> : (
      <Table headers={["Nom", "Statut"]}>
        {s.organisations[list].map((v) => (
          <tr key={v}>
            <td className="font-semibold">{v}</td>
            <td>
              <Status tone="accent">
                {tab === "annees"
                  ? v === s.organisations.annees[0]
                    ? "Année en cours"
                    : "Archivée"
                  : "Actif"}
              </Status>
            </td>
          </tr>
        ))}
      </Table>
      )}
      <ModalForm
        title={`Ajouter · ${labels[tab]}`}
        open={open && tab !== "classes"}
        onClose={() => setOpen(false)}
        onSubmit={(e) => {
          e.preventDefault();
          if (s.organisations[list].includes(name)) {
            toast.error("Cet élément existe déjà");
            return;
          }
          s.setOrganisations((p) => ({ ...p, [list]: [...p[list], name] }));
          setOpen(false);
          setName("");
          toast.success("Élément ajouté");
        }}
      >
        <Field label="Nom">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
      </ModalForm>
    </>
  );
}
export function PhaseTwo({ section }: { section: Section }) {
  return (
    <>
      <PageTitle title={sectionTitles[section]} />
      <div className="max-w-xl border-y py-10">
        <LockKeyhole className="mb-5 text-primary" size={30} />
        <Status tone="primary">Phase 2</Status>
        <h2 className="mt-4 text-xl font-semibold">Disponible dans une prochaine phase</h2>
        <p className="mt-3 text-sm leading-7 text-muted-foreground">
          {section === "assistant"
            ? "Les assistants IA ne font pas partie du MVP."
            : section === "scolarite"
              ? "Les paiements en ligne, échéanciers et reçus seront intégrés en phase 2."
              : section === "certificats"
                ? "Les certificats et badges seront intégrés en phase 2."
                : "Les analyses avancées seront intégrées en phase 2."}
        </p>
      </div>
    </>
  );
}
