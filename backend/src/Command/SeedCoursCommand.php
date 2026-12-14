<?php

namespace App\Command;

use App\Entity\Chapitre;
use App\Entity\Classe;
use App\Entity\Cours;
use App\Entity\Enseignant;
use App\Entity\Matiere;
use App\Entity\Ressource;
use App\Enum\TypeRessource;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-cours', description: 'Cree des cours de demonstration')]
class SeedCoursCommand extends Command
{
    public function __construct(private EntityManagerInterface $em)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $classe = $this->em->getRepository(Classe::class)->findOneBy(['code' => 'L2-INFO-A']);
        $prof = $this->em->getRepository(Enseignant::class)->findOneBy(['matricule' => 'ENS001']);
        if (!$classe || !$prof) {
            $output->writeln('Lancez d abord : php bin/console app:seed');
            return Command::FAILURE;
        }
        if ($this->em->getRepository(Matiere::class)->findOneBy(['code' => 'ALGO'])) {
            $output->writeln('Cours deja presents, rien a faire.');
            return Command::SUCCESS;
        }

        $defs = [
            ['ALGO', 'Algorithmique', 'Algorithmique & structures de données', 3.0, [
                'Introduction aux algorithmes',
                'Complexité et notation asymptotique',
                'Les structures de données',
                'Arbres et graphes',
            ]],
            ['BDD', 'Bases de données', 'Bases de données relationnelles', 2.0, [
                'Le modèle relationnel',
                'Conception et normalisation',
                'Requêtes SQL',
            ]],
        ];

        foreach ($defs as [$code, $matiereNom, $titre, $coef, $chapitres]) {
            $matiere = (new Matiere())
                ->setCode($code)
                ->setIntitule($matiereNom)
                ->setCoefficient($coef)
                ->setVolumeHoraire(42)
                ->setSemestre(1)
                ->setFiliere($classe->getFiliere());

            $cours = (new Cours())
                ->setIntitule($titre)
                ->setDescription('Cours de démonstration : ' . $titre)
                ->setMatiere($matiere)
                ->setEnseignant($prof)
                ->setClasse($classe);
            $cours->publier();

            foreach ($chapitres as $i => $chapitreTitre) {
                $chapitre = (new Chapitre())->setTitre($chapitreTitre);
                $chapitre->reordonner($i + 1);
                if (0 === $i) {
                    $chapitre->ajouterRessource(
                        (new Ressource())
                            ->setTitre('Support de cours')
                            ->setType(TypeRessource::LIEN)
                            ->setUrl('https://example.com/support')
                    );
                }
                $cours->ajouterChapitre($chapitre);
            }

            $this->em->persist($matiere);
            $this->em->persist($cours);
        }

        $this->em->flush();
        $output->writeln('OK: 2 cours crees (Algorithmique, Bases de donnees).');
        return Command::SUCCESS;
    }
}