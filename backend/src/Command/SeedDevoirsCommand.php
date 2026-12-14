<?php

namespace App\Command;

use App\Entity\Cours;
use App\Entity\Devoir;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-devoirs', description: 'Cree des devoirs de demonstration')]
class SeedDevoirsCommand extends Command
{
    public function __construct(private EntityManagerInterface $em)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $repoCours = $this->em->getRepository(Cours::class);
        $algo = $repoCours->findOneBy(['intitule' => 'Algorithmique & structures de données']);
        $bdd = $repoCours->findOneBy(['intitule' => 'Bases de données relationnelles']);

        if (!$algo || !$bdd) {
            $output->writeln('Lancez d abord : php bin/console app:seed-cours');
            return Command::FAILURE;
        }
        if ($this->em->getRepository(Devoir::class)->findOneBy(['titre' => 'Structures de données : listes et piles'])) {
            $output->writeln('Devoirs deja presents, rien a faire.');
            return Command::SUCCESS;
        }

        $defs = [
            [$algo, 'Structures de données : listes et piles', 'Réaliser les exercices 1 à 3 du chapitre 3.', '+10 days'],
            [$bdd, 'Conception d un modèle relationnel', 'Produire le MCD et le schéma relationnel du cas fourni.', '+14 days'],
        ];

        foreach ($defs as [$cours, $titre, $consigne, $delai]) {
            $devoir = (new Devoir())
                ->setTitre($titre)
                ->setConsigne($consigne)
                ->setCours($cours)
                ->setBareme(20.0)
                ->setDateLimite(new \DateTimeImmutable($delai));
            $devoir->publier();
            $this->em->persist($devoir);
        }
        $this->em->flush();

        $output->writeln('OK: 2 devoirs crees.');
        return Command::SUCCESS;
    }
}