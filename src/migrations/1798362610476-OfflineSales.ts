import { MigrationInterface, QueryRunner } from 'typeorm';

export class OfflineSales1798362610476 implements MigrationInterface {
  name = 'OfflineSales1798362610476';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "offline_devices" ("code" BIGSERIAL NOT NULL, "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "registered_by" integer NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_c83fd0a0303f3266a59d27841cd" UNIQUE ("id"), CONSTRAINT "PK_f2e2437f6d0b558a3fe023fe11c" PRIMARY KEY ("code"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "client_invoice_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "offline_device_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "offline_sequence" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "offline_payload_hash" character varying(64)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "device_created_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_BUSINESS_DEVICE_SEQUENCE" ON "invoices"  ("business_id", "offline_device_id", "offline_sequence") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_BUSINESS_CLIENT_INVOICE" ON "invoices"  ("business_id", "client_invoice_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_BUSINESS_CLIENT_INVOICE"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_BUSINESS_DEVICE_SEQUENCE"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "device_created_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "offline_payload_hash"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "offline_sequence"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "offline_device_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" DROP COLUMN "client_invoice_id"`,
    );
    await queryRunner.query(`DROP TABLE "offline_devices"`);
  }
}
