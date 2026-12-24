<?php

namespace App\Entity;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use App\Repository\UtilisateurRepository;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Bridge\Doctrine\Validator\Constraints\UniqueEntity;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: UtilisateurRepository::class)]
#[ORM\Table(name: 'utilisateur')]
#[ORM\InheritanceType('JOINED')]
#[ORM\DiscriminatorColumn(name: 'type', type: 'string', length: 20)]
#[ORM\DiscriminatorMap([
    'etudiant' => Etudiant::class,
    'enseignant' => Enseignant::class,
    'admin' => Administrateur::class,
])]
#[UniqueEntity('email')]
abstract class Utilisateur implements UserInterface, PasswordAuthenticatedUserInterface
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    protected ?int $id = null;

    #[ORM\Column(length: 100), Assert\NotBlank]
    protected string $nom = '';

    #[ORM\Column(length: 100), Assert\NotBlank]
    protected string $prenom = '';

    #[ORM\Column(length: 180, unique: true), Assert\Email]
    protected string $email = '';

    #[ORM\Column]
    protected string $password = '';

    #[ORM\Column(length: 20, nullable: true)]
    protected ?string $telephone = null;

    #[ORM\Column]
    protected \DateTimeImmutable $dateCreation;

    #[ORM\Column]
    protected bool $actif = true;

    #[ORM\Column(nullable: true)]
    protected ?\DateTimeImmutable $deletedAt = null;
    /** @var Collection<int, Annonce> */
#[ORM\OneToMany(mappedBy: 'auteur', targetEntity: Annonce::class)]
protected Collection $annonces;

/** @var Collection<int, Message> */
#[ORM\OneToMany(mappedBy: 'expediteur', targetEntity: Message::class)]
protected Collection $messagesEnvoyes;

/** @var Collection<int, Message> */
#[ORM\OneToMany(mappedBy: 'destinataire', targetEntity: Message::class)]
protected Collection $messagesRecus;

    #[ORM\Column(length: 64, nullable: true)]
    protected ?string $resetTokenHash = null;

    #[ORM\Column(nullable: true)]
    protected ?\DateTimeImmutable $resetExpiresAt = null;

    public function setReset(?string $hash, ?\DateTimeImmutable $expires): void { $this->resetTokenHash = $hash; $this->resetExpiresAt = $expires; }
    public function getResetExpiresAt(): ?\DateTimeImmutable { return $this->resetExpiresAt; }

    public function __construct()
    {
        $this->dateCreation = new \DateTimeImmutable();
        $this->annonces = new ArrayCollection();
        $this->messagesEnvoyes = new ArrayCollection();
        $this->messagesRecus = new ArrayCollection();
    }

    abstract public function getRoles(): array;

    public function getId(): ?int { return $this->id; }
    public function getNom(): string { return $this->nom; }
    public function setNom(string $nom): static { $this->nom = $nom; return $this; }
    public function getPrenom(): string { return $this->prenom; }
    public function setPrenom(string $prenom): static { $this->prenom = $prenom; return $this; }
    public function getEmail(): string { return $this->email; }
    public function setEmail(string $email): static { $this->email = $email; return $this; }
    public function getPassword(): string { return $this->password; }
    public function setPassword(string $hash): static { $this->password = $hash; return $this; }
    public function getTelephone(): ?string { return $this->telephone; }
    public function setTelephone(?string $t): static { $this->telephone = $t; return $this; }
    public function getDateCreation(): \DateTimeImmutable { return $this->dateCreation; }
    public function isActif(): bool { return $this->actif; }
    public function setActif(bool $actif): static { $this->actif = $actif; return $this; }
    public function getDeletedAt(): ?\DateTimeImmutable { return $this->deletedAt; }
    public function setDeletedAt(?\DateTimeImmutable $deletedAt): static { $this->deletedAt = $deletedAt; return $this; }

    public function getUserIdentifier(): string { return $this->email; }
    public function eraseCredentials(): void {}
}
