<?php
namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
class DemandePlanning
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    public ?int $id = null;
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: 'CASCADE')]
    public Seance $seance;
    #[ORM\Column(length: 12)]
    public string $type;
    #[ORM\Column(length: 12)]
    public string $statut = 'EN_ATTENTE';
    #[ORM\Column(type: 'date_immutable')]
    public \DateTimeImmutable $date;
    #[ORM\Column(type: 'date_immutable', nullable: true)]
    public ?\DateTimeImmutable $dateOrigine = null;
    #[ORM\Column(length: 5)]
    public string $debut;
    #[ORM\Column(length: 5)]
    public string $fin;
    #[ORM\Column(length: 50, nullable: true)]
    public ?string $salle = null;
    #[ORM\Column(length: 255)]
    public string $motif;
}
