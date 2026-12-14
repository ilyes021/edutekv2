<?php

namespace App\Entity;

use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'enseignant')]
class Enseignant extends Utilisateur
{
    #[ORM\Column(length: 30, unique: true)]
    private string $matricule = '';

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $specialite = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?Filiere $filiere = null;

    #[ORM\Column(length: 50, nullable: true)]
    private ?string $grade = null;

    /**
     * @var Collection<int, Stage>
     */
    #[ORM\OneToMany(mappedBy: 'enseignant', targetEntity: Stage::class)]
    private Collection $stagesEncadres;
    /** @var Collection<int, Seance> */
#[ORM\OneToMany(mappedBy: 'enseignant', targetEntity: Seance::class)]
private Collection $seances;

    public function __construct()
    {
        parent::__construct();
        $this->stagesEncadres = new ArrayCollection();
        $this->seances = new ArrayCollection();
    }

    public function getRoles(): array
    {
        return ['ROLE_ENSEIGNANT', 'ROLE_USER'];
    }

    public function getMatricule(): string
    {
        return $this->matricule;
    }

    public function setMatricule(string $matricule): static
    {
        $this->matricule = $matricule;
        return $this;
    }

    public function getSpecialite(): ?string
    {
        return $this->specialite;
    }

    public function setSpecialite(?string $specialite): static
    {
        $this->specialite = $specialite;
        return $this;
    }

    public function getFiliere(): ?Filiere
    {
        return $this->filiere;
    }

    public function setFiliere(?Filiere $filiere): static
    {
        $this->filiere = $filiere;
        if ($filiere !== null) {
            $this->specialite = $filiere->getIntitule();
        }

        return $this;
    }

    public function getGrade(): ?string
    {
        return $this->grade;
    }

    public function setGrade(?string $grade): static
    {
        $this->grade = $grade;
        return $this;
    }

    /**
     * @return Collection<int, Stage>
     */
    public function getStagesEncadres(): Collection
    {
        return $this->stagesEncadres;
    }

    public function addStageEncadre(Stage $stage): static
    {
        if (!$this->stagesEncadres->contains($stage)) {
            $this->stagesEncadres->add($stage);

            if ($stage->getEnseignant() !== $this) {
                $stage->setEnseignant($this);
            }
        }

        return $this;
    }
}
