START TRANSACTION;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261213075738_AddGiftNoticeType') THEN
    ALTER TABLE gift_notices ADD type character varying(16) NOT NULL DEFAULT 'transfer';
    END IF;
END $EF$;

DO $EF$
BEGIN
    IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '20261213075738_AddGiftNoticeType') THEN
    INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
    VALUES ('20261213075738_AddGiftNoticeType', '10.0.5');
    END IF;
END $EF$;
COMMIT;

