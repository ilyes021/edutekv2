<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\DemandeCertification;
use App\Entity\Etudiant;
use App\Entity\Utilisateur;
use App\Enum\StatutDemande;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/certifications', format: 'json')]
class CertificationController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    // ── GET /api/certifications ────────────────────────────────────────────────

    #[Route('', name: 'certif_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(DemandeCertification::class);

        $demandes = $user instanceof Administrateur
            ? $repo->findBy([], ['dateDemande' => 'DESC'])
            : ($user instanceof Etudiant
                ? $repo->findBy(['etudiant' => $user], ['dateDemande' => 'DESC'])
                : []);

        return $this->json([
            'certifications' => array_map([$this, 'serialize'], $demandes),
        ]);
    }

    // ── POST /api/certifications ───────────────────────────────────────────────

    #[Route('', name: 'certif_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Etudiant) {
            return $this->json(['error' => 'Seuls les étudiants peuvent postuler.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);

        if (empty($data['nomCertification'])) {
            return $this->json(['error' => 'nomCertification est requis.'], Response::HTTP_BAD_REQUEST);
        }

        $demande = new DemandeCertification();
        $demande->setEtudiant($user);
        $demande->setNomCertification($data['nomCertification']);
        $demande->setMotivation($data['motivation'] ?? null);

        $this->em->persist($demande);
        $this->em->flush();

        return $this->json(
            ['message' => 'Demande de certification soumise.', 'certification' => $this->serialize($demande)],
            Response::HTTP_CREATED
        );
    }

    // ── PATCH /api/certifications/{id} ─────────────────────────────────────────

    #[Route('/{id}', name: 'certif_update', methods: ['PATCH'])]
    public function update(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $demande = $this->em->getRepository(DemandeCertification::class)->find($id);
        if (!$demande) {
            return $this->json(['error' => 'Certification introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $data = json_decode($request->getContent(), true);

        if (isset($data['statut'])) {
            $statut = StatutDemande::tryFrom($data['statut']);
            if (!$statut) {
                return $this->json(['error' => 'Statut invalide.'], Response::HTTP_BAD_REQUEST);
            }
            match ($statut) {
                StatutDemande::EN_COURS => $demande->mettreEnCours(),
                StatutDemande::VALIDEE => $demande->valider(),
                StatutDemande::REFUSEE => $demande->refuser(),
                default => null,
            };
        }

        if (isset($data['processus']))  $demande->setProcessus($data['processus']);
        if (isset($data['salle']))      $demande->setSalle($data['salle']);

        if (isset($data['dateExamen'])) {
            try {
                $demande->setDateExamen(new \DateTimeImmutable($data['dateExamen']));
            } catch (\Exception) {
                return $this->json(['error' => 'Format dateExamen invalide. Utiliser: Y-m-d H:i'], Response::HTTP_BAD_REQUEST);
            }
        }

        $this->em->flush();

        return $this->json(['message' => 'Certification mise à jour.', 'certification' => $this->serialize($demande)]);
    }

    // ── Serializer ─────────────────────────────────────────────────────────────

    private function serialize(DemandeCertification $d): array
    {
        return [
            'id'               => $d->getId(),
            'nomCertification' => $d->getNomCertification(),
            'motivation'       => $d->getMotivation(),
            'statut'           => $d->getStatut()->value,
            'processus'        => $d->getProcessus(),
            'dateExamen'       => $d->getDateExamen()?->format('Y-m-d H:i'),
            'salle'            => $d->getSalle(),
            'dateDemande'      => $d->getDateDemande()->format('Y-m-d H:i:s'),
            'etudiant'         => [
                'id'     => $d->getEtudiant()->getId(),
                'nom'    => $d->getEtudiant()->getNom(),
                'prenom' => $d->getEtudiant()->getPrenom(),
            ],
        ];
    }
}
