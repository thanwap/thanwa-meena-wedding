START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261213174436_AddRsvpSideAndAppSettings') THEN
    ALTER TABLE rsvps ADD "Side" character varying(10);
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261213174436_AddRsvpSideAndAppSettings') THEN
    CREATE TABLE app_settings (
        key character varying(100) NOT NULL,
        value text NOT NULL,
        updated_at timestamp with time zone NOT NULL,
        CONSTRAINT "PK_app_settings" PRIMARY KEY (key)
    );
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261213174436_AddRsvpSideAndAppSettings') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261213174436_AddRsvpSideAndAppSettings', '10.0.5');
    END IF;
END $EF$;
COMMIT;

