<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\CoursRepository;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: CoursRepository::class)]
class Cours
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 200)]
    #[Assert\NotBlank]
    private ?string $intitule = null;

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $description = null;

    #[ORM\Column]
    private \DateTimeImmutable $dateCreation;

    #[ORM\Column]
    private bool $publie = false;

    #[ORM\Column]
    private bool $archive = false;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Matiere $matiere = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Enseignant $enseignant = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Classe $classe = null;

    /** @var Collection<int, Chapitre> */
    #[ORM\OneToMany(mappedBy: 'cours', targetEntity: Chapitre::class, cascade: ['persist', 'remove'], orphanRemoval: true)]
    #[ORM\OrderBy(['ordre' => 'ASC'])]
    private Collection $chapitres;
    /** @var Collection<int, Quiz> */
#[ORM\OneToMany(mappedBy: 'cours', targetEntity: Quiz::class)]
private Collection $quizzes;
    public function __construct()
    {
        $this->dateCreation = new \DateTimeImmutable();
        $this->chapitres = new ArrayCollection();
        $this->quizzes = new ArrayCollection();
    }

    public function getId(): ?int { return $this->id; }

    public function getIntitule(): ?string { return $this->intitule; }
    public function setIntitule(string $intitule): static { $this->intitule = $intitule; return $this; }

    public function getDescription(): ?string { return $this->description; }
    public function setDescription(?string $description): static { $this->description = $description; return $this; }

    public function getDateCreation(): \DateTimeImmutable { return $this->dateCreation; }

    public function isPublie(): bool { return $this->publie; }
    public function isArchive(): bool { return $this->archive; }

    public function setPublie(bool $publie): static
    {
        if ($this->archive && $publie) {
            throw new \LogicException('Un cours archivé ne peut pas être publié.');
        }

        $this->publie = $publie;

        return $this;
    }

    public function getMatiere(): ?Matiere { return $this->matiere; }
    public function setMatiere(?Matiere $matiere): static { $this->matiere = $matiere; return $this; }

    public function getEnseignant(): ?Enseignant { return $this->enseignant; }
    public function setEnseignant(?Enseignant $enseignant): static { $this->enseignant = $enseignant; return $this; }

    public function getClasse(): ?Classe { return $this->classe; }
    public function setClasse(?Classe $classe): static { $this->classe = $classe; return $this; }

    /** @return Collection<int, Chapitre> */
    public function getChapitres(): Collection { return $this->chapitres; }

    public function ajouterChapitre(Chapitre $chapitre): static
    {
        if (!$this->chapitres->contains($chapitre)) {
            $this->chapitres->add($chapitre);
            $chapitre->setCours($this);
        }

        return $this;
    }

    public function publier(): void
    {
        if ($this->archive) {
            throw new \LogicException('Un cours archivé ne peut pas être publié.');
        }
        $this->publie = true;
    }

    public function depublier(): void
    {
        $this->publie = false;
    }

    public function archiver(): void
    {
        $this->archive = true;
        $this->publie = false;
    }
}