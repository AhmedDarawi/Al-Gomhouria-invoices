import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { desc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { invoices } from "../../db/schema.js";
import { isAdminRequest, unauthorized } from "./_shared/auth.js";

const departments = new Set(["الجمهورية", "الشرقية", "المصرية", "التوزيع"]);
const statuses = new Set(["pending", "approved", "rejected"]);
const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const maxFileSize = 5 * 1024 * 1024;

function clean(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : "";
}

function getUploads() {
  return getStore("invoice-attachments");
}

function serializeInvoice(invoice: typeof invoices.$inferSelect, includePrivate = false) {
  const data = {
    id: invoice.id,
    fullName: invoice.fullName,
    subscriptionNumber: invoice.subscriptionNumber,
    department: invoice.department,
    status: invoice.status,
    rejectionReason: invoice.rejectionReason,
    amount: invoice.amountPiasters == null ? null : invoice.amountPiasters / 100,
    attachmentName: invoice.attachmentName,
    attachmentType: invoice.attachmentType,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
  return includePrivate ? { ...data, phone: invoice.phone } : data;
}

async function createInvoice(req: Request) {
  const form = await req.formData();
  const fullName = clean(form.get("fullName"));
  const subscriptionNumber = clean(form.get("subscriptionNumber"));
  const phone = clean(form.get("phone"));
  const department = clean(form.get("department"));
  const attachment = form.get("attachment");

  if (fullName.length < 3 || subscriptionNumber.length < 2 || !/^01[0125]\d{8}$/.test(phone) || !departments.has(department)) {
    return Response.json({ error: "يرجى مراجعة البيانات المدخلة" }, { status: 400 });
  }
  if (!(attachment instanceof File) || !attachment.size) {
    return Response.json({ error: "يرجى إرفاق صورة الفاتورة أو ملف PDF" }, { status: 400 });
  }
  if (attachment.size > maxFileSize || !allowedTypes.has(attachment.type)) {
    return Response.json({ error: "الملف غير مدعوم أو يتجاوز 5 ميجابايت" }, { status: 400 });
  }

  const id = crypto.randomUUID();
  const attachmentKey = `${id}/${crypto.randomUUID()}`;
  const uploads = getUploads();
  await uploads.set(attachmentKey, await attachment.arrayBuffer(), {
    metadata: { contentType: attachment.type, fileName: attachment.name },
  });

  try {
    const [created] = await db.insert(invoices).values({
      id,
      fullName,
      subscriptionNumber,
      phone,
      department,
      attachmentKey,
      attachmentName: attachment.name.slice(0, 180),
      attachmentType: attachment.type,
    }).returning();

    return Response.json(serializeInvoice(created), { status: 201 });
  } catch (error) {
    await uploads.delete(attachmentKey);
    throw error;
  }
}

async function getInvoices(req: Request) {
  const url = new URL(req.url);
  const subscriptionNumber = url.searchParams.get("subscriptionNumber")?.trim();

  if (subscriptionNumber) {
    const [invoice] = await db.select().from(invoices)
      .where(eq(invoices.subscriptionNumber, subscriptionNumber))
      .orderBy(desc(invoices.createdAt)).limit(1);
    return invoice
      ? Response.json(serializeInvoice(invoice))
      : Response.json({ error: "لا توجد فاتورة بهذا الرقم" }, { status: 404 });
  }

  if (!isAdminRequest(req)) return unauthorized();
  const rows = await db.select().from(invoices).orderBy(desc(invoices.createdAt));
  return Response.json(rows.map((invoice) => serializeInvoice(invoice, true)));
}

async function updateInvoice(req: Request) {
  if (!isAdminRequest(req)) return unauthorized();
  const body = await req.json();
  const id = typeof body.id === "string" ? body.id : "";
  const status = typeof body.status === "string" ? body.status : undefined;
  const includesAmount = Object.hasOwn(body, "amount");
  const amount = body.amount === "" || body.amount == null ? null : Number(body.amount);

  if (!id || (status && !statuses.has(status)) || (includesAmount && amount != null && (!Number.isFinite(amount) || amount < 0 || amount > 100000000))) {
    return Response.json({ error: "بيانات التحديث غير صالحة" }, { status: 400 });
  }

  const values: Partial<typeof invoices.$inferInsert> = {
    updatedAt: new Date(),
  };
  if (includesAmount) values.amountPiasters = amount == null ? null : Math.round(amount * 100);
  if (status) {
    values.status = status;
    values.rejectionReason = status === "rejected" && typeof body.rejectionReason === "string"
      ? body.rejectionReason.trim().slice(0, 500)
      : null;
  }

  const [updated] = await db.update(invoices).set(values).where(eq(invoices.id, id)).returning();
  return updated
    ? Response.json(serializeInvoice(updated, true))
    : Response.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
}

async function deleteInvoice(req: Request) {
  if (!isAdminRequest(req)) return unauthorized();
  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id) return Response.json({ error: "معرّف الفاتورة مطلوب" }, { status: 400 });

  const [deleted] = await db.delete(invoices).where(eq(invoices.id, id)).returning();
  if (!deleted) return Response.json({ error: "الفاتورة غير موجودة" }, { status: 404 });
  await getUploads().delete(deleted.attachmentKey);
  return new Response(null, { status: 204 });
}

export default async (req: Request) => {
  try {
    if (req.method === "POST") return await createInvoice(req);
    if (req.method === "GET") return await getInvoices(req);
    if (req.method === "PATCH") return await updateInvoice(req);
    if (req.method === "DELETE") return await deleteInvoice(req);
    return new Response("Method not allowed", { status: 405 });
  } catch (error) {
    console.error("Invoice API error", error);
    return Response.json({ error: "حدث خطأ غير متوقع، يرجى المحاولة لاحقاً" }, { status: 500 });
  }
};

export const config: Config = { path: "/api/invoices" };
