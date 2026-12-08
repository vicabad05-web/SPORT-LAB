import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://vicabad05-web.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function configuredAdminEmails(): Set<string> {
  const aliases = (Deno.env.get("SPORTLAB_ADMIN_ALIASES") || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter((value) => /^[a-z0-9_]{3,20}$/.test(value));
  return new Set(aliases.map((alias) => alias + "@sportlab.invalid"));
}

function generatePassword(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%_-";
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
}

async function listAllAuthUsers(admin: any) {
  const users: any[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    users.push(...(data.users || []));
    if (!data.users || data.users.length < 1000) break;
  }
  return users;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") {
    return jsonResponse({ error: "Método no permitido." }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const adminEmails = configuredAdminEmails();

    if (!supabaseUrl || !anonKey || !serviceRoleKey) {
      return jsonResponse({ error: "La función no está configurada correctamente en Supabase." }, 503);
    }
    if (adminEmails.size === 0) {
      return jsonResponse({ error: "No se ha configurado ninguna cuenta administradora." }, 503);
    }

    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return jsonResponse({ error: "Debes iniciar sesión." }, 401);

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    const user = authData.user;
    if (authError || !user?.email) {
      return jsonResponse({ error: "La sesión no es válida o ha caducado." }, 401);
    }
    if (!adminEmails.has(user.email.toLowerCase())) {
      return jsonResponse({ error: "No tienes permisos de administración." }, 403);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const body = await request.json().catch(() => ({}));
    const action = body?.action;

    if (action === "check") return jsonResponse({ ok: true });

    const users = await listAllAuthUsers(admin);

    if (action === "list") {
      const students = users.filter((item) => {
        const email = String(item.email || "").toLowerCase();
        return email.endsWith("@sportlab.invalid") && !adminEmails.has(email);
      });
      const ids = students.map((item) => item.id);
      let profileRows: any[] = [];
      if (ids.length > 0) {
        const { data, error } = await admin
          .from("profiles")
          .select("id,alias,xp")
          .in("id", ids);
        if (error) throw error;
        profileRows = data || [];
      }
      const profilesById = new Map(profileRows.map((row) => [row.id, row]));
      const result = students.map((item) => {
        const profile = profilesById.get(item.id);
        const alias = String(profile?.alias || item.user_metadata?.alias || item.email.split("@")[0]).toUpperCase();
        const completed = Array.isArray(item.user_metadata?.sportlab_done)
          ? item.user_metadata.sportlab_done.length
          : 0;
        return { alias, xp: Number(profile?.xp) || 0, completed };
      }).sort((a, b) => a.alias.localeCompare(b.alias, "es"));
      return jsonResponse({ students: result });
    }

    if (action === "reset_password") {
      const alias = String(body?.alias || "").trim().toUpperCase();
      if (!/^[A-Z0-9_]{3,20}$/.test(alias)) {
        return jsonResponse({ error: "El alias no tiene un formato válido." }, 400);
      }
      const email = alias.toLowerCase() + "@sportlab.invalid";
      if (adminEmails.has(email)) {
        return jsonResponse({ error: "No se puede restablecer desde aquí una cuenta administradora." }, 403);
      }
      const target = users.find((item) => String(item.email || "").toLowerCase() === email);
      if (!target) return jsonResponse({ error: "No se ha encontrado esa cuenta." }, 404);

      const temporaryPassword = generatePassword();
      const { error } = await admin.auth.admin.updateUserById(target.id, {
        password: temporaryPassword,
      });
      if (error) throw error;

      return jsonResponse({ alias, temporaryPassword });
    }

    return jsonResponse({ error: "Acción no reconocida." }, 400);
  } catch (error) {
    console.error("SPORT LAB admin-panel error:", error);
    return jsonResponse({ error: "No se pudo completar la operación. Revisa la configuración de Supabase." }, 500);
  }
});
