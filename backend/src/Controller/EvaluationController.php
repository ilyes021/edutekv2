<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Devoir;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Note;
use App\Entity\Quiz;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api', format: 'json')]
class EvaluationController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    // ── GET /api/notes ─────────────────────────────────────────────────────────

    #[Route('/notes', name: 'notes_list', methods: ['GET'])]
    public function notes(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Note::class);

        if ($user instanceof Etudiant) {
            $notes = $repo->findBy(['etudiant' => $user], ['dateSaisie' => 'DESC']);
        } elseif ($user instanceof Enseignant || $user instanceof Administrateur) {
            // Teachers/admins see all notes for their courses' classes
            $notes = $repo->findBy([], ['dateSaisie' => 'DESC']);
        } else {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        return $this->json([
            'notes' => array_map(function (Note $n) {
                return [
                    'id'          => $n->getId(),
                    'score'       => $n->getScore(),
                    'coefficient' => $n->getCoefficient(),
                    'semestre'    => $n->getSemestre(),
                    'dateSaisie'  => $n->getDateSaisie()->format('Y-m-d'),
                    'matiere'     => ['id' => $n->getMatiere()->getId(), 'intitule' => $n->getMatiere()->getIntitule()],
                    'annee'       => ['id' => $n->getAnnee()->getId(), 'libelle' => $n->getAnnee()->getLibelle()],
                    'etudiant'    => [
                        'id'     => $n->getEtudiant()->getId(),
                        'nom'    => $n->getEtudiant()->getNom(),
                        'prenom' => $n->getEtudiant()->getPrenom(),
                    ],
                ];
            }, $notes),
        ]);
    }

    // ── GET /api/devoirs ───────────────────────────────────────────────────────

    #[Route('/devoirs', name: 'devoirs_list', methods: ['GET'])]
    public function devoirs(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Devoir::class);

        if ($user instanceof Etudiant && $user->getClasse()) {
            // Student sees devoirs for their class's courses
            $devoirs = $this->em->createQueryBuilder()
                ->select('d')
                ->from(Devoir::class, 'd')
                ->join('d.cours', 'c')
                ->where('c.classe = :classe')
                ->andWhere('d.publie = true')
                ->setParameter('classe', $user->getClasse())
                ->orderBy('d.dateLimite', 'ASC')
                ->getQuery()
                ->getResult();

            return $this->json([
                'devoirs' => array_map(function (Devoir $d) use ($user) {
                    // Check if student already submitted
                    $submission = null;
                    foreach ($d->getSoumissions() as $s) {
                        if ($s->getEtudiant() === $user) {
                            $submission = [
                                'id'        => $s->getId(),
                                'fichier'   => $s->getFichier(),
                                'dateDepot' => $s->getDateDepot()->format('Y-m-d H:i'),
                                'estRetard' => $s->isEnRetard(),
                                'note'      => $s->getNote(),
                            ];
                            break;
                        }
                    }
                    return $this->serializeDevoir($d, $submission);
                }, $devoirs),
            ]);
        }

        if ($user instanceof Enseignant) {
            $devoirs = $this->em->createQueryBuilder()
                ->select('d')
                ->from(Devoir::class, 'd')
                ->join('d.cours', 'c')
                ->where('c.enseignant = :enseignant')
                ->setParameter('enseignant', $user)
                ->orderBy('d.dateLimite', 'DESC')
                ->getQuery()
                ->getResult();

            return $this->json([
                'devoirs' => array_map(fn(Devoir $d) => $this->serializeDevoir($d), $devoirs),
            ]);
        }

        return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
    }

    // ── GET /api/quiz ──────────────────────────────────────────────────────────

    #[Route('/quiz', name: 'quiz_list', methods: ['GET'])]
    public function quiz(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Quiz::class);

        if ($user instanceof Etudiant && $user->getClasse()) {
            $quizzes = $this->em->createQueryBuilder()
                ->select('q')
                ->from(Quiz::class, 'q')
                ->join('q.cours', 'c')
                ->where('c.classe = :classe')
                ->setParameter('classe', $user->getClasse())
                ->orderBy('q.dateLimite', 'ASC')
                ->getQuery()
                ->getResult();
        } elseif ($user instanceof Enseignant) {
            $quizzes = $this->em->createQueryBuilder()
                ->select('q')
                ->from(Quiz::class, 'q')
                ->join('q.cours', 'c')
                ->where('c.enseignant = :enseignant')
                ->setParameter('enseignant', $user)
                ->getQuery()
                ->getResult();
        } else {
            $quizzes = $repo->findAll();
        }

        return $this->json([
            'quizzes' => array_map(function (Quiz $q) use ($user) {
                $tentatives = [];
                if ($user instanceof Etudiant) {
                    foreach ($q->getTentatives() as $t) {
                        if ($t->getEtudiant() === $user) {
                            $tentatives[] = [
                                'id'         => $t->getId(),
                                'dateDebut'  => $t->getDateDebut()->format('Y-m-d H:i'),
                                'dateFin'    => $t->getDateFin()?->format('Y-m-d H:i'),
                                'noteSur20'  => $t->getNoteSur20(),
                            ];
                        }
                    }
                }
                return [
                    'id'              => $q->getId(),
                    'titre'           => $q->getTitre(),
                    'statut'          => $q->getStatut()->value,
                    'dureeMinutes'    => $q->getDureeMinutes(),
                    'dateLimite'      => $q->getDateLimite()?->format('Y-m-d H:i'),
                    'nombreQuestions' => $q->getQuestions()->count(),
                    'tentatives'      => $tentatives,
                ];
            }, $quizzes),
        ]);
    }

    // ── Helper ─────────────────────────────────────────────────────────────────

    private function serializeDevoir(Devoir $d, ?array $submission = null): array
    {
        return [
            'id'         => $d->getId(),
            'titre'      => $d->getTitre(),
            'consigne'   => $d->getConsigne(),
            'bareme'     => $d->getBareme(),
            'dateLimite' => $d->getDateLimite()->format('Y-m-d H:i'),
            'publie'     => $d->isPublie(),
            'cours'      => ['id' => $d->getCours()->getId(), 'intitule' => $d->getCours()->getIntitule()],
            'soumission' => $submission,
        ];
    }
}
