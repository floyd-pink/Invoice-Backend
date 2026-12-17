import { MigrationInterface, QueryRunner } from 'typeorm';

export class InvoiceItemDiscountSnapshot1797440554146 implements MigrationInterface {
  name = 'InvoiceItemDiscountSnapshot1797440554146';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "invoice_items"
            ADD "discount_value" numeric(12, 2)
        `);
    await queryRunner.query(`
            CREATE TYPE "public"."invoice_items_discount_type_enum" AS ENUM('NONE', 'PERCENTAGE', 'FIXED')
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items"
            ADD "discount_type" "public"."invoice_items_discount_type_enum"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items"
            ADD "item_discount_amount" numeric(12, 2)
        `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            ALTER TABLE "invoice_items" DROP COLUMN "item_discount_amount"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items" DROP COLUMN "discount_type"
        `);
    await queryRunner.query(`
            DROP TYPE "public"."invoice_items_discount_type_enum"
        `);
    await queryRunner.query(`
            ALTER TABLE "invoice_items" DROP COLUMN "discount_value"
        `);
  }
}
