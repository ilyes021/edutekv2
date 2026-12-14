<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\DemandeDocument;
use App\Entity\Etudiant;
use App\Entity\Utilisateur;
use App\Enum\StatutDemande;
use App\Enum\TypeDocument;
use App\Enum\Langue;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/scolarite', format: 'json')]
class ScolariteController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    // ── GET /api/scolarite/demandes ────────────────────────────────────────────

    #[Route('/demandes', name: 'scolarite_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $repo = $this->em->getRepository(DemandeDocument::class);

        if ($user instanceof Administrateur) {
            // Admin sees all, with optional filters
            $qb = $repo->createQueryBuilder('d')
                ->leftJoin('d.etudiant', 'e')
                ->addSelect('e');

            if ($statut = $request->query->get('statut')) {
                $qb->andWhere('d.statut = :statut')
                   ->setParameter('statut', $statut);
            }
            if ($type = $request->query->get('type')) {
                $qb->andWhere('d.type = :type')
                   ->setParameter('type', $type);
            }

            $demandes = $qb->orderBy('d.dateDemande', 'DESC')->getQuery()->getResult();
        } elseif ($user instanceof Etudiant) {
            $demandes = $repo->findBy(
                ['etudiant' => $user],
                ['dateDemande' => 'DESC']
            );
        } else {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json([
            'demandes' => array_map([$this, 'serializeDemande'], $demandes),
        ]);
    }

    // ── POST /api/scolarite/demandes ───────────────────────────────────────────

    #[Route('/demandes', name: 'scolarite_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Etudiant) {
            return $this->json(['error' => 'Seuls les étudiants peuvent faire une demande.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);

        // Validate typeDocument
        $typeStr = $data['typeDocument'] ?? null;
        $type    = TypeDocument::tryFrom($typeStr ?? '');
        if (!$type) {
            return $this->json([
                'error'  => 'Type de document invalide.',
                'valeurs' => array_column(TypeDocument::cases(), 'value'),
            ], Response::HTTP_BAD_REQUEST);
        }

        // Validate langue
        $langueStr = $data['langue'] ?? 'FR';
        $langue    = Langue::tryFrom($langueStr);
        if (!$langue) {
            return $this->json(['error' => 'Langue invalide. Valeurs: FR, EN, AR.'], Response::HTTP_BAD_REQUEST);
        }

        $demande = new DemandeDocument();
        $demande->setEtudiant($user);
        $demande->setType($type);
        $demande->setLangue($langue);
        $demande->setMotif($data['motif'] ?? null);
        $demande->setNombreCopies(max(1, (int)($data['nombreCopies'] ?? 1)));

        $this->em->persist($demande);
        $this->em->flush();

        return $this->json(
            ['message' => 'Demande créée.', 'demande' => $this->serializeDemande($demande)],
            Response::HTTP_CREATED
        );
    }

    // ── PATCH /api/scolarite/demandes/{id}/status ──────────────────────────────

    #[Route('/demandes/{id}/status', name: 'scolarite_status', methods: ['PATCH'])]
    public function updateStatus(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $demande = $this->em->getRepository(DemandeDocument::class)->find($id);
        if (!$demande) {
            return $this->json(['error' => 'Demande introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $data   = json_decode($request->getContent(), true);
        $statut = StatutDemande::tryFrom($data['statut'] ?? '');
        if (!$statut) {
            return $this->json([
                'error'  => 'Statut invalide.',
                'valeurs' => array_column(StatutDemande::cases(), 'value'),
            ], Response::HTTP_BAD_REQUEST);
        }

        match ($statut) {
            StatutDemande::EN_COURS => $demande->mettreEnCours(),
            StatutDemande::VALIDEE => $demande->valider(),
            StatutDemande::REFUSEE => $demande->refuser(),
            default => $demande->soumettre(),
        };
        $demande->setReponseScolarite($data['reponse'] ?? null);

        $this->em->flush();

        return $this->json(['message' => 'Statut mis à jour.', 'demande' => $this->serializeDemande($demande)]);
    }

    // ── Serializer ─────────────────────────────────────────────────────────────

    private function serializeDemande(DemandeDocument $d): array
    {
        return [
            'id'               => $d->getId(),
            'type'             => $d->getType()->value,
            'langue'           => $d->getLangue()->value,
            'statut'           => $d->getStatut()->value,
            'motif'            => $d->getMotif(),
            'nombreCopies'     => $d->getNombreCopies(),
            'reponseScolarite' => $d->getReponseScolarite(),
            'dateDemande'      => $d->getDateDemande()->format('Y-m-d H:i:s'),
            'dateTraitement'   => $d->getDateTraitement()?->format('Y-m-d H:i:s'),
            'etudiant'         => [
                'id'     => $d->getEtudiant()->getId(),
                'nom'    => $d->getEtudiant()->getNom(),
                'prenom' => $d->getEtudiant()->getPrenom(),
                'email'  => $d->getEtudiant()->getEmail(),
            ],
        ];
    }
}
