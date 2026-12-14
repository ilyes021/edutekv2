<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\DevoirRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: DevoirRepository::class)]
class Devoir
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 200)]
    #[Assert\NotBlank]
    private ?string $titre = null;

    #[ORM\Column(type: 'text')]
    #[Assert\NotBlank]
    private ?string $consigne = null;

    #[ORM\Column]
    private \DateTimeImmutable $dateCreation;

    #[ORM\Column]
    private ?\DateTimeImmutable $dateLimite = null;

    #[ORM\Column]
    #[Assert\Positive]
    private float $bareme = 20.0;

    #[ORM\Column]
    private bool $publie = false;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Cours $cours = null;

    /** @var Collection<int, SoumissionDevoir> */
    #[ORM\OneToMany(mappedBy: 'devoir', targetEntity: SoumissionDevoir::class)]
    private Collection $soumissions;

    public function __construct()
    {
        $this->dateCreation = new \DateTimeImmutable();
        $this->soumissions = new ArrayCollection();
    }

    public function getId(): ?int { return $this->id; }

    public function getTitre(): ?string { return $this->titre; }
    public function setTitre(string $titre): static { $this->titre = $titre; return $this; }

    public function getConsigne(): ?string { return $this->consigne; }
    public function setConsigne(string $consigne): static { $this->consigne = $consigne; return $this; }

    public function getDateCreation(): \DateTimeImmutable { return $this->dateCreation; }

    public function getDateLimite(): ?\DateTimeImmutable { return $this->dateLimite; }
    public function setDateLimite(\DateTimeImmutable $dateLimite): static { $this->dateLimite = $dateLimite; return $this; }

    public function getBareme(): float { return $this->bareme; }
    public function setBareme(float $bareme): static { $this->bareme = $bareme; return $this; }

    public function isPublie(): bool { return $this->publie; }
    public function setPublie(bool $publie): static { $this->publie = $publie; return $this; }

    public function getCours(): ?Cours { return $this->cours; }
    public function setCours(?Cours $cours): static { $this->cours = $cours; return $this; }
    /** @return Collection<int, SoumissionDevoir> */
    public function getSoumissions(): Collection { return $this->soumissions; }

    public function publier(): void
    {
        $this->publie = true;
    }

    public function estOuvert(?\DateTimeImmutable $maintenant = null): bool
    {
        $maintenant ??= new \DateTimeImmutable();

        return $this->publie && $this->dateLimite !== null && $maintenant <= $this->dateLimite;
    }

    public function cloturer(?\DateTimeImmutable $maintenant = null): void
    {
        $this->dateLimite = $maintenant ?? new \DateTimeImmutable();
    }
}