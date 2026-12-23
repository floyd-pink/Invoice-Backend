import { MigrationInterface, QueryRunner } from 'typeorm';

/** Add pricing and tax snapshots without assigning invented values to old bills. */
export class InvoiceTaxColumns1797248577341 implements MigrationInterface {
  name = 'InvoiceTaxColumns1797248577341';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."business_vat_registration_status_enum" AS ENUM ('VAT_REGISTERED', 'PAN_ONLY')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."business_default_price_mode_enum" AS ENUM ('INCLUSIVE', 'EXCLUSIVE')`,
    );
    await queryRunner.query(
      `ALTER TABLE "business" ADD "vat_registration_status" "public"."business_vat_registration_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "business" ADD "default_price_mode" "public"."business_default_price_mode_enum" NOT NULL DEFAULT 'EXCLUSIVE'`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."invoices_price_mode_enum" AS ENUM ('INCLUSIVE', 'EXCLUSIVE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoices_vat_registration_status_enum" AS ENUM ('VAT_REGISTERED', 'PAN_ONLY')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."invoices_discount_type_enum" AS ENUM ('NONE', 'PERCENTAGE', 'FIXED')`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "price_mode" "public"."invoices_price_mode_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "vat_registration_status" "public"."invoices_vat_registration_status_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "discount_type" "public"."invoices_discount_type_enum" NOT NULL DEFAULT 'NONE'`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "discount_value" numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "discount_amount" numeric(12,2) NOT NULL DEFAULT 0`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "subtotal_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "taxable_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "exempt_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD "vat_amount" numeric(12,2)`,
    );

    await queryRunner.query(
      `CREATE TYPE "public"."invoice_items_tax_category_enum" AS ENUM ('STANDARD', 'ZERO_RATED', 'EXEMPT')`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "tax_category" "public"."invoice_items_tax_category_enum"`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "tax_rate" numeric(5,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "allocated_discount_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "taxable_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "vat_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "invoice_items" ADD "line_total_amount" numeric(12,2)`,
    );
  }

  public down(): Promise<void> {
    return Promise.reject(
      new Error('Invoice tax history cannot be safely removed by rollback'),
    );
  }
}
