# EduTek

School workspace prototype for teachers, students, and administrators. The frontend
uses the Symfony API for authentication, admin user management, and loading courses,
assignments, grades, document requests, and certification requests. Document and
certification requests also support API-backed create/update actions. Other sections
and several course/assignment/grade actions still use browser-local sample data.

## Requirements

- Node.js 22 or later
- npm

## Run locally

```sh
npm install
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/).

### Run the Symfony API

In a second terminal:

```sh
cd backend
composer install
php bin/console doctrine:schema:create
php bin/console app:seed
php bin/console app:seed-cours
php bin/console app:seed-quiz
php bin/console app:seed-devoirs
php bin/console app:seed-notes
php -S 127.0.0.1:8001 -t public
```

The development environment uses a local SQLite database. The frontend proxies
`/api` requests to `http://127.0.0.1:8001`. The migration files currently target
MySQL/MariaDB; use your configured production database and migrations outside
the local SQLite development setup.

For local XAMPP development, put a `DATABASE_URL` override in the ignored
`backend/.env.dev.local` file. This project’s XAMPP database is
`edutekdb` on `127.0.0.1:3306`; use the MariaDB version and credentials
configured by your XAMPP installation. When using XAMPP, skip
`doctrine:schema:create` in the command above and run
`php bin/console doctrine:migrations:migrate` before seeding if the database
has not already been migrated. Back up any existing database before applying
migrations.

Teachers create quizzes as drafts, add questions, then publish them for
students. Quiz definitions, questions, publication status, and student
attempts are stored by the Symfony API.

The login page includes demo accounts. Pick a role, then click the demo box to fill the form:

| Role | Email | Password |
| --- | --- | --- |
| Teacher | `amine.mansour@edutek.example` | `enseignant2026` |
| Student | `sarah.benali@edutek.example` | `etudiant2026` |
| Admin | `nour.haddad@edutek.example` | `admin2026` |

Authentication uses the local API and a browser session token. Some sections
still use frontend sample data until their APIs are connected.

## Scripts

```sh
npm run dev      # local server
npm run build    # production build
npm run preview  # preview the production build
npm test         # unit tests
```
