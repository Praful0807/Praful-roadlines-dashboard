# Praful Roadlines

## Run
    cp .env.example .env   # set DB_PASSWORD
    docker compose up --build
Open http://localhost:3000

## Intelligence engine
Demo data: set `SPRING_FLYWAY_LOCATIONS=classpath:db/migration,classpath:db/demo` on a fresh database.
SQL tests: `pip install pgserver "psycopg[binary]"`, then from the project root `python backend/src/test/sql/test_rules.py` (use a fresh /tmp/pg).
The API has no authentication; do not expose it publicly.
