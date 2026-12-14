<?php

namespace App\Entity;

use App\Repository\SoutenanceRepository;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity(repositoryClass: SoutenanceRepository::class)]
#[ORM\Table(name: 'soutenance')]
class Soutenance
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column]
    private ?\DateTimeImmutable $date = null;

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $salle = null;

    #[ORM\Column(nullable: true)]
    #[Assert\Range(min: 0, max: 20)]
    private ?float $noteSur20 = null;

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $jury = null;

    // Inverse side of the OneToOne relationship.
    #[ORM\OneToOne(mappedBy: 'soutenance', targetEntity: Stage::class)]
    private ?Stage $stage = null;

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getDate(): ?\DateTimeImmutable
    {
        return $this->date;
    }

    public function getSalle(): ?string
    {
        return $this->salle;
    }

    public function getNoteSur20(): ?float
    {
        return $this->noteSur20;
    }

    public function getJury(): ?string
    {
        return $this->jury;
    }

    public function setJury(?string $jury): static
    {
        $this->jury = $jury;
        return $this;
    }

    public function getStage(): ?Stage
    {
        return $this->stage;
    }

    public function setStage(Stage $stage): static
    {
        if ($this->stage === $stage) {
            return $this;
        }

        $this->stage = $stage;

        if ($stage->getSoutenance() !== $this) {
            $stage->setSoutenance($this);
        }

        return $this;
    }

    public function planifier(
        \DateTimeImmutable $date,
        string $salle
    ): void {
        $this->date = $date;
        $this->salle = $salle;
    }

    public function saisirNote(float $note): void
    {
        if ($note < 0 || $note > 20) {
            throw new \InvalidArgumentException(
                'La note doit être comprise entre 0 et 20.'
            );
        }

        $this->noteSur20 = $note;
    }
}
