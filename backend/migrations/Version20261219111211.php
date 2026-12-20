<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

/**
 * Auto-generated Migration: Please modify to your needs!
 */
final class Version20261219111211 extends AbstractMigration
{
    public function getDescription(): string
    {
        return '';
    }

    public function up(Schema $schema): void
    {
        // this up() migration is auto-generated, please modify it to your needs
        $this->addSql('CREATE TABLE demande_changement_seance (id VARCHAR(36) NOT NULL, motif LONGTEXT NOT NULL, statut VARCHAR(20) NOT NULL, reponse LONGTEXT DEFAULT NULL, created_at DATETIME NOT NULL, seance_id VARCHAR(36) NOT NULL, enseignant_id INT NOT NULL, INDEX IDX_B888CFFAE3797A94 (seance_id), INDEX IDX_B888CFFAE455FCC0 (enseignant_id), PRIMARY KEY (id)) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('ALTER TABLE demande_changement_seance ADD CONSTRAINT FK_B888CFFAE3797A94 FOREIGN KEY (seance_id) REFERENCES seance (id) ON DELETE CASCADE');
        $this->addSql('ALTER TABLE demande_changement_seance ADD CONSTRAINT FK_B888CFFAE455FCC0 FOREIGN KEY (enseignant_id) REFERENCES enseignant (id) ON DELETE CASCADE');
    }

    public function down(Schema $schema): void
    {
        // this down() migration is auto-generated, please modify it to your needs
        $this->addSql('ALTER TABLE demande_changement_seance DROP FOREIGN KEY FK_B888CFFAE3797A94');
        $this->addSql('ALTER TABLE demande_changement_seance DROP FOREIGN KEY FK_B888CFFAE455FCC0');
        $this->addSql('DROP TABLE demande_changement_seance');
    }
}
