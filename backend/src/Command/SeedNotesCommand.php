<?php

namespace App\Command;

use App\Entity\AnneeAcademique;
use App\Entity\Etudiant;
use App\Entity\Matiere;
use App\Entity\Note;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-notes', description: 'Cree des notes de demonstration pour Sarah')]
class SeedNotesCommand extends Command
{
    public function __construct(private EntityManagerInterface $em)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $etudiant = $this->em->getRepository(Etudiant::class)
            ->findOneBy(['numeroInscription' => 'ETU2026001']);
        $annee = $this->em->getRepository(AnneeAcademique::class)
            ->findOneBy(['libelle' => '2026-2027']);
        $algo = $this->em->getRepository(Matiere::class)->findOneBy(['code' => 'ALGO']);
        $bdd = $this->em->getRepository(Matiere::class)->findOneBy(['code' => 'BDD']);

        if (!$etudiant || !$annee || !$algo || !$bdd) {
            $output->writeln('Lancez d abord : app:seed puis app:seed-cours');
            return Command::FAILURE;
        }
        if ($this->em->getRepository(Note::class)->findOneBy(['etudiant' => $etudiant])) {
            $output->writeln('Notes deja presentes, rien a faire.');
            return Command::SUCCESS;
        }

        $notes = [[$algo, '15.50', '3.00'], [$bdd, '16.00', '2.00']];
        foreach ($notes as [$matiere, $score, $coef]) {
            $note = (new Note())
                ->setEtudiant($etudiant)
                ->setMatiere($matiere)
                ->setAnnee($annee)
                ->setScore($score)
                ->setCoefficient($coef)
                ->setSemestre(1)
                ->setDateSaisie(new \DateTime());
            $this->em->persist($note);
        }
        $this->em->flush();

        $output->writeln('OK: 2 notes creees pour Sarah.');
        return Command::SUCCESS;
    }
}