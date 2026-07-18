import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const invoices = pgTable("invoices", {
  id: text().primaryKey(),
  fullName: text("full_name").notNull(),
  subscriptionNumber: text("subscription_number").notNull(),
  phone: text().notNull(),
  department: text().notNull(),
  attachmentKey: text("attachment_key").notNull(),
  attachmentName: text("attachment_name").notNull(),
  attachmentType: text("attachment_type").notNull(),
  status: text().notNull().default("pending"),
  rejectionReason: text("rejection_reason"),
  amountPiasters: integer("amount_piasters"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});
