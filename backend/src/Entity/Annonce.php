<?php

namespace App\Entity;

use App\Enum\CibleAnnonce;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'annonce')]
class Annonce
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    private string $id;

    #[ORM\ManyToOne(targetEntity: Utilisateur::class, inversedBy: 'annonces')]
    #[ORM\JoinColumn(name: 'auteur_id', referencedColumnName: 'id', onDelete: 'CASCADE')]
    private Utilisateur $auteur;

    #[ORM\ManyToOne(targetEntity: Classe::class, inversedBy: 'annonces')]
    #[ORM\JoinColumn(name: 'classe_id', referencedColumnName: 'id', nullable: true, onDelete: 'SET NULL')]
    private ?Classe $classe = null;

    #[ORM\Column(type: 'string', length: 200)]
    private string $titre;

    #[ORM\Column(type: 'text')]
    private string $contenu;

    #[ORM\Column(name: 'date_publication', type: 'datetime', options: ['default' => 'CURRENT_TIMESTAMP'])]
    private \DateTimeInterface $datePublication;

    #[ORM\Column(type: 'string', enumType: CibleAnnonce::class, options: ['default' => 'TOUS'])]
    private CibleAnnonce $cible = CibleAnnonce::TOUS;

    #[ORM\Column(name: 'piece_jointe', type: 'string', length: 255, nullable: true)]
    private ?string $pieceJointe = null;

    #[ORM\ManyToMany(targetEntity: Utilisateur::class)]
    #[ORM\JoinTable(name: 'annonce_lecture')]
    private \Doctrine\Common\Collections\Collection $lecteurs;

    public function estLuePar(Utilisateur $u): bool { return $this->auteur === $u || $this->lecteurs->contains($u); }
    public function marquerLue(Utilisateur $u): void { if (!$this->lecteurs->contains($u)) { $this->lecteurs->add($u); } }

    public function __construct()
    {
        $this->lecteurs = new \Doctrine\Common\Collections\ArrayCollection();
        $this->id              = \Symfony\Component\Uid\Uuid::v4()->toRfc4122();
        $this->datePublication = new \DateTime();
    }

    public function getId(): string { return $this->id; }
    public function setId(string $id): static { $this->id = $id; return $this; }

    public function getAuteur(): Utilisateur { return $this->auteur; }
    public function setAuteur(Utilisateur $auteur): static { $this->auteur = $auteur; return $this; }

    public function getClasse(): ?Classe { return $this->classe; }
    public function setClasse(?Classe $classe): static { $this->classe = $classe; return $this; }

    public function getTitre(): string { return $this->titre; }
    public function setTitre(string $titre): static { $this->titre = $titre; return $this; }

    public function getContenu(): string { return $this->contenu; }
    public function setContenu(string $contenu): static { $this->contenu = $contenu; return $this; }

    public function getDatePublication(): \DateTimeInterface { return $this->datePublication; }
    public function setDatePublication(\DateTimeInterface $datePublication): static { $this->datePublication = $datePublication; return $this; }

    public function getCible(): CibleAnnonce { return $this->cible; }
    public function setCible(CibleAnnonce $cible): static { $this->cible = $cible; return $this; }

    public function getPieceJointe(): ?string { return $this->pieceJointe; }
    public function setPieceJointe(?string $pieceJointe): static { $this->pieceJointe = $pieceJointe; return $this; }
}
