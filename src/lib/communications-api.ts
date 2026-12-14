import { api } from "@/lib/api";
import type { Announcement, MessageContact, MessageItem } from "@/features/edutek/store";

type ApiAnnouncement = {
  id: string;
  titre: string;
  contenu: string;
  groupe: string;
  date: string;
  pieceJointe: string | null;
  cible: "TOUS" | "ENSEIGNANTS" | "ETUDIANTS" | "CLASSE";
  classeId: number | null;
  auteurId: number;
};

type ApiMessage = {
  id: string;
  expediteurId: number;
  expediteur: string;
  destinataireId: number;
  destinataire: string;
  contenu: string;
  date: string;
  lu: boolean;
};

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const { annonces } = await api<{ annonces: ApiAnnouncement[] }>("/api/annonces");
  return annonces.map((item) => ({
    id: item.id,
    title: item.titre,
    body: item.contenu,
    group: item.groupe,
    date: item.date,
    ...(item.pieceJointe ? { attachment: item.pieceJointe } : {}),
    target: item.cible,
    classId: item.classeId,
    authorId: String(item.auteurId),
  }));
}

export async function createAnnouncement(input: {
  titre: string;
  contenu: string;
  cible: ApiAnnouncement["cible"];
  classeId?: number;
  pieceJointe?: string;
}): Promise<Announcement> {
  const { annonce } = await api<{ annonce: ApiAnnouncement }>("/api/annonces", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return {
    id: annonce.id,
    title: annonce.titre,
    body: annonce.contenu,
    group: annonce.groupe,
    date: annonce.date,
    ...(annonce.pieceJointe ? { attachment: annonce.pieceJointe } : {}),
    target: annonce.cible,
    classId: annonce.classeId,
    authorId: String(annonce.auteurId),
  };
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await api(`/api/annonces/${id}`, { method: "DELETE" });
}

export async function fetchMessageContacts(): Promise<MessageContact[]> {
  const { contacts } = await api<{
    contacts: { id: number; nom: string; prenom: string; role: string }[];
  }>("/api/messages/contacts");
  return contacts.map((contact) => ({
    id: String(contact.id),
    name: `${contact.prenom} ${contact.nom}`,
    role:
      contact.role === "ROLE_ADMIN"
        ? "admin"
        : contact.role === "ROLE_ENSEIGNANT"
          ? "enseignant"
          : "etudiant",
  }));
}

export async function fetchMessages(userId: string): Promise<Record<string, MessageItem[]>> {
  const { messages } = await api<{ messages: ApiMessage[] }>("/api/messages");
  const threads: Record<string, MessageItem[]> = {};
  for (const message of messages) {
    const mine = String(message.expediteurId) === userId;
    const contactId = String(mine ? message.destinataireId : message.expediteurId);
    threads[contactId] ??= [];
    threads[contactId].push({
      id: message.id,
      text: message.contenu,
      mine,
      date: message.date,
      read: message.lu,
    });
  }
  return threads;
}

export async function sendMessage(destinataireId: number, contenu: string): Promise<MessageItem> {
  const { message } = await api<{ message: ApiMessage }>("/api/messages", {
    method: "POST",
    body: JSON.stringify({ destinataireId, contenu }),
  });
  return { id: message.id, text: message.contenu, mine: true, date: message.date, read: false };
}

export async function markMessageRead(id: string): Promise<void> {
  await api(`/api/messages/${id}/lu`, { method: "PATCH" });
}
