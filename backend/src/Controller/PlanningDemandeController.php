<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Classe;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Matiere;
use App\Entity\Seance;
use App\Entity\Utilisateur;
use App\Enum\JourSemaine;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/planning', format: 'json')]
class PlanningDemandeController extends AbstractController
{
    /** 0 = lundi … 6 = dimanche */
    private const DAY_ALIASES = [
        'lundi' => 0, 'monday' => 0, 'mon' => 0,
        'mardi' => 1, 'tuesday' => 1, 'tue' => 1,
        'mercredi' => 2, 'wednesday' => 2, 'wed' => 2,
        'jeudi' => 3, 'thursday' => 3, 'thu' => 3,
        'vendredi' => 4, 'friday' => 4, 'fri' => 4,
        'samedi' => 5, 'saturday' => 5, 'sat' => 5,
        'dimanche' => 6, 'sunday' => 6, 'sun' => 6,
    ];

    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('', name: 'planning_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Seance::class);

        if ($user instanceof Administrateur) {
            $seances = $repo->findAll();
        } elseif ($user instanceof Enseignant) {
            $seances = $repo->findBy(['enseignant' => $user]);
        } elseif ($user instanceof Etudiant) {
            $classe = method_exists($user, 'getClasse') ? $user->getClasse() : null;
            $seances = $classe ? $repo->findBy(['classe' => $classe]) : [];
        } else {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        $items = array_map(fn (Seance $s) => $this->serialize($s), $seances);
        usort($items, fn ($a, $b) => [$a['dayIndex'], $a['debut']] <=> [$b['dayIndex'], $b['debut']]);

        return $this->json(['creneaux' => $items]);
    }

    #[Route('/options', name: 'planning_options', methods: ['GET'])]
    public function options(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé à l’administration.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json([
            'matieres' => array_map(
                fn (Matiere $m) => ['id' => (string) $m->getId(), 'nom' => $m->getIntitule()],
                $this->em->getRepository(Matiere::class)->findAll(),
            ),
            'classes' => array_map(
                fn (Classe $c) => ['id' => (string) $c->getId(), 'nom' => $c->getNom()],
                $this->em->getRepository(Classe::class)->findAll(),
            ),
            'enseignants' => array_map(
                fn (Enseignant $e) => [
                    'id'  => (string) $e->getId(),
                    'nom' => trim($e->getPrenom() . ' ' . $e->getNom()),
                ],
                $this->em->getRepository(Enseignant::class)->findAll(),
            ),
        ]);
    }

    #[Route('', name: 'planning_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé à l’administration.'], Response::HTTP_FORBIDDEN);
        }

        $seance = new Seance();
        $error = $this->fill($seance, json_decode($request->getContent(), true) ?? []);
        if ($error) {
            return $error;
        }

        $this->em->persist($seance);
        $this->em->flush();

