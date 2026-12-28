export type OfflineInvoiceContext = {
  clientInvoiceId: string;
  deviceId: string;
  grantId: string;
  offlineSequence: number;
  deviceCreatedAt: Date;
  invoiceNumber: string;
  expectedTotal: number;
  expectedVat: number;
  payloadHash: string;
};
