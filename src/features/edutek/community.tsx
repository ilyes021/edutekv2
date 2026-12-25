import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Plus, Send, Download, FileText, Paperclip, FolderOpen, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageTitle, Field, Select, Status, Table, ModalForm, SearchField, Empty } from "./ui";
import { useEduTek } from "./store";
import type { Role } from "./domain";
import { downloadReport } from "./export";
import { toast } from "sonner";
import { createAnnouncement, markAnnouncementRead,
  markMessageRead,
  deleteAnnouncement, sendMessage } from "@/lib/communications-api";
export function Announcements({ role }: { role: Role }) {
  const s = useEduTek();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [group, setGroup] = useState("Tous");
  const [filter, setFilter] = useState("Tous");
  const [attachment, setAttachment] = useState("");
  const [saving, setSaving] = useState(false);
  const targets = ["Tous", "Étudiants", "Enseignants", ...s.classes.map((item) => item.name)];
  const rows = s.announcements.filter((a) => filter === "Tous" || a.group === filter);
  async function publish(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const targetClass = s.classes.find((item) => item.name === group);
    const cible = targetClass
      ? "CLASSE"
      : group === "Étudiants"
        ? "ETUDIANTS"
        : group === "Enseignants"
          ? "ENSEIGNANTS"
          : "TOUS";
    setSaving(true);
    try {
      const created = await createAnnouncement({
        titre: title.trim(),
        contenu: body.trim(),
        cible,
        ...(targetClass ? { classeId: targetClass.id } : {}),
        ...(attachment ? { pieceJointe: attachment } : {}),
      });
      s.setAnnouncements((items) => [created, ...items]);
      setOpen(false);
      setTitle("");
      setBody("");
      setAttachment("");
      toast.success("Annonce enregistrée et publiée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de publier l’annonce");
    } finally {
      setSaving(false);
    }
  }
  async function read(id: string) {
    try {
      await markAnnouncementRead(id);
      s.setAnnouncements((items) => items.map((i) => (i.id === id ? { ...i, read: true } : i)));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
  async function remove(id: string) {
    try {
      await deleteAnnouncement(id);
      s.setAnnouncements((items) => items.filter((item) => item.id !== id));
      toast.success("Annonce supprimée");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible de supprimer l’annonce");
    }
  }
  return (
    <>
      <PageTitle
        title="Annonces"
        subtitle="L’actualité du campus et de vos classes."
        action={
          role !== "etudiant" && (
            <Button onClick={() => setOpen(true)}>
              <Plus />
              Publier une annonce
            </Button>
          )
        }
      />
      <div className="mb-6">
        <Select
          label="Destinataires"
          value={filter}
          onChange={setFilter}
          options={["Tous", ...s.classes.map((item) => item.name)]}
        />
      </div>
      <div className="space-y-6">
        {rows.map((a) => (
          <article key={a.id} className="border-b pb-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <Status tone="primary">{a.group}</Status>
              <span className="text-xs text-muted-foreground">
                {new Date(a.date).toLocaleDateString("fr-FR")}
              </span>
            </div>
            <h2 className="text-xl font-semibold">{a.title}</h2>
            <p className="mt-3 max-w-3xl whitespace-pre-wrap text-sm leading-7 text-muted-foreground">
              {a.body}
            </p>
            {!a.read && (
              <Button variant="outline" size="sm" className="mt-3 me-2" onClick={() => read(a.id)}>
                Marquer comme lu
              </Button>
            )}
            {a.attachment && (
              <Button
                variant="link"
                className="mt-3 p-0"
                onClick={() => downloadReport(a.attachment ?? a.title, [a.title, a.body])}
              >
                <Paperclip />
                {a.attachment}
              </Button>
            )}
            {role !== "etudiant" && (
              <Button
                variant="ghost"
                size="icon"
                className="mt-3 text-muted-foreground"
                title="Supprimer l’annonce"
                aria-label={`Supprimer ${a.title}`}
                onClick={() => remove(a.id)}
              >
                <Trash2 />
              </Button>
            )}
          </article>
        ))}
      </div>
      {!rows.length && <Empty />}
      <ModalForm
        title="Publier une annonce"
        open={open}
        onClose={() => setOpen(false)}
        submit={saving ? "Publication…" : "Publier"}
        onSubmit={publish}
      >
        <Field label="Titre">
          <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Destinataires">
          <Select label="Destinataires" value={group} onChange={setGroup} options={targets} />
        </Field>
        <Field label="Message">
          <textarea
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="min-h-28 rounded-md border bg-card p-3 text-sm"
          />
        </Field>
        <Field label="Pièce jointe">
          <Input type="file" onChange={(e) => setAttachment(e.target.files?.[0]?.name ?? "")} />
        </Field>
      </ModalForm>
    </>
  );
}
export function Messages() {
  const s = useEduTek();
  const [contactId, setContactId] = useState("");
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [recipientId, setRecipientId] = useState("");
  const [sending, setSending] = useState(false);
  const contacts = s.messageContacts.filter((item) =>
    item.name.toLowerCase().includes(query.toLowerCase()),
  );
  const contact = s.messageContacts.find((item) => item.id === contactId);
  useEffect(() => {
    if (!s.messageContacts.some((item) => item.id === contactId))
      setContactId(s.messageContacts[0]?.id ?? "");
  }, [s.messageContacts, contactId]);
  const unread = (s.messages[contactId] ?? []).filter((m) => !m.mine && !m.read);
  async function readAll() {
    try {
      await Promise.all(unread.map((m) => markMessageRead(m.id)));
      s.setMessages((t) => ({ ...t, [contactId]: (t[contactId] ?? []).map((m) => ({ ...m, read: true })) }));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }
  async function submitMessage(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!contactId || !text.trim()) return;
    setSending(true);
    try {
      const message = await sendMessage(Number(contactId), text.trim());
      s.setMessages((threads) => ({
        ...threads,
        [contactId]: [...(threads[contactId] ?? []), message],
      }));
      setText("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Impossible d’envoyer le message");
    } finally {
      setSending(false);
    }
  }
  return (
    <>
      <PageTitle
        title="Messages"
        subtitle="Conversations enregistrées entre les membres du campus."
        action={
          <Button
            variant="outline"
            onClick={() => {
              setRecipientId(s.messageContacts[0]?.id ?? "");
              setOpen(true);
            }}
          >
            <Plus />
            Nouveau message
          </Button>
        }
      />
      <div className="grid min-h-[540px] gap-6 md:grid-cols-[250px_1fr]">
        <aside className="border-e pe-5">
          <SearchField value={query} onChange={setQuery} placeholder="Rechercher un contact…" />
          <div className="mt-4 space-y-1">
            {contacts.map((item) => (
              <Button
                key={item.id}
                variant="ghost"
                className={`h-auto w-full justify-start whitespace-normal py-4 text-start ${contactId === item.id ? "bg-secondary/50" : ""}`}
                onClick={() => setContactId(item.id)}
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary">
                  {item.name[0]}
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{item.name}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {s.messages[item.id]?.at(-1)?.text ?? item.role}
                  </span>
                </span>
              </Button>
            ))}
          </div>
          {!contacts.length && <Empty text="Aucun contact disponible." />}
        </aside>
        <section className="flex min-w-0 flex-col">
          <div className="border-b pb-4">
            <h2 className="text-lg font-semibold">{contact?.name ?? "Sélectionnez un contact"}</h2>
            <p className="mt-1 text-xs text-muted-foreground">Conversation individuelle</p>
          </div>
          <div className="flex-1 space-y-5 py-6">
            {unread.length > 0 && (
              <Button variant="outline" size="sm" onClick={readAll}>
                Marquer comme lu ({unread.length})
              </Button>
            )}
            {(s.messages[contactId] ?? []).map((message) => (
              <div
                key={message.id}
                className={`flex ${message.mine ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-4 py-3 text-sm leading-6 ${message.mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}
                >
                  {message.text}
                </div>
              </div>
            ))}
          </div>
          <form className="flex items-end gap-3 border-t pt-4" onSubmit={submitMessage}>
            <Input
              aria-label="Votre message"
              placeholder="Écrire un message…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              disabled={!contactId || sending}
            />
            <Button
              type="submit"
              size="icon"
              title="Envoyer"
              aria-label="Envoyer le message"
              disabled={!contactId || sending}
            >
              <Send />
            </Button>
          </form>
        </section>
      </div>
      <ModalForm
        title="Nouvelle conversation"
        open={open}
        onClose={() => setOpen(false)}
        submit="Ouvrir la conversation"
        onSubmit={(e) => {
          e.preventDefault();
          setContactId(recipientId);
          setOpen(false);
        }}
      >
        <Field label="Destinataire">
          <select
            className="h-10 rounded-md border bg-card px-3"
            value={recipientId}
            onChange={(e) => setRecipientId(e.target.value)}
            required
          >
            <option value="">Sélectionner</option>
            {s.messageContacts.map((item) => (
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
export function Resources({ role }: { role: Role }) {
  const s = useEduTek();
  const [query, setQuery] = useState("");
  const [folder, setFolder] = useState("Tous");
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Algorithmique");
  const rows = s.resources.filter(
    (r) =>
      r.name.toLowerCase().includes(query.toLowerCase()) &&
      (folder === "Tous" || r.folder === folder),
  );
  return (
    <>
      <PageTitle
        title="Ressources"
        subtitle="Supports de cours, exercices et documents."
        action={
          role === "enseignant" && (
            <Button onClick={() => setOpen(true)}>
              <Plus />
              Ajouter une ressource
            </Button>
          )
        }
      />
      <div className="mb-6 flex flex-wrap gap-3">
        <SearchField value={query} onChange={setQuery} placeholder="Rechercher un document…" />
        <Select
          label="Dossier"
          value={folder}
          onChange={setFolder}
          options={["Tous", ...new Set(s.resources.map((r) => r.folder))]}
        />
      </div>
      <Table headers={["Document", "Dossier", "Type", "Taille", "Action"]}>
        {rows.map((r, i) => (
          <tr key={i}>
            <td>
              <span className="flex min-w-56 items-center gap-3 font-medium">
                <FileText className="shrink-0 text-primary" size={19} />
                {r.name}
              </span>
            </td>
            <td>{r.folder}</td>
            <td>
              <Status>{r.type}</Status>
            </td>
            <td>{r.size}</td>
            <td>
              <Button
                variant="ghost"
                size="icon"
                title="Télécharger"
                aria-label={`Télécharger ${r.name}`}
                onClick={() =>
                  downloadReport(r.name, [
                    r.folder,
                    "Document pedagogique de demonstration",
                    "Exercices et notions du cours",
                  ])
                }
              >
                <Download />
              </Button>
            </td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty />}
      <ModalForm
        title="Ajouter une ressource"
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={(e) => {
          e.preventDefault();
          s.setResources((p) => [
            ...p,
            { name, folder: category, type: "PDF", size: "Fichier local" },
          ]);
          setOpen(false);
          toast.success("Ressource ajoutée");
        }}
      >
        <Field label="Document">
          <Input
            type="file"
            required
            accept=".pdf"
            onChange={(e) => setName(e.target.files?.[0]?.name ?? "")}
          />
        </Field>
        <Field label="Dossier">
          <Select
            label="Dossier"
            value={category}
            onChange={setCategory}
            options={s.organisations.matieres}
          />
        </Field>
      </ModalForm>
    </>
  );
}
export function Settings() {
  const s = useEduTek();
  const { i18n } = useTranslation();
  const [name, setName] = useState(s.profile.name);
  const [email, setEmail] = useState(s.profile.email);
  const [notifications, setNotifications] = useState(s.profile.notifications);
  return (
    <>
      <PageTitle title="Paramètres" subtitle="Votre profil et vos préférences." />
      <form
        className="max-w-xl space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          s.setProfile({ name, email, notifications });
          toast.success("Préférences enregistrées");
        }}
      >
        <h2 className="border-b pb-3 text-lg font-semibold">Profil</h2>
        <Field label="Nom complet">
          <Input required value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Adresse email">
          <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <h2 className="border-b pb-3 pt-3 text-lg font-semibold">Préférences</h2>
        <Field label="Langue de navigation">
          <Select
            label="Langue"
            value={i18n.language === "ar" ? "العربية" : "Français"}
            onChange={(v) => i18n.changeLanguage(v === "العربية" ? "ar" : "fr")}
            options={["Français", "العربية"]}
          />
        </Field>
        <div className="flex items-center justify-between">
          <label htmlFor="notifications" className="text-sm">
            Notifications pédagogiques
          </label>
          <Switch id="notifications" checked={notifications} onCheckedChange={setNotifications} />
        </div>
        <Button type="submit">
          <Save />
          Enregistrer
        </Button>
      </form>
    </>
  );
}