        return $this->json(['creneau' => $this->serialize($seance)], Response::HTTP_CREATED);
    }

    #[Route('/{id}', name: 'planning_update', methods: ['PUT'])]
    public function update(#[CurrentUser] Utilisateur $user, string $id, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé à l’administration.'], Response::HTTP_FORBIDDEN);
        }

        $seance = $this->em->getRepository(Seance::class)->find($id);
        if (!$seance) {
            return $this->json(['error' => 'Créneau introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $error = $this->fill($seance, json_decode($request->getContent(), true) ?? []);
        if ($error) {
            return $error;
        }

        $this->em->flush();

        return $this->json(['creneau' => $this->serialize($seance)]);
    }

    #[Route('/{id}', name: 'planning_delete', methods: ['DELETE'])]
    public function delete(#[CurrentUser] Utilisateur $user, string $id): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé à l’administration.'], Response::HTTP_FORBIDDEN);
        }

        $seance = $this->em->getRepository(Seance::class)->find($id);
        if (!$seance) {
            return $this->json(['error' => 'Créneau introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $this->em->remove($seance);
        $this->em->flush();

        return $this->json(['message' => 'Créneau supprimé.']);
    }

    /** Remplit la séance depuis le JSON. Retourne une réponse d'erreur, ou null si tout est valide. */
    private function fill(Seance $seance, array $data): ?JsonResponse
    {
        $matiere    = $this->em->getRepository(Matiere::class)->find($data['matiereId'] ?? '');
        $classe     = $this->em->getRepository(Classe::class)->find($data['classeId'] ?? '');
        $enseignant = $this->em->getRepository(Enseignant::class)->find($data['enseignantId'] ?? '');

        if (!$matiere || !$classe || !$enseignant) {
            return $this->json(['error' => 'Matière, classe et enseignant sont obligatoires.'], Response::HTTP_BAD_REQUEST);
        }

        $jour = $this->resolveJour($data['dayIndex'] ?? null);
        if (!$jour) {
            return $this->json(['error' => 'Jour invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $debut = \DateTime::createFromFormat('H:i', (string) ($data['debut'] ?? ''));
        $fin   = \DateTime::createFromFormat('H:i', (string) ($data['fin'] ?? ''));
        if (!$debut || !$fin) {
            return $this->json(['error' => 'Heures invalides (format HH:MM).'], Response::HTTP_BAD_REQUEST);
        }
        if ($fin <= $debut) {
            return $this->json(['error' => 'L’heure de fin doit être après l’heure de début.'], Response::HTTP_BAD_REQUEST);
        }

        $salle = trim((string) ($data['salle'] ?? ''));
        $salle = $salle === '' ? null : mb_substr($salle, 0, 50);

        $dayIndex = $this->dayIndexOf($jour);
        foreach ($this->em->getRepository(Seance::class)->findAll() as $other) {
            if ($other->getId() === $seance->getId() || $this->dayIndexOf($other->getJour()) !== $dayIndex) {
                continue;
            }
            $oDebut = $other->getHeureDebut()->format('H:i');
            $oFin   = $other->getHeureFin()->format('H:i');
            if (!($oDebut < $fin->format('H:i') && $oFin > $debut->format('H:i'))) {
                continue;
            }
            if ($other->getEnseignant() === $enseignant) {
                return $this->json(['error' => 'Conflit : cet enseignant a déjà un cours sur ce créneau.'], Response::HTTP_CONFLICT);
            }
            if ($other->getClasse() === $classe) {
                return $this->json(['error' => 'Conflit : cette classe a déjà un cours sur ce créneau.'], Response::HTTP_CONFLICT);
            }
            if ($salle !== null && $other->getSalle() !== null
                && mb_strtolower($other->getSalle()) === mb_strtolower($salle)) {
                return $this->json(['error' => 'Conflit : cette salle est déjà occupée sur ce créneau.'], Response::HTTP_CONFLICT);
            }
        }

        $seance->setMatiere($matiere)
            ->setClasse($classe)
            ->setEnseignant($enseignant)
            ->setJour($jour)
            ->setHeureDebut($debut)
            ->setHeureFin($fin)
            ->setSalle($salle);

        return null;
    }

    private function norm(string $value): string
    {
        return strtr(mb_strtolower(trim($value)), ['é' => 'e', 'è' => 'e']);
    }

    /** Indice 0 (lundi) … 6 (dimanche) d'un cas de l'enum, quel que soit son nom ou sa valeur. */
    private function dayIndexOf(JourSemaine $jour): int
    {
        foreach ([$jour->name, (string) $jour->value] as $candidate) {
            $key = $this->norm($candidate);
            if (isset(self::DAY_ALIASES[$key])) {
                return self::DAY_ALIASES[$key];
            }
        }
        return 0;
    }

    private function resolveJour(mixed $dayIndex): ?JourSemaine
    {
        if (!is_numeric($dayIndex) || $dayIndex < 0 || $dayIndex > 6) {
            return null;
        }
        foreach (JourSemaine::cases() as $case) {
            if ($this->dayIndexOf($case) === (int) $dayIndex) {
                return $case;
            }
        }
        return null;
    }

    private function serialize(Seance $s): array
    {
        $e = $s->getEnseignant();

        return [
            'id'           => $s->getId(),
            'dayIndex'     => $this->dayIndexOf($s->getJour()),
            'matiereId'    => (string) $s->getMatiere()->getId(),
            'matiere'      => $s->getMatiere()->getIntitule(),
            'classeId'     => (string) $s->getClasse()->getId(),
            'classe'       => $s->getClasse()->getNom(),
            'enseignantId' => (string) $e->getId(),
            'enseignant'   => trim($e->getPrenom() . ' ' . $e->getNom()),
            'salle'        => $s->getSalle(),
            'debut'        => $s->getHeureDebut()->format('H:i'),
            'fin'          => $s->getHeureFin()->format('H:i'),
        ];
    }
}