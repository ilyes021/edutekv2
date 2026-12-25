<?php
namespace App\Controller;

use App\Entity\{Administrateur, DemandePlanning, Enseignant, Etudiant, Message, Seance, Utilisateur};
use App\Enum\JourSemaine;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\{JsonResponse, Request};
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\{CurrentUser, IsGranted};

#[Route('/api/demandes-planning', format: 'json')]
class DemandePlanningController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('', methods: ['GET'])]
    public function list(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $all = $this->em->getRepository(DemandePlanning::class)->findBy([], ['date' => 'ASC']);
        $visible = array_filter($all, fn (DemandePlanning $d) => match (true) {
            $user instanceof Administrateur => true,
            $user instanceof Enseignant => $d->seance->getEnseignant() === $user,
            $user instanceof Etudiant => 'VALIDEE' === $d->statut && $d->seance->getClasse() === $user->getClasse(),
            default => false,
        });
        return $this->json(['demandes' => array_values(array_map(fn (DemandePlanning $d) => [
            'id' => $d->id, 'type' => $d->type, 'seanceId' => $d->seance->getId(),
            'classeId' => $d->seance->getClasse()->getId(), 'classe' => $d->seance->getClasse()->getNom(),
            'matiere' => $d->seance->getMatiere()->getIntitule(), 'statut' => $d->statut,
            'date' => $d->date->format('Y-m-d'), 'dateOrigine' => $d->dateOrigine?->format('Y-m-d'),
            'debut' => $d->debut, 'fin' => $d->fin, 'salle' => $d->salle, 'motif' => $d->motif,
            'cours' => $d->seance->getMatiere()->getIntitule().' ('.$d->seance->getClasse()->getNom().')',
            'enseignant' => $d->seance->getEnseignant()->getPrenom().' '.$d->seance->getEnseignant()->getNom(),
        ], $visible))]);
    }

    #[Route('', methods: ['POST'])]
    public function create(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        $in = json_decode($request->getContent(), true) ?? [];
        $seance = $this->em->getRepository(Seance::class)->find((string) ($in['seanceId'] ?? ''));
        if (!$seance || $seance->getEnseignant() !== $user) {
            return $this->json(['error' => 'Choisissez une de vos séances.'], 403);
        }
        $type = (string) ($in['type'] ?? '');
        $date = $this->date($in['date'] ?? '');
        $origine = 'TEMPORAIRE' === $type ? $this->date($in['dateOrigine'] ?? '') : null;
        $debut = (string) ($in['debut'] ?? '');
        $fin = (string) ($in['fin'] ?? '');
        $motif = trim((string) ($in['motif'] ?? ''));
        $salle = trim((string) ($in['salle'] ?? ''));
        $heure = '/^([01]\d|2[0-3]):[0-5]\d$/';
        if (!in_array($type, ['RATTRAPAGE', 'TEMPORAIRE', 'PERMANENT'], true) || !$date || '7' === $date->format('N')
            || !preg_match($heure, $debut) || !preg_match($heure, $fin) || $fin <= $debut
            || '' === $motif || mb_strlen($motif) > 255 || mb_strlen($salle) > 50) {
            return $this->json(['error' => 'Demande invalide : date future (hors dimanche), heures et motif requis.'], 400);
        }
        if ('TEMPORAIRE' === $type && (!$origine || $this->jour($origine) !== $seance->getJour())) {
            return $this->json(['error' => 'La date remplacée doit tomber le jour habituel de la séance.'], 400);
        }
        if ($this->em->getRepository(DemandePlanning::class)->findOneBy(
            ['seance' => $seance, 'date' => $date, 'debut' => $debut, 'statut' => ['EN_ATTENTE', 'VALIDEE']])) {
            return $this->json(['error' => 'Cette demande existe déjà.'], 409);
        }
        $d = new DemandePlanning();
        [$d->seance, $d->type, $d->date, $d->dateOrigine, $d->debut, $d->fin, $d->motif, $d->salle]
            = [$seance, $type, $date, $origine, $debut, $fin, $motif, $salle ?: null];
        $this->em->persist($d);
        $this->em->flush();
        return $this->json(['id' => $d->id], 201);
    }

    #[Route('/{id}', methods: ['PATCH'])]
    #[IsGranted('ROLE_ADMIN')]
    public function decide(int $id, Request $request, #[CurrentUser] Utilisateur $user): JsonResponse
    {
        $d = $this->em->getRepository(DemandePlanning::class)->find($id);
        $statut = json_decode($request->getContent(), true)['statut'] ?? '';
        if (!$d || 'EN_ATTENTE' !== $d->statut || !in_array($statut, ['VALIDEE', 'REFUSEE'], true)) {
            return $this->json(['error' => 'Demande introuvable ou déjà traitée.'], 400);
        }
        if ('VALIDEE' === $statut) {
            if ($d->date->format('Y-m-d') < $this->today()) {
                return $this->json(['error' => 'La date demandée est dépassée.'], 409);
            }
            if ($this->conflit($d)) {
                return $this->json(['error' => 'Conflit : classe, enseignant ou salle déjà occupé.'], 409);
            }
            if ('PERMANENT' === $d->type) {
                $d->seance->setJour($this->jour($d->date))->setHeureDebut(new \DateTime($d->debut))
                    ->setHeureFin(new \DateTime($d->fin))->setSalle($d->salle ?? $d->seance->getSalle())->setPublie(true);
            }
        }
        $d->statut = $statut;
        $this->em->persist((new Message())
            ->setExpediteur($user)
            ->setDestinataire($d->seance->getEnseignant())
            ->setContenu(sprintf('Votre demande de %s (%s, %s) a été %s.',
                ['RATTRAPAGE' => 'rattrapage', 'TEMPORAIRE' => 'changement temporaire', 'PERMANENT' => 'changement permanent'][$d->type],
                $d->seance->getMatiere()->getIntitule(), $d->date->format('d/m/Y'),
                'VALIDEE' === $statut ? 'acceptée' : 'refusée')));
        $this->em->flush();
        return $this->json(['ok' => true]);
    }

    private function conflit(DemandePlanning $d): bool
    {
        $s = $d->seance;
        $heurte = fn (Seance $o, string $debut, string $fin, ?string $salle) => $d->debut < $fin && $d->fin > $debut
            && ($o->getClasse() === $s->getClasse() || $o->getEnseignant() === $s->getEnseignant()
                || (null !== ($d->salle ?? $s->getSalle()) && $salle === ($d->salle ?? $s->getSalle())));
        foreach ($this->em->getRepository(Seance::class)->findBy(['jour' => $this->jour($d->date)]) as $o) {
            $deplacee = $o === $s && ('PERMANENT' === $d->type || $d->dateOrigine == $d->date);
            if (!$deplacee && $heurte($o, $o->getHeureDebut()->format('H:i'), $o->getHeureFin()->format('H:i'), $o->getSalle())) {
                return true;
            }
        }
        foreach ($this->em->getRepository(DemandePlanning::class)->findBy(['statut' => 'VALIDEE', 'date' => $d->date]) as $o) {
            if ('PERMANENT' !== $o->type && $heurte($o->seance, $o->debut, $o->fin, $o->salle ?? $o->seance->getSalle())) {
                return true;
            }
        }
        return false;
    }

    private function today(): string
    {
        return (new \DateTimeImmutable('now', new \DateTimeZone('Africa/Tunis')))->format('Y-m-d');
    }

    private function date(mixed $v): ?\DateTimeImmutable
    {
        $d = is_string($v) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $v) : false;
        return $d && $d->format('Y-m-d') === $v && $v >= $this->today() ? $d : null;
    }

    private function jour(\DateTimeImmutable $d): ?JourSemaine
    {
        return JourSemaine::cases()[(int) $d->format('N') - 1] ?? null;
    }
}
