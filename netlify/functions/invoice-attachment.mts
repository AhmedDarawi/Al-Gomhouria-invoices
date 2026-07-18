import type { Config, Context } from "@netlify/functions";
import { getStore } from "@netlify/blobs";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { invoices } from "../../db/schema.js";
import { isAdminRequest, unauthorized } from "./_shared/auth.js";

export default async (req: Request, context: Context) => {
  if (req.method !== "GET") return new Response("Method not allowed", { status: 405 });
  if (!isAdminRequest(req)) return unauthorized();

  const id = context.params.id;
  if (!id) return new Response("Not found", { status: 404 });
  const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id)).limit(1);
  if (!invoice) return new Response("Not found", { status: 404 });

  const file = await getStore("invoice-attachments").get(invoice.attachmentKey, { type: "arrayBuffer" });
  if (!file) return new Response("Not found", { status: 404 });

  return new Response(file, {
    headers: {
      "Content-Type": invoice.attachmentType,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(invoice.attachmentName)}`,
      "Cache-Control": "private, no-store",
    },
  });
};

export const config: Config = { path: "/api/invoices/:id/attachment" };
