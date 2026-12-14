<?php

namespace App\Command;

use App\Entity\Cours;
use App\Entity\QuestionQuiz;
use App\Entity\Quiz;
use App\Enum\StatutQuiz;
use App\Enum\TypeQuestion;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'app:seed-quiz', description: 'Cree un quiz de demonstration avec ses questions')]
class SeedQuizCommand extends Command
{
    public function __construct(private EntityManagerInterface $em)
    {
        parent::__construct();
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $titre = 'Les fondamentaux de l’algorithmique';
        if ($this->em->getRepository(Quiz::class)->findOneBy(['titre' => $titre])) {
            $output->writeln('Quiz de demonstration deja present, rien a faire.');
            return Command::SUCCESS;
        }

        $cours = $this->em->getRepository(Cours::class)->findOneBy([
            'intitule' => 'Algorithmique & structures de données',
        ]);
        if (!$cours) {
            $output->writeln('Lancez d abord : php bin/console app:seed-cours');
            return Command::FAILURE;
        }

        $quiz = (new Quiz())
            ->setCours($cours)
            ->setTitre($titre)
            ->setDureeMinutes(15)
            ->setDateLimite(new \DateTime('+7 days'))
            ->setStatut(StatutQuiz::PUBLIE);

        $questions = [
            [
                'Quelle structure suit le principe LIFO ?',
                TypeQuestion::QCM,
                ['Une file', 'Une pile', 'Un arbre'],
                'Une pile',
            ],
            [
                'Une recherche binaire nécessite un tableau trié.',
                TypeQuestion::VRAI_FAUX,
                ['Vrai', 'Faux'],
                'Vrai',
            ],
            [
                'Quel mot désigne un ensemble fini d’instructions pour résoudre un problème ?',
                TypeQuestion::REPONSE_COURTE,
                [],
                'algorithme',
            ],
        ];

        $this->em->persist($quiz);
        foreach ($questions as $index => [$enonce, $type, $options, $correct]) {
            $question = (new QuestionQuiz())
                ->setQuiz($quiz)
                ->setEnonce($enonce)
                ->setType($type)
                ->setOptions($options)
                ->setReponseCorrecte($correct)
                ->setPoints('1.00')
                ->setOrdre($index + 1);
            $this->em->persist($question);
        }
        $this->em->flush();

        $output->writeln('OK: quiz de demonstration et 3 questions crees.');
        return Command::SUCCESS;
    }
}
