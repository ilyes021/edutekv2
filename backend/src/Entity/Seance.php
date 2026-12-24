<?php

namespace App\Entity;

use App\Enum\JourSemaine;
use Doctrine\ORM\Mapping as ORM;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;

#[ORM\Entity]
#[ORM\Table(name: 'seance')]
class Seance
{
    #[ORM\Id]
    #[ORM\Column(type: 'string', length: 36)]
    private string $id;

    #[ORM\ManyToOne(targetEntity: Classe::class, inversedBy: 'seances')]
    #[ORM\JoinColumn(name: 'classe_id', referencedColumnName: 'id', onDelete: 'CASCADE')]
    private Classe $classe;

    #[ORM\ManyToOne(targetEntity: Matiere::class, inversedBy: 'seances')]
    #[ORM\JoinColumn(name: 'matiere_id', referencedColumnName: 'id', onDelete: 'RESTRICT')]
    private Matiere $matiere;

    #[ORM\ManyToOne(targetEntity: Enseignant::class, inversedBy: 'seances')]
    #[ORM\JoinColumn(name: 'enseignant_id', referencedColumnName: 'id', onDelete: 'RESTRICT')]
    private Enseignant $enseignant;

    #[ORM\Column(type: 'string', enumType: JourSemaine::class)]
    private JourSemaine $jour;

    #[ORM\Column(name: 'heure_debut', type: 'time')]
    private \DateTimeInterface $heureDebut;

    #[ORM\Column(name: 'heure_fin', type: 'time')]
    private \DateTimeInterface $heureFin;

    #[ORM\Column(type: 'string', length: 50, nullable: true)]
    private ?string $salle = null;

    #[ORM\OneToMany(mappedBy: 'seance', targetEntity: FichePresence::class, cascade: ['remove'])]
    private Collection $fichesPresence;

    #[ORM\Column(options: ['default' => false])]
    private bool $publie = false;

    public function isPublie(): bool { return $this->publie; }
    public function setPublie(bool $publie): static { $this->publie = $publie; return $this; }

    public function __construct()
    {
        $this->id             = \Symfony\Component\Uid\Uuid::v4()->toRfc4122();
        $this->fichesPresence = new ArrayCollection();
    }

    public function getId(): string { return $this->id; }
    public function setId(string $id): static { $this->id = $id; return $this; }

    public function getClasse(): Classe { return $this->classe; }
    public function setClasse(Classe $classe): static { $this->classe = $classe; return $this; }

    public function getMatiere(): Matiere { return $this->matiere; }
    public function setMatiere(Matiere $matiere): static { $this->matiere = $matiere; return $this; }

    public function getEnseignant(): Enseignant { return $this->enseignant; }
    public function setEnseignant(Enseignant $enseignant): static { $this->enseignant = $enseignant; return $this; }

    public function getJour(): JourSemaine { return $this->jour; }
    public function setJour(JourSemaine $jour): static { $this->jour = $jour; return $this; }

    public function getHeureDebut(): \DateTimeInterface { return $this->heureDebut; }
    public function setHeureDebut(\DateTimeInterface $heureDebut): static { $this->heureDebut = $heureDebut; return $this; }

    public function getHeureFin(): \DateTimeInterface { return $this->heureFin; }
    public function setHeureFin(\DateTimeInterface $heureFin): static { $this->heureFin = $heureFin; return $this; }

    public function getSalle(): ?string { return $this->salle; }
    public function setSalle(?string $salle): static { $this->salle = $salle; return $this; }

    public function getFichesPresence(): Collection { return $this->fichesPresence; }
}
