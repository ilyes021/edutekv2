import { api } from "@/lib/api";
import type {
  Announcement,
  MessageContact,
  MessageItem,
} from "@/features/edutek/store";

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
  lu: boolean;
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

function mapAnnouncement(item: ApiAnnouncement): Announcement {
  return {
    id: String(item.id),
    title: item.titre,
    body: item.contenu,
    group: item.groupe,
    date: item.date,
    ...(item.pieceJointe ? { attachment: item.pieceJointe } : {}),
    target: item.cible,
    classId: item.classeId,
    authorId: String(item.auteurId),
    read: item.lu,
  };
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  const response = await api<{ annonces?: ApiAnnouncement[] } | null>(
    "/api/annonces",
  );

  return (response?.annonces ?? [])
    .map(mapAnnouncement)
    .sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
}

export async function createAnnouncement(input: {
  titre: string;
  contenu: string;
  cible: ApiAnnouncement["cible"];
  classeId?: number;
  pieceJointe?: string;
}): Promise<Announcement> {
  const response = await api<{ annonce: ApiAnnouncement }>("/api/annonces", {
    method: "POST",
    body: JSON.stringify(input),
  });

  return mapAnnouncement(response.annonce);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await api(`/api/annonces/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function markAnnouncementRead(id: string): Promise<void> {
  await api(`/api/annonces/${encodeURIComponent(id)}/lu`, { method: "PATCH" });
}

export async function fetchMessageContacts(): Promise<MessageContact[]> {
  const response = await api<{
    contacts?: {
      id: number;
      nom: string;
      prenom: string;
      role: string;
    }[];
  } | null>("/api/messages/contacts");

  return (response?.contacts ?? []).map((contact) => ({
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

export async function fetchMessages(
  userId: string,
): Promise<Record<string, MessageItem[]>> {
  const response = await api<{ messages?: ApiMessage[] } | null>(
    "/api/messages",
  );

  const currentUserId = String(userId);
  const threads: Record<string, MessageItem[]> = {};

  for (const message of response?.messages ?? []) {
    const senderId = String(message.expediteurId);
    const receiverId = String(message.destinataireId);
    const mine = senderId === currentUserId;
    const contactId = mine ? receiverId : senderId;

    if (!threads[contactId]) {
      threads[contactId] = [];
    }

    threads[contactId].push({
      id: String(message.id),
      text: message.contenu,
      mine,
      date: message.date,
      read: Boolean(message.lu),
    });
  }

  for (const contactId of Object.keys(threads)) {
    threads[contactId].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }

  return threads;
}

export async function sendMessage(
  destinataireId: number,
  contenu: string,
): Promise<MessageItem> {
  const response = await api<{ message: ApiMessage }>("/api/messages", {
    method: "POST",
    body: JSON.stringify({
      destinataireId,
      contenu: contenu.trim(),
    }),
  });

  const message = response.message;

  return {
    id: String(message.id),
    text: message.contenu,
    mine: true,
    date: message.date,
    read: Boolean(message.lu),
  };
}

export async function markMessageRead(id: string): Promise<void> {
  await api(`/api/messages/${encodeURIComponent(id)}/lu`, {
    method: "PATCH",
  });
}