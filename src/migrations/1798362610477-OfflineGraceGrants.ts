import { MigrationInterface, QueryRunner } from 'typeorm';

export class OfflineGraceGrants1798362610477 implements MigrationInterface {
  name = 'OfflineGraceGrants1798362610477';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "offline_grants" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "business_id" uuid NOT NULL REFERENCES "business"("business_id") ON DELETE RESTRICT,
        "device_id" uuid NOT NULL REFERENCES "offline_devices"("id") ON DELETE RESTRICT,
        "period" varchar(7) NOT NULL,
        "plan_type" varchar(20) NOT NULL,
        "allocated" integer NOT NULL CHECK ("allocated" > 0),
        "used" integer NOT NULL DEFAULT 0 CHECK ("used" >= 0 AND "used" <= "allocated"),
        "created_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_OFFLINE_GRANT_DEVICE_MONTH"
      ON "offline_grants" ("business_id", "device_id", "period")
    `);
    await queryRunner.query(`
      ALTER TABLE "invoices"
      ADD COLUMN "offline_grant_id" uuid
      REFERENCES "offline_grants"("id") ON DELETE RESTRICT
    `);
  }

  down(): Promise<void> {
    return Promise.reject(
      new Error('Offline grant and invoice history cannot be safely removed'),
    );
  }
}
