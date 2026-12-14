<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Classe;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api/utilisateurs', format: 'json')]
class UtilisateurController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly UserPasswordHasherInterface $hasher,
    ) {}

    // GET /api/utilisateurs
    #[Route('', name: 'users_list', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->forbidden();
        }

        $users = $this->em->getRepository(Utilisateur::class)->findBy([], ['nom' => 'ASC']);

        return $this->json(['utilisateurs' => array_map([$this, 'serialize'], $users)]);
    }

    // POST /api/utilisateurs
    #[Route('', name: 'users_create', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->forbidden();
        }

        $d = json_decode($request->getContent(), true);
        if (!is_array($d)) {
            $d = [];
        }

        foreach (['role', 'nom', 'prenom', 'email', 'password'] as $champ) {
            if (empty($d[$champ]) || !is_string($d[$champ])) {
                return $this->json(['error' => $champ . ' est requis.'], Response::HTTP_BAD_REQUEST);
            }
        }
        if (!filter_var($d['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->json(['error' => 'Adresse e-mail invalide.'], Response::HTTP_BAD_REQUEST);
        }
        if (strlen($d['password']) < 8) {
            return $this->json(['error' => 'Le mot de passe doit contenir au moins 8 caractères.'], Response::HTTP_BAD_REQUEST);
        }
        if ($this->em->getRepository(Utilisateur::class)->findOneBy(['email' => $d['email']])) {
            return $this->json(['error' => 'Cette adresse e-mail est déjà utilisée.'], Response::HTTP_CONFLICT);
        }

        $warning = null;

        switch ($d['role']) {
            case 'etudiant':
                $new = new Etudiant();
                $new->setNumeroInscription(
                    $d['numeroInscription'] ?? $this->generer('ETU', Etudiant::class, 'numeroInscription')
                );
                if (!empty($d['classe'])) {
                    $classe = $this->em->getRepository(Classe::class)->findOneBy(['nom' => $d['classe']]);
                    if ($classe) {
                        $new->setClasse($classe);
                    } else {
                        $warning = 'Compte créé sans classe : « ' . $d['classe'] . ' » est introuvable en base.';
                    }
                }
                break;

            case 'enseignant':
                $new = new Enseignant();
                $new->setMatricule($d['matricule'] ?? $this->generer('ENS', Enseignant::class, 'matricule'));
                if (!empty($d['specialite'])) {
                    $new->setSpecialite($d['specialite']);
                }
                if (!empty($d['grade'])) {
                    $new->setGrade($d['grade']);
                }
                break;

            case 'admin':
                $new = new Administrateur();
                break;

            default:
                return $this->json(['error' => 'Rôle invalide (etudiant, enseignant ou admin).'], Response::HTTP_BAD_REQUEST);
        }

        $new->setNom($d['nom']);
        $new->setPrenom($d['prenom']);
        $new->setEmail($d['email']);
        if (!empty($d['telephone'])) {
            $new->setTelephone($d['telephone']);
        }
        $new->setPassword($this->hasher->hashPassword($new, $d['password']));

        $this->em->persist($new);
        $this->em->flush();

        return $this->json(
            ['utilisateur' => $this->serialize($new), 'avertissement' => $warning],
            Response::HTTP_CREATED
        );
    }

    // PATCH /api/utilisateurs/{id}  (activer / désactiver)
    #[Route('/{id}', name: 'users_update', methods: ['PATCH'])]
    public function update(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Administrateur) {
            return $this->forbidden();
        }

        $cible = $this->em->getRepository(Utilisateur::class)->find($id);
        if (!$cible) {
            return $this->json(['error' => 'Utilisateur introuvable.'], Response::HTTP_NOT_FOUND);
        }

        $d = json_decode($request->getContent(), true);
        if (!is_array($d)) {
            $d = [];
        }

        if (array_key_exists('actif', $d)) {
            if ($cible->getId() === $user->getId() && !$d['actif']) {
                return $this->json(['error' => 'Vous ne pouvez pas désactiver votre propre compte.'], Response::HTTP_BAD_REQUEST);
            }
            $cible->setActif((bool) $d['actif']);
        }

        $this->em->flush();

        return $this->json(['utilisateur' => $this->serialize($cible)]);
    }

    private function generer(string $prefix, string $classe, string $champ): string
    {
        do {
            $valeur = $prefix . date('Y') . random_int(1000, 9999);
        } while ($this->em->getRepository($classe)->findOneBy([$champ => $valeur]));

        return $valeur;
    }

    private function forbidden(): JsonResponse
    {
        return $this->json(['error' => 'Réservé aux administrateurs.'], Response::HTTP_FORBIDDEN);
    }

    private function serialize(Utilisateur $u): array
    {
        $groupe = '';
        if ($u instanceof Etudiant) {
            $groupe = $u->getClasse()?->getNom() ?? '';
        } elseif ($u instanceof Enseignant) {
            $groupe = $u->getSpecialite() ?? '';
        } elseif ($u instanceof Administrateur) {
            $groupe = 'Administration';
        }

        return [
            'id'     => $u->getId(),
            'nom'    => $u->getNom(),
            'prenom' => $u->getPrenom(),
            'email'  => $u->getEmail(),
            'role'   => $u->getRoles()[0],
            'actif'  => $u->isActif(),
            'groupe' => $groupe,
        ];
    }
}