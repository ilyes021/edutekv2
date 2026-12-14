<?php

namespace App\Controller;

use App\Entity\Cours;
use App\Entity\Classe;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Matiere;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/cours', format: 'json')]
class CourseController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    // ── GET /api/cours ─────────────────────────────────────────────────────────

    #[Route('', name: 'cours_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $qb = $this->em->getRepository(Cours::class)
            ->createQueryBuilder('c')
            ->leftJoin('c.enseignant', 'e')->addSelect('e')
            ->leftJoin('c.matiere', 'm')->addSelect('m')
            ->leftJoin('c.classe', 'cl')->addSelect('cl');

        if ($user instanceof Etudiant) {
            $qb->andWhere('c.publie = true');
            if ($user->getClasse()) {
                $qb->andWhere('c.classe = :classe')
                   ->setParameter('classe', $user->getClasse());
            }
        }

        // Teachers only see their own courses
        if ($user instanceof Enseignant) {
            $qb->andWhere('c.enseignant = :enseignant')
               ->setParameter('enseignant', $user);
        }

        // Optional filters
        if ($classeId = $request->query->get('classeId')) {
            $qb->andWhere('c.classe = :classeId')->setParameter('classeId', $classeId);
        }
        if ($matiereId = $request->query->get('matiereId')) {
            $qb->andWhere('c.matiere = :matiereId')->setParameter('matiereId', $matiereId);
        }

        $cours = $qb->orderBy('c.dateCreation', 'DESC')->getQuery()->getResult();

        return $this->json([
            'cours' => array_map([$this, 'serializeCoursShort'], $cours),
        ]);
    }

    #[Route('/options', name: 'cours_options', methods: ['GET'])]
    public function options(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $classes = $this->em->getRepository(Classe::class)->findBy([], ['nom' => 'ASC']);
        $matieres = $this->em->getRepository(Matiere::class)->findBy([], ['intitule' => 'ASC']);

        return $this->json([
            'classes' => array_map(static fn (Classe $classe) => [
                'id' => $classe->getId(),
                'nom' => $classe->getNom(),
                'filiereId' => $classe->getFiliere()?->getId(),
            ], $classes),
            'matieres' => array_map(static fn (Matiere $matiere) => [
                'id' => $matiere->getId(),
                'intitule' => $matiere->getIntitule(),
                'filiereId' => $matiere->getFiliere()?->getId(),
            ], $matieres),
        ]);
    }

    #[Route('', name: 'cours_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $title = isset($data['intitule']) && is_string($data['intitule']) ? trim($data['intitule']) : '';
        $classId = filter_var($data['classeId'] ?? null, FILTER_VALIDATE_INT);
        $subjectId = filter_var($data['matiereId'] ?? null, FILTER_VALIDATE_INT);
        if ($title === '' || mb_strlen($title) > 200 || $classId === false || $subjectId === false) {
            return $this->json(
                ['error' => 'Un titre valide, une classe et une matière sont requis.'],
                Response::HTTP_BAD_REQUEST
            );
        }

        $classe = $this->em->getRepository(Classe::class)->find($classId);
        $matiere = $this->em->getRepository(Matiere::class)->find($subjectId);
        if (!$classe || !$matiere) {
            return $this->json(['error' => 'Classe ou matière introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($classe->getFiliere()?->getId() !== $matiere->getFiliere()?->getId()) {
            return $this->json(
                ['error' => 'La matière ne correspond pas à la filière de cette classe.'],
                Response::HTTP_BAD_REQUEST
            );
        }

        $cours = (new Cours())
            ->setIntitule($title)
            ->setEnseignant($user)
            ->setClasse($classe)
            ->setMatiere($matiere);
        $this->em->persist($cours);
        $this->em->flush();

        return $this->json(
            ['cours' => $this->serializeCoursDetail($cours)],
            Response::HTTP_CREATED
        );
    }

    #[Route('/{id}', name: 'cours_publish', methods: ['PATCH'])]
    public function updatePublication(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $course = $this->em->getRepository(Cours::class)->find($id);
        if (!$course) {
            return $this->json(['error' => 'Cours introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($course->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Vous ne pouvez modifier que vos propres cours.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data) || !is_bool($data['publie'] ?? null)) {
            return $this->json(['error' => 'Le statut publié doit être un booléen.'], Response::HTTP_BAD_REQUEST);
        }

        try {
            $course->setPublie($data['publie']);
        } catch (\LogicException $error) {
            return $this->json(['error' => $error->getMessage()], Response::HTTP_CONFLICT);
        }
        $this->em->flush();

        return $this->json(['cours' => $this->serializeCoursDetail($course)]);
    }

    // ── GET /api/cours/{id} ────────────────────────────────────────────────────

    #[Route('/{id}', name: 'cours_detail', methods: ['GET'])]
    public function detail(string $id, #[CurrentUser] Utilisateur $user): JsonResponse
    {
        $cours = $this->em->getRepository(Cours::class)->find($id);

        if (!$cours) {
            return $this->json(['error' => 'Cours introuvable.'], Response::HTTP_NOT_FOUND);
        }

        if ($user instanceof Etudiant
            && (!$cours->isPublie() || $user->getClasse()?->getId() !== $cours->getClasse()?->getId())) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }
        if ($user instanceof Enseignant && $cours->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json(['cours' => $this->serializeCoursDetail($cours)]);
    }

    // ── Serializers ────────────────────────────────────────────────────────────

    private function serializeCoursShort(Cours $c): array
    {
        return [
            'id'           => $c->getId(),
            'intitule'     => $c->getIntitule(),
            'description'  => $c->getDescription(),
            'dateCreation' => $c->getDateCreation()->format('Y-m-d'),
            'publie'       => $c->isPublie(),
            'matiere'      => ['id' => $c->getMatiere()->getId(), 'intitule' => $c->getMatiere()->getIntitule()],
            'classe'       => ['id' => $c->getClasse()->getId(), 'nom' => $c->getClasse()->getNom()],
            'enseignant'   => [
                'id'     => $c->getEnseignant()->getId(),
                'nom'    => $c->getEnseignant()->getNom(),
                'prenom' => $c->getEnseignant()->getPrenom(),
            ],
            'nombreChapitres' => $c->getChapitres()->count(),
        ];
    }

    private function serializeCoursDetail(Cours $c): array
    {
        $data = $this->serializeCoursShort($c);

        $data['chapitres'] = $c->getChapitres()->map(function ($ch) {
            return [
                'id'          => $ch->getId(),
                'titre'       => $ch->getTitre(),
                'description' => $ch->getDescription(),
                'ordre'       => $ch->getOrdre(),
                'ressources'  => $ch->getRessources()->map(function ($r) {
                    return [
                        'id'        => $r->getId(),
                        'titre'     => $r->getTitre(),
                        'type'      => $r->getType()->value,
                        'url'       => $r->getUrl(),
                        'fichier'   => $r->getFichier(),
                        'dateAjout' => $r->getDateAjout()->format('Y-m-d'),
                    ];
                })->toArray(),
            ];
        })->toArray();

        return $data;
    }
}
