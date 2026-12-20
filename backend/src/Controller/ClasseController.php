<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\AnneeAcademique;
use App\Entity\Classe;
use App\Entity\Cours;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Filiere;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/classes', format: 'json')]
class ClasseController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('', name: 'classes_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        if ($user instanceof Etudiant) {
            $classes = $user->getClasse() ? [$user->getClasse()] : [];
        } elseif ($user instanceof Enseignant) {
            $classes = $this->em->createQueryBuilder()
                ->select('cl')
                ->distinct()
                ->from(Classe::class, 'cl')
                ->join(Cours::class, 'c', 'WITH', 'c.classe = cl')
                ->where('c.enseignant = :enseignant')
                ->setParameter('enseignant', $user)
                ->orderBy('cl.nom', 'ASC')
                ->getQuery()
                ->getResult();
        } elseif ($user instanceof Administrateur) {
            $classes = $this->em->getRepository(Classe::class)->findBy([], ['nom' => 'ASC']);
        } else {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json(['classes' => array_map([$this, 'serializeClasse'], $classes)]);
    }

    #[Route('/options', name: 'classes_options', methods: ['GET'])]
    public function options(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json([
            'filieres' => array_map(
                static fn (Filiere $filiere) => ['id' => $filiere->getId(), 'nom' => $filiere->getIntitule()],
                $this->em->getRepository(Filiere::class)->findBy([], ['intitule' => 'ASC']),
            ),
            'annees' => array_map(
                static fn (AnneeAcademique $annee) => ['id' => $annee->getId(), 'libelle' => $annee->getLibelle()],
                $this->em->getRepository(AnneeAcademique::class)->findBy([], ['dateDebut' => 'DESC']),
            ),
        ]);
    }

    #[Route('', name: 'classes_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $code = isset($data['code']) && is_string($data['code']) ? trim($data['code']) : '';
        $name = isset($data['nom']) && is_string($data['nom']) ? trim($data['nom']) : '';
        $level = filter_var($data['niveau'] ?? null, FILTER_VALIDATE_INT);
        $filiereId = filter_var($data['filiereId'] ?? null, FILTER_VALIDATE_INT);
        $yearId = filter_var($data['anneeId'] ?? null, FILTER_VALIDATE_INT);
        if (
            $code === '' || mb_strlen($code) > 20 || $name === '' || mb_strlen($name) > 100
            || $level === false || $level < 1 || $level > 8
            || $filiereId === false || $yearId === false
        ) {
            return $this->json(['error' => 'Code, nom, niveau, filière et année valides requis.'], Response::HTTP_BAD_REQUEST);
        }
        if ($this->em->getRepository(Classe::class)->findOneBy(['code' => $code])) {
            return $this->json(['error' => 'Ce code de classe existe déjà.'], Response::HTTP_CONFLICT);
        }

        $filiere = $this->em->getRepository(Filiere::class)->find($filiereId);
        $annee = $this->em->getRepository(AnneeAcademique::class)->find($yearId);
        if (!$filiere || !$annee) {
            return $this->json(['error' => 'Filière ou année introuvable.'], Response::HTTP_BAD_REQUEST);
        }

        $classe = (new Classe())
            ->setCode($code)
            ->setNom($name)
            ->setNiveau($level)
            ->setFiliere($filiere)
            ->setAnneeAcademique($annee);
        $this->em->persist($classe);
        $this->em->flush();

        return $this->json(['classe' => $this->serializeClasse($classe)], Response::HTTP_CREATED);
    }

    #[Route('/{id}/etudiants', name: 'classes_assign_student', methods: ['POST'])]
    public function assignStudent(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
        }

        $classe = $this->em->getRepository(Classe::class)->find($id);
        $data = json_decode($request->getContent(), true);
        $studentId = is_array($data) ? filter_var($data['etudiantId'] ?? null, FILTER_VALIDATE_INT) : false;
        $student = $studentId === false ? null : $this->em->getRepository(Etudiant::class)->find($studentId);
        if (!$classe || !$student) {
            return $this->json(['error' => 'Classe ou étudiant introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $student->setClasse($classe);
        $this->em->flush();

        return $this->json(['classe' => $this->serializeClasse($classe)]);
    }

    private function serializeClasse(Classe $classe): array
    {
        return [
            'id' => $classe->getId(),
            'code' => $classe->getCode(),
            'nom' => $classe->getNom(),
            'niveau' => $classe->getNiveau(),
            'filiere' => [
                'id' => $classe->getFiliere()?->getId(),
                'nom' => $classe->getFiliere()?->getIntitule(),
            ],
            'annee' => [
                'id' => $classe->getAnneeAcademique()?->getId(),
                'libelle' => $classe->getAnneeAcademique()?->getLibelle(),
            ],
            'etudiants' => array_map(
                static fn (Etudiant $student) => [
                    'id' => $student->getId(),
                    'nom' => $student->getNom(),
                    'prenom' => $student->getPrenom(),
                    'email' => $student->getEmail(),
                    'actif' => $student->isActif(),
                ],
                $classe->getEtudiants()->toArray(),
            ),
        ];
    }
}