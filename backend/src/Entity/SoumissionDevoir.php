<?php

declare(strict_types=1);

namespace App\Entity;

use App\Repository\SoumissionDevoirRepository;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity(repositoryClass: SoumissionDevoirRepository::class)]
#[ORM\UniqueConstraint(name: 'uniq_devoir_etudiant', columns: ['devoir_id', 'etudiant_id'])]
class SoumissionDevoir
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 255)]
    private ?string $fichier = null;

    #[ORM\Column(name: 'nom_fichier_original', length: 255, nullable: true)]
    private ?string $nomFichierOriginal = null;

    #[ORM\Column]
    private \DateTimeImmutable $dateDepot;

    #[ORM\Column]
    private bool $enRetard = false;

    #[ORM\Column(nullable: true)]
    private ?float $note = null;

    #[ORM\Column(type: 'text', nullable: true)]
    private ?string $commentaireEnseignant = null;

    #[ORM\ManyToOne(inversedBy: 'soumissions')]
    #[ORM\JoinColumn(nullable: false)]
    private ?Devoir $devoir = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Etudiant $etudiant = null;

    public function __construct()
    {
        $this->dateDepot = new \DateTimeImmutable();
    }

    public function getId(): ?int { return $this->id; }

    public function getFichier(): ?string { return $this->fichier; }
    public function setFichier(string $fichier): static { $this->fichier = $fichier; return $this; }
    public function getNomFichierOriginal(): ?string { return $this->nomFichierOriginal; }
    public function setNomFichierOriginal(?string $nomFichierOriginal): static { $this->nomFichierOriginal = $nomFichierOriginal; return $this; }

    public function getDateDepot(): \DateTimeImmutable { return $this->dateDepot; }
    public function isEnRetard(): bool { return $this->enRetard; }
    public function getNote(): ?float { return $this->note; }
    public function getCommentaireEnseignant(): ?string { return $this->commentaireEnseignant; }

    public function getDevoir(): ?Devoir { return $this->devoir; }
    public function setDevoir(?Devoir $devoir): static { $this->devoir = $devoir; return $this; }

    public function getEtudiant(): ?Etudiant { return $this->etudiant; }
    public function setEtudiant(?Etudiant $etudiant): static { $this->etudiant = $etudiant; return $this; }

    public function deposer(string $fichier, ?\DateTimeImmutable $maintenant = null): void
    {
        $this->fichier = $fichier;
        $this->dateDepot = $maintenant ?? new \DateTimeImmutable();
        $this->enRetard = $this->verifierRetard();
    }

    public function verifierRetard(): bool
    {
        $limite = $this->devoir?->getDateLimite();

        return $limite !== null && $this->dateDepot > $limite;
    }

    public function noter(float $note, ?string $commentaire = null): void
    {
        $bareme = $this->devoir?->getBareme() ?? 20.0;

        if ($note < 0 || $note > $bareme) {
            throw new \InvalidArgumentException(sprintf('La note doit être comprise entre 0 et %s.', $bareme));
        }

        $this->note = $note;
        $this->commentaireEnseignant = $commentaire;
    }
}