<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Annonce;
use App\Entity\Classe;
use App\Entity\Cours;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Message;
use App\Entity\Utilisateur;
use App\Enum\CibleAnnonce;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api', format: 'json')]
class CommunicationController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('/annonces', name: 'annonces_list', methods: ['GET'])]
    public function announcements(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $annonces = $this->em->getRepository(Annonce::class)->findBy([], ['datePublication' => 'DESC']);
        $visible = array_filter($annonces, fn (Annonce $annonce) => $this->annonceVisible($annonce, $user));

        return $this->json(['annonces' => array_map(fn (Annonce $a) => $this->serializeAnnonce($a) + ['lu' => $a->estLuePar($user)], array_values($visible))]);
    }

    #[Route('/annonces', name: 'annonces_create', methods: ['POST'])]
    public function createAnnouncement(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant && !$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux enseignants et administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }
        $title = isset($data['titre']) && is_string($data['titre']) ? trim($data['titre']) : '';
        $content = isset($data['contenu']) && is_string($data['contenu']) ? trim($data['contenu']) : '';
        $target = isset($data['cible']) && is_string($data['cible']) ? CibleAnnonce::tryFrom($data['cible']) : null;
        if ($title === '' || mb_strlen($title) > 200 || $content === '' || !$target) {
            return $this->json(['error' => 'Titre, contenu et destinataires valides requis.'], Response::HTTP_BAD_REQUEST);
        }

        $classe = null;
        if ($target === CibleAnnonce::CLASSE) {
            $classId = filter_var($data['classeId'] ?? null, FILTER_VALIDATE_INT);
            $classe = $classId === false ? null : $this->em->getRepository(Classe::class)->find($classId);
            if (!$classe) {
                return $this->json(['error' => 'Une classe valide est requise pour cette annonce.'], Response::HTTP_BAD_REQUEST);
            }
        }

        $annonce = (new Annonce())
            ->setAuteur($user)
            ->setTitre($title)
            ->setContenu($content)
            ->setCible($target)
            ->setClasse($classe);
        $this->em->persist($annonce);
        $this->em->flush();

        return $this->json(['annonce' => $this->serializeAnnonce($annonce)], Response::HTTP_CREATED);
    }

    #[Route('/annonces/{id}/lu', methods: ['PATCH'])]
    public function markAnnouncementRead(string $id, #[CurrentUser] Utilisateur $user): JsonResponse
    {
        $annonce = $this->em->getRepository(Annonce::class)->find($id);
        if (!$annonce || !$this->annonceVisible($annonce, $user)) {
            return $this->json(['error' => 'Annonce introuvable.'], Response::HTTP_NOT_FOUND);
        }
        $annonce->marquerLue($user);
        $this->em->flush();
        return $this->json(['lu' => true]);
    }

    #[Route('/annonces/{id}', name: 'annonces_delete', methods: ['DELETE'])]
    public function deleteAnnouncement(string $id, #[CurrentUser] Utilisateur $user): JsonResponse
    {
        $annonce = $this->em->getRepository(Annonce::class)->find($id);
        if (!$annonce) {
            return $this->json(['error' => 'Annonce introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if (!$user instanceof Administrateur && $annonce->getAuteur()->getId() !== $user->getId()) {
            return $this->json(['error' => 'Vous ne pouvez supprimer que vos propres annonces.'], Response::HTTP_FORBIDDEN);
        }

        $this->em->remove($annonce);
        $this->em->flush();

        return $this->json(['message' => 'Annonce supprimée.']);
    }

    #[Route('/messages/contacts', name: 'messages_contacts', methods: ['GET'])]
    public function contacts(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $contacts = $this->em->getRepository(Utilisateur::class)->createQueryBuilder('u')
            ->where('u.actif = true')
            ->andWhere('u.deletedAt IS NULL')
            ->andWhere('u.id != :id')
            ->setParameter('id', $user->getId())
            ->orderBy('u.nom', 'ASC')
            ->getQuery()
            ->getResult();

        if ($user instanceof Etudiant) {
            $contacts = array_filter($contacts, static fn (Utilisateur $contact) =>
                $contact instanceof Enseignant || $contact instanceof Administrateur
            );
        } elseif ($user instanceof Enseignant) {
            $contacts = array_filter($contacts, static fn (Utilisateur $contact) =>
                $contact instanceof Etudiant || $contact instanceof Administrateur
            );
        }

        return $this->json([
            'contacts' => array_map(static fn (Utilisateur $contact) => [
                'id' => $contact->getId(),
                'nom' => $contact->getNom(),
                'prenom' => $contact->getPrenom(),
                'role' => $contact->getRoles()[0],
            ], array_values($contacts)),
        ]);
    }

    #[Route('/messages', name: 'messages_list', methods: ['GET'])]
    public function messages(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $messages = $this->em->getRepository(Message::class)->createQueryBuilder('m')
            ->join('m.expediteur', 'e')->addSelect('e')
            ->join('m.destinataire', 'd')->addSelect('d')
            ->where('m.expediteur = :user OR m.destinataire = :user')
            ->setParameter('user', $user)
            ->orderBy('m.horodatage', 'ASC')
            ->getQuery()
            ->getResult();

        return $this->json([
            'messages' => array_map(fn (Message $message) => [
                'id' => $message->getId(),
                'expediteurId' => $message->getExpediteur()->getId(),
                'expediteur' => $this->nomUtilisateur($message->getExpediteur()),
                'destinataireId' => $message->getDestinataire()->getId(),
                'destinataire' => $this->nomUtilisateur($message->getDestinataire()),
                'contenu' => $message->getContenu(),
                'date' => $message->getHorodatage()->format(DATE_ATOM),
                'lu' => $message->isLu(),
            ], $messages),
        ]);
    }

    #[Route('/messages', name: 'messages_create', methods: ['POST'])]
    public function createMessage(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $data = json_decode($request->getContent(), true);
        $recipientId = is_array($data) ? filter_var($data['destinataireId'] ?? null, FILTER_VALIDATE_INT) : false;
        $content = is_array($data) && is_string($data['contenu'] ?? null) ? trim($data['contenu']) : '';
        $recipient = $recipientId === false ? null : $this->em->getRepository(Utilisateur::class)->find($recipientId);
        if ($content === '' || mb_strlen($content) > 10000 || !$recipient) {
            return $this->json(['error' => 'Destinataire et message valides requis.'], Response::HTTP_BAD_REQUEST);
        }
        if ($recipient->getId() === $user->getId() || !$recipient->isActif() || $recipient->getDeletedAt() !== null) {
            return $this->json(['error' => 'Ce destinataire ne peut pas recevoir de message.'], Response::HTTP_BAD_REQUEST);
        }

        $message = (new Message())
            ->setExpediteur($user)
            ->setDestinataire($recipient)
            ->setContenu($content);
        $this->em->persist($message);
        $this->em->flush();

        return $this->json([
            'message' => [
                'id' => $message->getId(),
                'expediteurId' => $user->getId(),
                'expediteur' => $this->nomUtilisateur($user),
                'destinataireId' => $recipient->getId(),
                'destinataire' => $this->nomUtilisateur($recipient),
                'contenu' => $message->getContenu(),
                'date' => $message->getHorodatage()->format(DATE_ATOM),
                'lu' => false,
            ],
        ], Response::HTTP_CREATED);
    }

    #[Route('/messages/{id}/lu', name: 'messages_read', methods: ['PATCH'])]
    public function markMessageRead(string $id, #[CurrentUser] Utilisateur $user): JsonResponse
    {
        $message = $this->em->getRepository(Message::class)->find($id);
        if (!$message) {
            return $this->json(['error' => 'Message introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($message->getDestinataire()->getId() !== $user->getId()) {
            return $this->json(['error' => 'Seul le destinataire peut marquer ce message comme lu.'], Response::HTTP_FORBIDDEN);
        }

        $message->setLu(true);
        $this->em->flush();

        return $this->json(['lu' => true]);
    }

    private function annonceVisible(Annonce $annonce, Utilisateur $user): bool
    {
        if ($user instanceof Administrateur || $annonce->getAuteur()->getId() === $user->getId()) {
            return true;
        }

        return match ($annonce->getCible()) {
            CibleAnnonce::TOUS => true,
            CibleAnnonce::ETUDIANTS => $user instanceof Etudiant,
            CibleAnnonce::ENSEIGNANTS => $user instanceof Enseignant,
            CibleAnnonce::CLASSE => $user instanceof Etudiant
                ? $user->getClasse()?->getId() === $annonce->getClasse()?->getId()
                : $user instanceof Enseignant && $this->enseignantEnseigneDans($user, $annonce->getClasse()),
        };
    }

    private function enseignantEnseigneDans(Enseignant $enseignant, ?Classe $classe): bool
    {
        if (!$classe) {
            return false;
        }

        return $this->em->getRepository(Cours::class)->findOneBy([
            'enseignant' => $enseignant,
            'classe' => $classe,
        ]) !== null;
    }

    private function serializeAnnonce(Annonce $annonce): array
    {
        $target = match ($annonce->getCible()) {
            CibleAnnonce::TOUS => 'Tous',
            CibleAnnonce::ETUDIANTS => 'Étudiants',
            CibleAnnonce::ENSEIGNANTS => 'Enseignants',
            CibleAnnonce::CLASSE => $annonce->getClasse()?->getNom() ?? 'Classe',
        };

        return [
            'id' => $annonce->getId(),
            'titre' => $annonce->getTitre(),
            'contenu' => $annonce->getContenu(),
            'groupe' => $target,
            'cible' => $annonce->getCible()->value,
            'classeId' => $annonce->getClasse()?->getId(),
            'date' => $annonce->getDatePublication()->format(DATE_ATOM),
            'pieceJointe' => $annonce->getPieceJointe(),
            'auteur' => $this->nomUtilisateur($annonce->getAuteur()),
            'auteurId' => $annonce->getAuteur()->getId(),
        ];
    }

    private function nomUtilisateur(Utilisateur $user): string
    {
        return trim($user->getPrenom() . ' ' . $user->getNom());
    }
}
