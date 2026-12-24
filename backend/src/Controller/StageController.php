<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\RapportStage;
use App\Entity\Soutenance;
use App\Entity\Stage;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/stages', format: 'json')]
class StageController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    // ── GET /api/stages ────────────────────────────────────────────────────────

    #[Route('', name: 'stage_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Stage::class);

        $stages = match (true) {
            $user instanceof Administrateur => $repo->findBy([], ['dateDebut' => 'DESC']),
            $user instanceof Etudiant       => $repo->findBy(['etudiant' => $user], ['dateDebut' => 'DESC']),
            $user instanceof Enseignant     => $repo->findBy(['enseignant' => $user], ['dateDebut' => 'DESC']),
            default                         => [],
        };

        return $this->json(['stages' => array_map([$this, 'serializeStage'], $stages)]);
    }

    // ── POST /api/stages ───────────────────────────────────────────────────────

    #[Route('', name: 'stage_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Etudiant) {
            return $this->json(['error' => 'Seuls les étudiants peuvent déclarer un stage.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        foreach (['entreprise', 'sujet', 'dateDebut', 'dateFin'] as $required) {
            if (!isset($data[$required]) || !is_string($data[$required]) || trim($data[$required]) === '') {
                return $this->json(['error' => "Champ requis: {$required}"], Response::HTTP_BAD_REQUEST);
            }
        }

        $enseignantId = filter_var($data['enseignantEncadrantId'] ?? null, FILTER_VALIDATE_INT);
        if ($enseignantId === false || $enseignantId === null || $enseignantId < 1) {
            return $this->json(['error' => 'Un encadrant valide est requis.'], Response::HTTP_BAD_REQUEST);
        }

        $encadrant = $this->em->getRepository(Enseignant::class)->find($enseignantId);
        if (!$encadrant) {
            return $this->json(['error' => 'Encadrant introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $email = $data['email'] ?? null;
        if ($email !== null && (
            !is_string($email)
            || strlen($email) > 150
            || ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false)
        )) {
            return $this->json(['error' => 'Adresse e-mail invalide.'], Response::HTTP_BAD_REQUEST);
        }

        try {
            $dateDebut = new \DateTimeImmutable($data['dateDebut']);
            $dateFin = new \DateTimeImmutable($data['dateFin']);
        } catch (\Exception) {
            return $this->json(['error' => 'Format de date invalide. Utiliser: Y-m-d'], Response::HTTP_BAD_REQUEST);
        }

        if ($dateFin < $dateDebut) {
            return $this->json(['error' => 'La date de fin doit être postérieure à la date de début.'], Response::HTTP_BAD_REQUEST);
        }

        $stage = new Stage();
        $stage->setEtudiant($user);
        $stage->setEnseignant($encadrant);
        $stage->setEntreprise(trim($data['entreprise']));
        $stage->setEmail($email === '' ? null : $email);
        $stage->setSujet(trim($data['sujet']));
        $stage->setDateDebut($dateDebut);
        $stage->setDateFin($dateFin);

        $this->em->persist($stage);
        $this->em->flush();

        return $this->json(
            ['message' => 'Stage déclaré.', 'stage' => $this->serializeStage($stage)],
            Response::HTTP_CREATED
        );
    }

    // ── POST /api/stages/{id}/rapport ──────────────────────────────────────────

    #[Route('/{id}/rapport', name: 'stage_rapport', methods: ['POST'])]
    public function rapport(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $stage = $this->em->getRepository(Stage::class)->find($id);
        if (!$stage) {
            return $this->json(['error' => 'Stage introuvable.'], Response::HTTP_NOT_FOUND);
        }

        if (!$user instanceof Etudiant || $stage->getEtudiant() !== $user) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        if (!isset($data['fichier']) || !is_string($data['fichier']) || trim($data['fichier']) === '') {
            return $this->json(['error' => 'Le chemin du fichier est requis.'], Response::HTTP_BAD_REQUEST);
        }
        if (iconv_strlen($data['fichier'], 'UTF-8') > 255) {
            return $this->json(['error' => 'Le chemin du fichier est trop long.'], Response::HTTP_BAD_REQUEST);
        }

        $rapport = $stage->getRapportStage();
        if (!$rapport) {
            $rapport = new RapportStage();
            $stage->setRapportStage($rapport);
            $this->em->persist($rapport);
        }
        $rapport->setFichier(trim($data['fichier']));
        $rapport->soumettreRapport();

        $this->em->flush();

        return $this->json(['message' => 'Rapport soumis.', 'rapport' => $this->serializeRapport($rapport)]);
    }

    // ── POST /api/stages/{id}/soutenance ───────────────────────────────────────

    #[Route('/{id}/soutenance', name: 'stage_soutenance', methods: ['POST'])]
    public function soutenance(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur && !$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants et administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $stage = $this->em->getRepository(Stage::class)->find($id);
        if (!$stage) {
            return $this->json(['error' => 'Stage introuvable.'], Response::HTTP_NOT_FOUND);
        }

        if ($user instanceof Enseignant && $stage->getEnseignant() !== $user) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        if (!isset($data['date']) || !is_string($data['date']) || trim($data['date']) === '') {
            return $this->json(['error' => 'La date de soutenance est requise.'], Response::HTTP_BAD_REQUEST);
        }
        if (!isset($data['salle']) || !is_string($data['salle']) || trim($data['salle']) === '') {
            return $this->json(['error' => 'La salle de soutenance est requise.'], Response::HTTP_BAD_REQUEST);
        }
        if (isset($data['jury']) && !is_string($data['jury'])) {
            return $this->json(['error' => 'Le jury doit être une chaîne de caractères.'], Response::HTTP_BAD_REQUEST);
        }

        try {
            $date = new \DateTimeImmutable($data['date']);
        } catch (\Exception) {
            return $this->json(['error' => 'Format de date invalide.'], Response::HTTP_BAD_REQUEST);
        }
        $soutenance = $stage->getSoutenance();
        $isNew = $soutenance === null;
        $soutenance ??= new Soutenance();
        $soutenance->planifier($date, trim($data['salle']));
        $soutenance->setJury($data['jury'] ?? null);
        if (array_key_exists('noteSur20', $data) && $data['noteSur20'] !== null && $data['noteSur20'] !== '') {
            if (!is_numeric($data['noteSur20'])) {
                return $this->json(['error' => 'La note doit être un nombre entre 0 et 20.'], Response::HTTP_BAD_REQUEST);
            }
            try {
                $soutenance->saisirNote((float) $data['noteSur20']);
            } catch (\InvalidArgumentException $exception) {
                return $this->json(['error' => $exception->getMessage()], Response::HTTP_BAD_REQUEST);
            }
        }
        $stage->setSoutenance($soutenance);
        if ($isNew) {
            $this->em->persist($soutenance);
        }

        $this->em->flush();

        return $this->json(['message' => 'Soutenance planifiée.', 'soutenance' => $this->serializeSoutenance($soutenance)]);
    }

    #[Route('/{id}/rapport', name: 'stage_rapport_review', methods: ['PATCH'])]
    public function review(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $stage = $this->em->getRepository(Stage::class)->find($id);
        $rapport = $stage?->getRapportStage();
        if (!$rapport) {
            return $this->json(['error' => 'Rapport introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if (!$user instanceof Enseignant || $stage->getEnseignant() !== $user) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }
        $data = json_decode($request->getContent(), true);
        ($data['valide'] ?? false) === true ? $rapport->valider() : $rapport->demanderCorrection();
        $rapport->setFeedback(trim((string) ($data['feedback'] ?? '')));
        $this->em->flush();

        return $this->json(['rapport' => $this->serializeRapport($rapport)]);
    }

    // ── Serializers ────────────────────────────────────────────────────────────

    private function serializeStage(Stage $s): array
    {
        return [
            'id'                  => $s->getId(),
            'entreprise'          => $s->getEntreprise(),
            'email'               => $s->getEmail(),
            'sujet'               => $s->getSujet(),
            'dateDebut'           => $s->getDateDebut()?->format('Y-m-d'),
            'dateFin'             => $s->getDateFin()?->format('Y-m-d'),
            'etudiant'            => [
                'id'     => $s->getEtudiant()->getId(),
                'nom'    => $s->getEtudiant()->getNom(),
                'prenom' => $s->getEtudiant()->getPrenom(),
            ],
            'enseignantEncadrant' => $s->getEnseignant() ? [
                'id'     => $s->getEnseignant()->getId(),
                'nom'    => $s->getEnseignant()->getNom(),
                'prenom' => $s->getEnseignant()->getPrenom(),
            ] : null,
            'rapport'             => $s->getRapportStage() ? $this->serializeRapport($s->getRapportStage()) : null,
            'soutenance'          => $s->getSoutenance() ? $this->serializeSoutenance($s->getSoutenance()) : null,
        ];
    }

    private function serializeRapport(RapportStage $r): array
    {
        return [
            'id'        => $r->getId(),
            'fichier'   => $r->getFichier(),
            'statut'    => $r->getStatut()->value,
            'dateDepot' => $r->getDateDepot()->format('Y-m-d H:i:s'),
            'feedback'  => $r->getFeedback(),
        ];
    }

    private function serializeSoutenance(Soutenance $s): array
    {
        return [
            'id'        => $s->getId(),
            'date'      => $s->getDate()?->format('Y-m-d H:i'),
            'salle'     => $s->getSalle(),
            'noteSur20' => $s->getNoteSur20(),
            'jury'      => $s->getJury(),
        ];
    }
}
