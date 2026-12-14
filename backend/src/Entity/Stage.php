<?php

namespace App\Entity;

use App\Repository\StageRepository;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: StageRepository::class)]
#[ORM\Table(name: 'stage')]
class Stage
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 150)]
    #[Assert\NotBlank]
    private string $entreprise = '';

    #[ORM\Column(length: 150, nullable: true)]
    #[Assert\Email]
    private ?string $email = null;

    #[ORM\Column(length: 255)]
    #[Assert\NotBlank]
    private string $sujet = '';

    #[ORM\Column(type: 'date_immutable')]
    private ?\DateTimeImmutable $dateDebut = null;

    #[ORM\Column(type: 'date_immutable')]
    private ?\DateTimeImmutable $dateFin = null;

    // A stage belongs to one student.
    #[ORM\ManyToOne(inversedBy: 'stages')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Etudiant $etudiant = null;

    // A stage is supervised by one teacher.
    #[ORM\ManyToOne(inversedBy: 'stagesEncadres')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Enseignant $enseignant = null;

    // A stage can have zero or one report.
    #[ORM\OneToOne(
        inversedBy: 'stage',
        cascade: ['persist', 'remove'],
        orphanRemoval: true
    )]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?RapportStage $rapportStage = null;

    // A stage can have zero or one defense.
    #[ORM\OneToOne(
        inversedBy: 'stage',
        cascade: ['persist', 'remove'],
        orphanRemoval: true
    )]
    #[ORM\JoinColumn(nullable: true, onDelete: 'SET NULL')]
    private ?Soutenance $soutenance = null;

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getEntreprise(): string
    {
        return $this->entreprise;
    }

    public function setEntreprise(string $entreprise): static
    {
        $this->entreprise = $entreprise;
        return $this;
    }

    public function getEmail(): ?string
    {
        return $this->email;
    }

    public function setEmail(?string $email): static
    {
        $this->email = $email;
        return $this;
    }

    public function getSujet(): string
    {
        return $this->sujet;
    }

    public function setSujet(string $sujet): static
    {
        $this->sujet = $sujet;
        return $this;
    }

    public function getDateDebut(): ?\DateTimeImmutable
    {
        return $this->dateDebut;
    }

    public function setDateDebut(\DateTimeImmutable $dateDebut): static
    {
        $this->dateDebut = $dateDebut;
        return $this;
    }

    public function getDateFin(): ?\DateTimeImmutable
    {
        return $this->dateFin;
    }

    public function setDateFin(\DateTimeImmutable $dateFin): static
    {
        $this->dateFin = $dateFin;
        return $this;
    }

    public function getEtudiant(): ?Etudiant
    {
        return $this->etudiant;
    }

    public function setEtudiant(Etudiant $etudiant): static
    {
        if ($this->etudiant === $etudiant) {
            return $this;
        }

        $this->etudiant = $etudiant;
        $etudiant->addStage($this);

        return $this;
    }

    public function getEnseignant(): ?Enseignant
    {
        return $this->enseignant;
    }

    public function setEnseignant(Enseignant $enseignant): static
    {
        if ($this->enseignant === $enseignant) {
            return $this;
        }

        $this->enseignant = $enseignant;
        $enseignant->addStageEncadre($this);

        return $this;
    }

    public function getRapportStage(): ?RapportStage
    {
        return $this->rapportStage;
    }

    public function setRapportStage(?RapportStage $rapportStage): static
    {
        $this->rapportStage = $rapportStage;

        if ($rapportStage !== null && $rapportStage->getStage() !== $this) {
            $rapportStage->setStage($this);
        }

        return $this;
    }

    public function getSoutenance(): ?Soutenance
    {
        return $this->soutenance;
    }

    public function setSoutenance(?Soutenance $soutenance): static
    {
        $this->soutenance = $soutenance;

        if ($soutenance !== null && $soutenance->getStage() !== $this) {
            $soutenance->setStage($this);
        }

        return $this;
    }

    public function calculerDuree(): int
    {
        if ($this->dateDebut === null || $this->dateFin === null) {
            throw new \LogicException(
                'Les dates de début et de fin doivent être définies.'
            );
        }

        if ($this->dateFin < $this->dateDebut) {
            throw new \LogicException(
                'La date de fin doit être postérieure à la date de début.'
            );
        }

        return (int) $this->dateDebut->diff($this->dateFin)->days;
    }

    public function deposerRapport(RapportStage $rapport): RapportStage
    {
        $this->setRapportStage($rapport);

        return $rapport;
    }

    public function planifierSoutenance(Soutenance $soutenance): Soutenance
    {
        $this->setSoutenance($soutenance);

        return $soutenance;
    }
}
