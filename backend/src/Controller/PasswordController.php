<?php
namespace App\Controller;

use App\Entity\ApiToken;
use App\Entity\Utilisateur;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\{JsonResponse, Request};
use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api/password', format: 'json')]
class PasswordController extends AbstractController
{
    public function __construct(private readonly EntityManagerInterface $em) {}

    #[Route('/forgot', methods: ['POST'])]
    public function forgot(Request $request, MailerInterface $mailer): JsonResponse
    {
        $email = strtolower(trim((string) (json_decode($request->getContent(), true)['email'] ?? '')));
        $user = $this->em->getRepository(Utilisateur::class)->findOneBy(['email' => $email]);
        // une demande au plus toutes les 2 minutes
        $dev = 'dev' === $this->getParameter('kernel.environment');
        // en ligne : une demande au plus toutes les 2 minutes
        if ($user && $user->isActif() && ($dev || !($user->getResetExpiresAt() > new \DateTimeImmutable('+28 minutes')))) {
            $token = bin2hex(random_bytes(32));
            $user->setReset(hash('sha256', $token), new \DateTimeImmutable('+30 minutes'));
            $this->em->flush();
            $url = ($_ENV['FRONTEND_URL'] ?? 'http://127.0.0.1:5173').'/mot-de-passe?token='.$token;
            if ($this->getParameter('kernel.debug')) {
                // développement uniquement : lien lisible sans serveur SMTP
                file_put_contents($this->getParameter('kernel.project_dir').'/var/reset-links.log', $email.' '.$url."\n", FILE_APPEND);
            }
            $mailer->send((new Email())->from($_ENV['MAILER_FROM'] ?? 'no-reply@edutek.example')->to($email)
                ->subject('EduTek : mot de passe / password reset')
                ->text("Lien valable 30 minutes / Link valid for 30 minutes:\n".$url));
        }
        // même réponse que le compte existe ou non
        // devLink : développement uniquement, jamais en ligne
        return $this->json(['ok' => true] + ($dev && isset($url) ? ['devLink' => $url] : []));
    }

    #[Route('/reset', methods: ['POST'])]
    public function reset(Request $request, UserPasswordHasherInterface $hasher): JsonResponse
    {
        $data = json_decode($request->getContent(), true);
        $token = (string) ($data['token'] ?? '');
        $password = (string) ($data['password'] ?? '');
        $user = $this->em->getRepository(Utilisateur::class)->findOneBy(['resetTokenHash' => hash('sha256', $token)]);
        if (!$user || $user->getResetExpiresAt() < new \DateTimeImmutable()) {
            return $this->json(['error' => 'Lien invalide ou expiré.'], 400);
        }
        if (strlen($password) < 8) {
            return $this->json(['error' => 'Au moins 8 caractères.'], 400);
        }
        $user->setPassword($hasher->hashPassword($user, $password));
        $user->setReset(null, null);
        foreach ($this->em->getRepository(ApiToken::class)->findBy(['utilisateur' => $user]) as $t) {
            $this->em->remove($t);
        }
        $this->em->flush();
        return $this->json(['ok' => true]);
    }
}
