<?php
namespace App\Controller;

use App\Entity\{Administrateur, Classe, Enseignant, Etudiant, Matiere, Seance, Utilisateur};
use App\Enum\JourSemaine;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\{JsonResponse, Request};
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\{CurrentUser, IsGranted};

#[Route('/api/planning', format: 'json')]
class PlanningController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $criteria = match (true) {
            $user instanceof Administrateur => [],
            $user instanceof Enseignant => ['enseignant' => $user, 'publie' => true],
            $user instanceof Etudiant && null !== $user->getClasse() => ['classe' => $user->getClasse(), 'publie' => true],
            default => null,
        };
        $seances = null === $criteria ? [] : $this->em->getRepository(Seance::class)->findBy($criteria, ['heureDebut' => 'ASC']);
        return $this->json(['creneaux' => array_map(fn (Seance $s) => [
            'id' => $s->getId(),
            'dayIndex' => array_search($s->getJour(), JourSemaine::cases(), true),
            'debut' => $s->getHeureDebut()->format('H:i'),
            'fin' => $s->getHeureFin()->format('H:i'),
            'salle' => $s->getSalle(),
            'publie' => $s->isPublie(),
            'classeId' => $s->getClasse()->getId(),
            'classe' => $s->getClasse()->getNom(),
            'matiereId' => $s->getMatiere()->getId(),
            'matiere' => $s->getMatiere()->getIntitule(),
            'enseignantId' => $s->getEnseignant()->getId(),
            'enseignant' => $s->getEnseignant()->getPrenom().' '.$s->getEnseignant()->getNom(),
        ], $seances)]);
    }

    #[Route('/options', methods: ['GET'])]
    #[IsGranted('ROLE_ADMIN')]
    public function options(): JsonResponse
    {
        $all = fn (string $class) => $this->em->getRepository($class)->findAll();
        return $this->json([
            'classes' => array_map(fn (Classe $c) => ['id' => $c->getId(), 'nom' => $c->getNom(), 'filiereId' => $c->getFiliere()?->getId()], $all(Classe::class)),
            'matieres' => array_map(fn (Matiere $m) => ['id' => $m->getId(), 'nom' => $m->getIntitule(), 'filiereId' => $m->getFiliere()?->getId()], $all(Matiere::class)),
            'enseignants' => array_map(fn (Enseignant $e) => ['id' => $e->getId(), 'nom' => $e->getPrenom().' '.$e->getNom()], $all(Enseignant::class)),
        ]);
    }

    #[Route('', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function create(Request $request): JsonResponse
    {
        return $this->save(new Seance(), $request);
    }

    #[Route('/publier', methods: ['POST'])]
    #[IsGranted('ROLE_ADMIN')]
    public function publish(Request $request): JsonResponse
    {
        $classeId = json_decode($request->getContent(), true)['classeId'] ?? null;
        $seances = $this->em->getRepository(Seance::class)->findBy($classeId ? ['classe' => $classeId] : []);
        foreach ($seances as $s) {
            $s->setPublie(true);
        }
        $this->em->flush();
        return $this->json(['publies' => count($seances)]);
    }

    #[Route('/{id}', methods: ['PATCH'])]
    #[IsGranted('ROLE_ADMIN')]
    public function update(string $id, Request $request): JsonResponse
    {
        $s = $this->em->getRepository(Seance::class)->find($id);
        return $s ? $this->save($s, $request) : $this->json(['error' => 'Créneau introuvable.'], 404);
    }

    #[Route('/{id}', methods: ['DELETE'])]
    #[IsGranted('ROLE_ADMIN')]
    public function delete(string $id): JsonResponse
    {
        if ($s = $this->em->getRepository(Seance::class)->find($id)) {
            // supprime aussi les fiches de présence liées (cascade)
            $this->em->remove($s);
            $this->em->flush();
        }
        return $this->json(['ok' => true]);
    }

    private function save(Seance $s, Request $request): JsonResponse
    {
        $d = json_decode($request->getContent(), true) ?? [];
        $classe = $this->em->getRepository(Classe::class)->find((int) ($d['classeId'] ?? 0));
        $matiere = $this->em->getRepository(Matiere::class)->find((int) ($d['matiereId'] ?? 0));
        $prof = $this->em->getRepository(Enseignant::class)->find((int) ($d['enseignantId'] ?? 0));
        $jour = JourSemaine::cases()[(int) ($d['dayIndex'] ?? -1)] ?? null;
        $debut = \DateTime::createFromFormat('!H:i', (string) ($d['debut'] ?? ''));
        $fin = \DateTime::createFromFormat('!H:i', (string) ($d['fin'] ?? ''));
        $salle = trim((string) ($d['salle'] ?? ''));
        if (!$classe || !$matiere || !$prof || !$jour || !$debut || !$fin || $fin <= $debut || mb_strlen($salle) > 50) {
            return $this->json(['error' => 'Créneau invalide : vérifiez les champs et les heures.'], 400);
        }
        if ($classe->getFiliere() !== $matiere->getFiliere()) {
            return $this->json(['error' => 'Cette matière n’appartient pas à la filière de la classe.'], 400);
        }
        foreach ($this->em->getRepository(Seance::class)->findBy(['jour' => $jour]) as $o) {
            $overlap = $o->getId() !== $s->getId()
                && $debut->format('H:i') < $o->getHeureFin()->format('H:i')
                && $fin->format('H:i') > $o->getHeureDebut()->format('H:i');
            if ($overlap && ($o->getClasse() === $classe || $o->getEnseignant() === $prof || ('' !== $salle && $o->getSalle() === $salle))) {
                return $this->json(['error' => 'Conflit : classe, enseignant ou salle déjà occupé.'], 409);
            }
        }
        // toute modification repasse en brouillon
        $s->setClasse($classe)->setMatiere($matiere)->setEnseignant($prof)->setJour($jour)
          ->setHeureDebut($debut)->setHeureFin($fin)->setSalle($salle ?: null)->setPublie(false);
        $this->em->persist($s);
        $this->em->flush();
        return $this->json(['id' => $s->getId()]);
    }
}
