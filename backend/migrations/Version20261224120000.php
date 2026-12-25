<?php
namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261224120000 extends AbstractMigration
{
    public function up(Schema $schema): void
    {
        $this->addSql('CREATE TABLE demande_planning (id INT AUTO_INCREMENT NOT NULL, seance_id VARCHAR(36) NOT NULL, type VARCHAR(12) NOT NULL, statut VARCHAR(12) NOT NULL, date DATE NOT NULL, date_origine DATE DEFAULT NULL, debut VARCHAR(5) NOT NULL, fin VARCHAR(5) NOT NULL, salle VARCHAR(50) DEFAULT NULL, motif VARCHAR(255) NOT NULL, INDEX idx_demande_seance (seance_id), PRIMARY KEY (id), FOREIGN KEY (seance_id) REFERENCES seance (id) ON DELETE CASCADE) DEFAULT CHARACTER SET utf8mb4');
        $this->addSql('CREATE TABLE annonce_lecture (annonce_id VARCHAR(36) NOT NULL, utilisateur_id INT NOT NULL, PRIMARY KEY (annonce_id, utilisateur_id), FOREIGN KEY (annonce_id) REFERENCES annonce (id) ON DELETE CASCADE, FOREIGN KEY (utilisateur_id) REFERENCES utilisateur (id) ON DELETE CASCADE) DEFAULT CHARACTER SET utf8mb4');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('DROP TABLE demande_planning');
        $this->addSql('DROP TABLE annonce_lecture');
    }
}
