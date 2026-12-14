<?php

namespace App\Command;

use App\Entity\Administrateur;
use App\Entity\AnneeAcademique;
use App\Entity\Classe;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Filiere;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

#[AsCommand(name: 'app:seed', description: 'Cree les donnees de demonstration (comptes + classe)')]
class SeedCommand extends Command
{
    public function __construct(
        private EntityManagerInterface $em,
        private UserPasswordHasherInterface $hasher,
    ) {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $exists = $this->em->getRepository(Utilisateur::class)
            ->findOneBy(['email' => 'nour.haddad@edutek.example']);
        if ($exists) {
            $output->writeln('Donnees deja presentes, rien a faire.');
            return Command::SUCCESS;
        }

        $annee = (new AnneeAcademique())
            ->setLibelle('2026-2027')
            ->setDateDebut(new \DateTimeImmutable('2026-09-01'))
            ->setDateFin(new \DateTimeImmutable('2027-07-15'));
        $annee->activer();

        $filiere = (new Filiere())->setCode('INFO')->setIntitule('Informatique');

        $classe = (new Classe())
            ->setCode('L2-INFO-A')
            ->setNom("L2 Informatique \u{00B7} Groupe A")
            ->setNiveau(2)
            ->setFiliere($filiere)
            ->setAnneeAcademique($annee);

        $prof = (new Enseignant())
            ->setNom('Mansour')->setPrenom('Amine')
            ->setEmail('amine.mansour@edutek.example')
            ->setMatricule('ENS001')->setSpecialite('Informatique')->setGrade('Maitre assistant');

        $etu = (new Etudiant())
            ->setNom('Ben Ali')->setPrenom('Sarah')
            ->setEmail('sarah.benali@edutek.example')
            ->setNumeroInscription('ETU2026001');
        $etu->setClasse($classe);

        $admin = (new Administrateur())
            ->setNom('Haddad')->setPrenom('Nour')
            ->setEmail('nour.haddad@edutek.example');

        $passwords = [
            [$prof, 'enseignant2026'],
            [$etu, 'etudiant2026'],
            [$admin, 'admin2026'],
        ];

        $this->em->persist($annee);
        $this->em->persist($filiere);
        $this->em->persist($classe);
        foreach ($passwords as [$user, $plain]) {
            $user->setPassword($this->hasher->hashPassword($user, $plain));
            $this->em->persist($user);
        }
        $this->em->flush();

        $output->writeln('OK: 3 comptes + 1 classe crees.');
        return Command::SUCCESS;
    }
}
