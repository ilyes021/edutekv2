<?php
namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261224000000 extends AbstractMigration
{
    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE seance ADD publie TINYINT DEFAULT 0 NOT NULL');
        $this->addSql('ALTER TABLE utilisateur ADD reset_token_hash VARCHAR(64) DEFAULT NULL, ADD reset_expires_at DATETIME DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE seance DROP publie');
        $this->addSql('ALTER TABLE utilisateur DROP reset_token_hash, DROP reset_expires_at');
    }
}
