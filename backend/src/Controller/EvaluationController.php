<?php

namespace App\Controller;

use App\Entity\Administrateur;
use App\Entity\Devoir;
use App\Entity\Cours;
use App\Entity\Enseignant;
use App\Entity\Etudiant;
use App\Entity\Note;
use App\Entity\QuestionQuiz;
use App\Entity\Quiz;
use App\Entity\SoumissionDevoir;
use App\Entity\TentativeQuiz;
use App\Entity\Utilisateur;
use App\Enum\StatutQuiz;
use App\Enum\TypeQuestion;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\KernelInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

#[Route('/api', format: 'json')]
class EvaluationController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly KernelInterface $kernel,
    ) {}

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
                    $submission = null;
                    foreach ($d->getSoumissions() as $candidate) {
                        if ($candidate->getEtudiant()?->getId() === $user->getId()) {
                            $submission = $candidate;
                            break;
                        }
                    }

                    return $this->serializeDevoir($d, $submission ? $this->serializeSubmission($submission) : null);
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
                'devoirs' => array_map(fn(Devoir $d) => $this->serializeDevoir($d, null, true), $devoirs),
            ]);
        }

        return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
    }

    #[Route('/devoirs', name: 'devoirs_create', methods: ['POST'])]
    public function createDevoir(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $title = isset($data['titre']) && is_string($data['titre']) ? trim($data['titre']) : '';
        $instructions = isset($data['consigne']) && is_string($data['consigne']) ? trim($data['consigne']) : '';
        $courseId = filter_var($data['coursId'] ?? null, FILTER_VALIDATE_INT);
        $scoreMax = filter_var($data['bareme'] ?? 20, FILTER_VALIDATE_FLOAT);
        $dateValue = $data['dateLimite'] ?? null;
        if (
            $title === ''
            || mb_strlen($title) > 200
            || $instructions === ''
            || $courseId === false
            || $scoreMax === false
            || $scoreMax <= 0
            || $scoreMax > 100
            || !is_string($dateValue)
        ) {
            return $this->json(['error' => 'Titre, consigne, cours, barème et date limite valides requis.'], Response::HTTP_BAD_REQUEST);
        }

        $deadline = \DateTimeImmutable::createFromFormat('!Y-m-d\TH:i', $dateValue);
        $dateErrors = \DateTimeImmutable::getLastErrors();
        if (
            !$deadline
            || ($dateErrors !== false && ($dateErrors['warning_count'] > 0 || $dateErrors['error_count'] > 0))
        ) {
            return $this->json(['error' => 'La date limite doit respecter le format AAAA-MM-JJTHH:MM.'], Response::HTTP_BAD_REQUEST);
        }

        $course = $this->em->getRepository(Cours::class)->find($courseId);
        if (!$course) {
            return $this->json(['error' => 'Cours introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($course->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Vous ne pouvez créer un devoir que pour vos propres cours.'], Response::HTTP_FORBIDDEN);
        }

        $devoir = (new Devoir())
            ->setTitre($title)
            ->setConsigne($instructions)
            ->setCours($course)
            ->setDateLimite($deadline)
            ->setBareme((float) $scoreMax)
            ->setPublie(true);
        $this->em->persist($devoir);
        $this->em->flush();

        return $this->json(['devoir' => $this->serializeDevoir($devoir, null, true)], Response::HTTP_CREATED);
    }

    #[Route('/devoirs/{id}/soumissions', name: 'devoirs_submit', methods: ['POST'])]
    public function submitDevoir(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Etudiant) {
            return $this->json(['error' => 'Seuls les étudiants peuvent rendre un devoir.'], Response::HTTP_FORBIDDEN);
        }

        $devoir = $this->em->getRepository(Devoir::class)->find($id);
        if (!$devoir) {
            return $this->json(['error' => 'Devoir introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if (
            !$devoir->isPublie()
            || $user->getClasse()?->getId() !== $devoir->getCours()?->getClasse()?->getId()
        ) {
            return $this->json(['error' => 'Ce devoir n’est pas accessible à votre compte.'], Response::HTTP_FORBIDDEN);
        }
        if ($devoir->getDateLimite() && $devoir->getDateLimite() < new \DateTimeImmutable()) {
            return $this->json(['error' => 'La date limite de ce devoir est dépassée.'], Response::HTTP_CONFLICT);
        }

        $upload = $request->files->get('fichier');
        if (!$upload instanceof UploadedFile || !$upload->isValid()) {
            return $this->json(['error' => 'Sélectionnez un fichier valide à rendre.'], Response::HTTP_BAD_REQUEST);
        }
        $extension = strtolower($upload->getClientOriginalExtension());
        if (!in_array($extension, ['pdf', 'zip', 'doc', 'docx', 'txt'], true) || $upload->getSize() > 20 * 1024 * 1024) {
            return $this->json(['error' => 'Fichier non accepté (PDF, ZIP, DOC, DOCX ou TXT, 20 Mo maximum).'], Response::HTTP_BAD_REQUEST);
        }

        $directory = $this->kernel->getProjectDir() . '/var/uploads/devoirs';
        if (!is_dir($directory) && !mkdir($directory, 0770, true) && !is_dir($directory)) {
            throw new \RuntimeException('Impossible de créer le dossier de rendus.');
        }
        $storedName = bin2hex(random_bytes(16)) . '.' . $extension;
        $originalName = mb_substr($upload->getClientOriginalName(), 0, 255);
        $existing = $this->em->getRepository(SoumissionDevoir::class)->findOneBy([
            'devoir' => $devoir,
            'etudiant' => $user,
        ]);
        $oldFile = $existing?->getFichier();

        $upload->move($directory, $storedName);
        $submission = $existing ?? (new SoumissionDevoir())
            ->setDevoir($devoir)
            ->setEtudiant($user);
        $submission->deposer($storedName);
        $submission->setNomFichierOriginal($originalName);
        $this->em->persist($submission);
        $this->em->flush();

        if ($oldFile && $oldFile !== $storedName) {
            $oldPath = $directory . '/' . basename($oldFile);
            if (is_file($oldPath)) {
                unlink($oldPath);
            }
        }

        return $this->json(['soumission' => $this->serializeSubmission($submission)], Response::HTTP_CREATED);
    }

    #[Route('/soumissions/{id}', name: 'devoirs_grade', methods: ['PATCH'])]
    public function gradeSubmission(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $submission = $this->em->getRepository(SoumissionDevoir::class)->find($id);
        if (!$submission) {
            return $this->json(['error' => 'Rendu introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($submission->getDevoir()?->getCours()?->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Vous ne pouvez corriger que les rendus de vos cours.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        $score = is_array($data) ? filter_var($data['note'] ?? null, FILTER_VALIDATE_FLOAT) : false;
        $comment = is_array($data) && is_string($data['commentaire'] ?? null)
            ? trim($data['commentaire'])
            : '';
        if ($score === false || $score < 0 || $score > ($submission->getDevoir()?->getBareme() ?? 20)) {
            return $this->json(['error' => 'La note doit être comprise entre 0 et le barème du devoir.'], Response::HTTP_BAD_REQUEST);
        }

        $submission->noter((float) $score, $comment === '' ? null : $comment);
        $this->em->flush();

        return $this->json(['soumission' => $this->serializeSubmission($submission)]);
    }

    #[Route('/soumissions/{id}/fichier', name: 'devoirs_download', methods: ['GET'])]
    public function downloadSubmission(string $id, #[CurrentUser] Utilisateur $user): BinaryFileResponse|JsonResponse
    {
        $submission = $this->em->getRepository(SoumissionDevoir::class)->find($id);
        if (!$submission) {
            return $this->json(['error' => 'Rendu introuvable.'], Response::HTTP_NOT_FOUND);
        }
        $isOwner = $user instanceof Etudiant && $submission->getEtudiant()?->getId() === $user->getId();
        $isTeacher = $user instanceof Enseignant
            && $submission->getDevoir()?->getCours()?->getEnseignant()?->getId() === $user->getId();
        if (!$isOwner && !$isTeacher && !$user instanceof Administrateur) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        $storedName = $submission->getFichier();
        $path = $this->kernel->getProjectDir() . '/var/uploads/devoirs/' . basename($storedName ?? '');
        if (!$storedName || !is_file($path)) {
            return $this->json(['error' => 'Le fichier du rendu est introuvable sur le serveur.'], Response::HTTP_NOT_FOUND);
        }

        $response = new BinaryFileResponse($path);
        $response->setContentDisposition(
            ResponseHeaderBag::DISPOSITION_ATTACHMENT,
            $submission->getNomFichierOriginal() ?? basename($storedName),
        );

        return $response;
    }

    // ── GET /api/quiz ──────────────────────────────────────────────────────────

    #[Route('/quiz', name: 'quiz_list', methods: ['GET'])]
    public function quiz(#[CurrentUser] Utilisateur $user): JsonResponse
    {
        $repo = $this->em->getRepository(Quiz::class);

        if ($user instanceof Etudiant) {
            $quizzes = $user->getClasse()
                ? $this->em->createQueryBuilder()
                    ->select('q')
                    ->from(Quiz::class, 'q')
                    ->join('q.cours', 'c')
                    ->where('c.classe = :classe')
                    ->andWhere('q.statut = :statut')
                    ->setParameter('classe', $user->getClasse())
                    ->setParameter('statut', StatutQuiz::PUBLIE)
                    ->orderBy('q.dateLimite', 'ASC')
                    ->getQuery()
                    ->getResult()
                : [];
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
            'quizzes' => array_map(fn (Quiz $quiz) => $this->serializeQuiz($quiz, $user), $quizzes),
        ]);
    }

    #[Route('/quiz', name: 'quiz_create', methods: ['POST'])]
    public function createQuiz(#[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $title = isset($data['titre']) && is_string($data['titre']) ? trim($data['titre']) : '';
        $courseId = filter_var($data['coursId'] ?? null, FILTER_VALIDATE_INT);
        $minutes = filter_var($data['dureeMinutes'] ?? null, FILTER_VALIDATE_INT);
        $dateValue = $data['dateLimite'] ?? null;
        if (
            $title === ''
            || mb_strlen($title) > 200
            || $courseId === false
            || $minutes === false
            || $minutes < 1
            || $minutes > 180
            || !is_string($dateValue)
        ) {
            return $this->json(['error' => 'Titre, cours, durée et date valides requis.'], Response::HTTP_BAD_REQUEST);
        }

        $date = \DateTime::createFromFormat('!Y-m-d\TH:i', $dateValue);
        $dateErrors = \DateTime::getLastErrors();
        if (
            !$date
            || ($dateErrors !== false && ($dateErrors['warning_count'] > 0 || $dateErrors['error_count'] > 0))
        ) {
            return $this->json(['error' => 'La date limite doit respecter le format AAAA-MM-JJTHH:MM.'], Response::HTTP_BAD_REQUEST);
        }

        $course = $this->em->getRepository(Cours::class)->find($courseId);
        if (!$course) {
            return $this->json(['error' => 'Cours introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($course->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Vous ne pouvez créer un quiz que pour vos propres cours.'], Response::HTTP_FORBIDDEN);
        }

        $quiz = (new Quiz())
            ->setCours($course)
            ->setTitre($title)
            ->setDureeMinutes($minutes)
            ->setDateLimite($date)
            ->setStatut(StatutQuiz::BROUILLON);

        $this->em->persist($quiz);
        $this->em->flush();

        return $this->json(['quiz' => $this->serializeQuiz($quiz, $user)], Response::HTTP_CREATED);
    }

    #[Route('/quiz/{id}/questions', name: 'quiz_question_create', methods: ['POST'])]
    public function createQuizQuestion(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $quiz = $this->em->getRepository(Quiz::class)->find($id);
        if (!$quiz) {
            return $this->json(['error' => 'Quiz introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($quiz->getCours()->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }
        if ($quiz->getStatut() !== StatutQuiz::BROUILLON) {
            return $this->json(['error' => 'Dépubliez le quiz avant de modifier ses questions.'], Response::HTTP_CONFLICT);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data)) {
            return $this->json(['error' => 'Corps JSON invalide.'], Response::HTTP_BAD_REQUEST);
        }

        $statement = isset($data['enonce']) && is_string($data['enonce']) ? trim($data['enonce']) : '';
        $answer = isset($data['reponseCorrecte']) && is_string($data['reponseCorrecte'])
            ? trim($data['reponseCorrecte'])
            : '';
        $type = isset($data['type']) && is_string($data['type']) ? TypeQuestion::tryFrom($data['type']) : null;
        if ($statement === '' || $answer === '' || !$type) {
            return $this->json(['error' => 'Énoncé, type et réponse correcte valides requis.'], Response::HTTP_BAD_REQUEST);
        }

        $options = $data['options'] ?? [];
        if (!is_array($options)) {
            return $this->json(['error' => 'Les options doivent être fournies sous forme de liste.'], Response::HTTP_BAD_REQUEST);
        }
        foreach ($options as $option) {
            if (!is_string($option) || trim($option) === '') {
                return $this->json(['error' => 'Chaque option doit contenir du texte.'], Response::HTTP_BAD_REQUEST);
            }
        }

        $options = array_values(array_unique(array_map('trim', $options)));
        if ($type === TypeQuestion::QCM) {
            if (count($options) < 2 || count($options) > 10 || !in_array($answer, $options, true)) {
                return $this->json(
                    ['error' => 'Un QCM doit avoir de 2 à 10 options et sa réponse correcte doit en faire partie.'],
                    Response::HTTP_BAD_REQUEST
                );
            }
        } elseif ($type === TypeQuestion::VRAI_FAUX) {
            $options = ['Vrai', 'Faux'];
            if (!in_array($answer, $options, true)) {
                return $this->json(['error' => 'La réponse correcte doit être « Vrai » ou « Faux ».'], Response::HTTP_BAD_REQUEST);
            }
        } else {
            $options = [];
        }

        $question = (new QuestionQuiz())
            ->setQuiz($quiz)
            ->setEnonce($statement)
            ->setType($type)
            ->setOptions($options)
            ->setReponseCorrecte($answer)
            ->setPoints('1.00')
            ->setOrdre($quiz->getQuestions()->count() + 1);

        $this->em->persist($question);
        $this->em->flush();

        return $this->json(['question' => $this->serializeQuestion($question, true)], Response::HTTP_CREATED);
    }

    #[Route('/quiz/{id}', name: 'quiz_update_status', methods: ['PATCH'])]
    public function updateQuizStatus(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Enseignant) {
            return $this->json(['error' => 'Réservé aux enseignants.'], Response::HTTP_FORBIDDEN);
        }

        $quiz = $this->em->getRepository(Quiz::class)->find($id);
        if (!$quiz) {
            return $this->json(['error' => 'Quiz introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($quiz->getCours()->getEnseignant()?->getId() !== $user->getId()) {
            return $this->json(['error' => 'Accès non autorisé.'], Response::HTTP_FORBIDDEN);
        }

        $data = json_decode($request->getContent(), true);
        if (!is_array($data) || !is_bool($data['publie'] ?? null)) {
            return $this->json(['error' => 'Le statut publié doit être un booléen.'], Response::HTTP_BAD_REQUEST);
        }

        if ($data['publie']) {
            if ($quiz->getQuestions()->isEmpty()) {
                return $this->json(['error' => 'Ajoutez au moins une question avant de publier le quiz.'], Response::HTTP_CONFLICT);
            }
            if ($quiz->getDateLimite() && $quiz->getDateLimite() < new \DateTime()) {
                return $this->json(['error' => 'La date limite du quiz doit être dans le futur.'], Response::HTTP_CONFLICT);
            }
        }

        $quiz->setStatut($data['publie'] ? StatutQuiz::PUBLIE : StatutQuiz::BROUILLON);
        $this->em->flush();

        return $this->json(['quiz' => $this->serializeQuiz($quiz, $user)]);
    }

    #[Route('/quiz/{id}/tentatives', name: 'quiz_submit', methods: ['POST'])]
    public function submitQuiz(string $id, #[CurrentUser] Utilisateur $user, Request $request): JsonResponse
    {
        if (!$user instanceof Etudiant) {
            return $this->json(['error' => 'Seuls les étudiants peuvent répondre à un quiz.'], Response::HTTP_FORBIDDEN);
        }

        $quiz = $this->em->getRepository(Quiz::class)->find($id);
        if (!$quiz) {
            return $this->json(['error' => 'Quiz introuvable.'], Response::HTTP_NOT_FOUND);
        }
        if ($quiz->getStatut() !== StatutQuiz::PUBLIE
            || $user->getClasse()?->getId() !== $quiz->getCours()->getClasse()?->getId()) {
            return $this->json(['error' => 'Ce quiz n’est pas accessible à votre compte.'], Response::HTTP_FORBIDDEN);
        }
        if ($quiz->getDateLimite() && $quiz->getDateLimite() < new \DateTimeImmutable()) {
            return $this->json(['error' => 'La date limite de ce quiz est dépassée.'], Response::HTTP_CONFLICT);
        }

        $data = json_decode($request->getContent(), true);
        $answers = is_array($data) ? ($data['reponses'] ?? null) : null;
        if (!is_array($answers)) {
            return $this->json(['error' => 'Les réponses doivent être fournies sous forme d’objet JSON.'], Response::HTTP_BAD_REQUEST);
        }

        $questions = $quiz->getQuestions()->toArray();
        usort($questions, static fn (QuestionQuiz $a, QuestionQuiz $b) => $a->getOrdre() <=> $b->getOrdre());
        if (!$questions) {
            return $this->json(['error' => 'Ce quiz ne contient aucune question.'], Response::HTTP_CONFLICT);
        }
        $totalPoints = array_sum(array_map(
            static fn (QuestionQuiz $question) => (float) $question->getPoints(),
            $questions
        ));
        if ($totalPoints <= 0) {
            return $this->json(['error' => 'Ce quiz ne contient aucune question notée.'], Response::HTTP_CONFLICT);
        }

        $questionIds = array_map(static fn (QuestionQuiz $question) => $question->getId(), $questions);
        foreach ($answers as $questionId => $answer) {
            if (!in_array((string) $questionId, $questionIds, true) || !is_string($answer)) {
                return $this->json(['error' => 'Une réponse fournie est invalide.'], Response::HTTP_BAD_REQUEST);
            }
        }

        $storedAnswers = [];
        $earnedPoints = 0.0;
        $correction = [];
        foreach ($questions as $question) {
            $questionId = $question->getId();
            $answer = trim($answers[$questionId] ?? '');
            $storedAnswers[$questionId] = $answer;
            $points = (float) $question->getPoints();
            if (mb_strtolower($answer) === mb_strtolower(trim($question->getReponseCorrecte()))) {
                $earnedPoints += $points;
            }
            $correction[] = [
                'questionId' => $questionId,
                'reponseCorrecte' => $question->getReponseCorrecte(),
            ];
        }

        $score = round(($earnedPoints / $totalPoints) * 20, 2);
        $attempt = (new TentativeQuiz())
            ->setQuiz($quiz)
            ->setEtudiant($user)
            ->setReponses($storedAnswers)
            ->setDateFin(new \DateTime())
            ->setNoteSur20(number_format($score, 2, '.', ''));
        $this->em->persist($attempt);
        $this->em->flush();

        return $this->json([
            'tentative' => [
                'id' => $attempt->getId(),
                'noteSur20' => $score,
                'dateFin' => $attempt->getDateFin()?->format('Y-m-d H:i:s'),
            ],
            'correction' => $correction,
        ], Response::HTTP_CREATED);
    }

    // ── Helper ─────────────────────────────────────────────────────────────────

    private function serializeDevoir(Devoir $d, ?array $submission = null, bool $includeSubmissions = false): array
    {
        $data = [
            'id'         => $d->getId(),
            'titre'      => $d->getTitre(),
            'consigne'   => $d->getConsigne(),
            'bareme'     => $d->getBareme(),
            'dateLimite' => $d->getDateLimite()?->format('Y-m-d H:i'),
            'publie'     => $d->isPublie(),
            'cours'      => ['id' => $d->getCours()->getId(), 'intitule' => $d->getCours()->getIntitule()],
            'totalEtudiants' => $d->getCours()->getClasse()?->getEtudiants()->count() ?? 0,
            'soumission' => $submission,
        ];
        if ($includeSubmissions) {
            $data['soumissions'] = array_map(
                fn (SoumissionDevoir $item) => $this->serializeSubmission($item),
                $d->getSoumissions()->toArray(),
            );
        }

        return $data;
    }

    private function serializeSubmission(SoumissionDevoir $submission): array
    {
        $student = $submission->getEtudiant();

        return [
            'id' => $submission->getId(),
            'fichier' => $submission->getNomFichierOriginal() ?? $submission->getFichier(),
            'dateDepot' => $submission->getDateDepot()->format('Y-m-d H:i'),
            'estRetard' => $submission->isEnRetard(),
            'note' => $submission->getNote(),
            'commentaire' => $submission->getCommentaireEnseignant(),
            'etudiant' => $student ? [
                'id' => $student->getId(),
                'nom' => $student->getNom(),
                'prenom' => $student->getPrenom(),
                'email' => $student->getEmail(),
            ] : null,
        ];
    }

    private function serializeQuiz(Quiz $quiz, Utilisateur $user): array
    {
        $tentatives = [];
        if ($user instanceof Etudiant) {
            foreach ($quiz->getTentatives() as $tentative) {
                if ($tentative->getEtudiant() === $user) {
                    $tentatives[] = [
                        'id' => $tentative->getId(),
                        'dateDebut' => $tentative->getDateDebut()->format('Y-m-d H:i'),
                        'dateFin' => $tentative->getDateFin()?->format('Y-m-d H:i'),
                        'noteSur20' => $tentative->getNoteSur20(),
                    ];
                }
            }
        }

        $questions = $quiz->getQuestions()->toArray();
        usort($questions, static fn (QuestionQuiz $a, QuestionQuiz $b) => $a->getOrdre() <=> $b->getOrdre());
        $includeAnswers = !($user instanceof Etudiant);

        return [
            'id' => $quiz->getId(),
            'titre' => $quiz->getTitre(),
            'statut' => $quiz->getStatut()->value,
            'dureeMinutes' => $quiz->getDureeMinutes(),
            'dateLimite' => $quiz->getDateLimite()?->format('Y-m-d H:i'),
            'cours' => [
                'id' => $quiz->getCours()->getId(),
                'intitule' => $quiz->getCours()->getIntitule(),
            ],
            'questions' => array_map(
                fn (QuestionQuiz $question) => $this->serializeQuestion($question, $includeAnswers),
                $questions,
            ),
            'tentatives' => $tentatives,
        ];
    }

    private function serializeQuestion(QuestionQuiz $question, bool $includeAnswer): array
    {
        $data = [
            'id' => $question->getId(),
            'enonce' => $question->getEnonce(),
            'type' => $question->getType()->value,
            'options' => $question->getOptions() ?? [],
            'points' => (float) $question->getPoints(),
        ];
        if ($includeAnswer) {
            $data['reponseCorrecte'] = $question->getReponseCorrecte();
        }

        return $data;
    }
}
