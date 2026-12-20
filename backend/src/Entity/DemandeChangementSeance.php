<?php

namespace App\Entity;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'demande_changement_seance')]
class DemandeChangementSeance
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    private string $id;

    #[ORM\ManyToOne(targetEntity: Seance::class)]
    #[ORM\JoinColumn(name: 'seance_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private Seance $seance;

    #[ORM\ManyToOne(targetEntity: Enseignant::class)]
    #[ORM\JoinColumn(name: 'enseignant_id', referencedColumnName: 'id', nullable: false, onDelete: 'CASCADE')]
    private Enseignant $enseignant;

    #[ORM\Column(type: 'text')]
    private string $motif;

    /** EN_ATTENTE | ACCEPTEE | REFUSEE */
    #[ORM\Column(type: 'string', length: 20)]
    private string $statut = 'EN_ATTENTE';

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $reponse = null;

    #[ORM\Column(name: 'created_at', type: 'datetime_immutable')]
    private \DateTimeImmutable $createdAt;

    public function __construct()
    {
        $this->id        = \Symfony\Component\Uid\Uuid::v4()->toRfc4122();
        $this->createdAt = new \DateTimeImmutable();
    }

    public function getId(): string { return $this->id; }

    public function getSeance(): Seance { return $this->seance; }
    public function setSeance(Seance $seance): static { $this->seance = $seance; return $this; }

    public function getEnseignant(): Enseignant { return $this->enseignant; }
    public function setEnseignant(Enseignant $enseignant): static { $this->enseignant = $enseignant; return $this; }

    public function getMotif(): string { return $this->motif; }
    public function setMotif(string $motif): static { $this->motif = $motif; return $this; }

    public function getStatut(): string { return $this->statut; }
    public function setStatut(string $statut): static { $this->statut = $statut; return $this; }

    public function getReponse(): ?string { return $this->reponse; }
    public function setReponse(?string $reponse): static { $this->reponse = $reponse; return $this; }

    public function getCreatedAt(): \DateTimeImmutable { return $this->createdAt; }
}