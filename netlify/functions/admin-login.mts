import type { Config } from "@netlify/functions";
import { createAdminToken, passwordMatches } from "./_shared/auth.js";

export default async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  try {
    const body = await req.json();
    const password = typeof body.password === "string" ? body.password : "";

    if (!passwordMatches(password)) {
      return Response.json({ error: "كلمة المرور غير صحيحة" }, { status: 401 });
    }

    return Response.json({ token: createAdminToken() });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("ADMIN_PASSWORD")
      ? "لم يتم إعداد كلمة مرور المالك على الخادم"
      : "تعذر تسجيل الدخول";
    return Response.json({ error: message }, { status: 500 });
  }
};

export const config: Config = { path: "/api/admin/login" };
