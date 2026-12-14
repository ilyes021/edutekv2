<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261214185739 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Add teacher department relations, archived-account state, and uploaded assignment filenames.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE enseignant ADD filiere_id INT DEFAULT NULL');
        $this->addSql('ALTER TABLE enseignant ADD CONSTRAINT FK_81A72FA1180AA129 FOREIGN KEY (filiere_id) REFERENCES filiere (id) ON DELETE SET NULL');
        $this->addSql('CREATE INDEX IDX_81A72FA1180AA129 ON enseignant (filiere_id)');
        $this->addSql('ALTER TABLE soumission_devoir ADD nom_fichier_original VARCHAR(255) DEFAULT NULL');
        $this->addSql('ALTER TABLE utilisateur ADD deleted_at DATETIME DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE enseignant DROP FOREIGN KEY FK_81A72FA1180AA129');
        $this->addSql('DROP INDEX IDX_81A72FA1180AA129 ON enseignant');
        $this->addSql('ALTER TABLE enseignant DROP filiere_id');
        $this->addSql('ALTER TABLE soumission_devoir DROP nom_fichier_original');
        $this->addSql('ALTER TABLE utilisateur DROP deleted_at');
    }
}
