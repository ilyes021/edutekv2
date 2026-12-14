<?php

declare(strict_types=1);

namespace DoctrineMigrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261214144600 extends AbstractMigration
{
    public function getDescription(): string
    {
        return 'Restore stage contact email and defense jury fields used by the API.';
    }

    public function up(Schema $schema): void
    {
        $this->addSql('ALTER TABLE stage ADD email VARCHAR(150) DEFAULT NULL');
        $this->addSql('ALTER TABLE soutenance ADD jury LONGTEXT DEFAULT NULL');
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE stage DROP email');
        $this->addSql('ALTER TABLE soutenance DROP jury');
    }
}
