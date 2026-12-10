import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

const WELCOME_NOTIFICATION_TYPE = "welcome_first_password_change";

const jsonResponse = (body: Record<string, unknown>, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const publicKey = Deno.env.get("PMP_SUPABASE_PUBLISHABLE_KEY");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const authHeader = req.headers.get("Authorization");

    if (!supabaseUrl || !publicKey || !serviceRoleKey || !authHeader) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseAuth = createClient(supabaseUrl, publicKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const {
      data: { user },
      error: userError
    } = await supabaseAuth.auth.getUser();

    if (userError || !user) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }

    const password = String(body.new_password ?? "");
    if (password.length < 8) {
      return jsonResponse({ error: "Password must be at least 8 characters" }, 400);
    }
    if (password.length >= 128) {
      return jsonResponse({ error: "Password must be less than 128 characters" }, 400);
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("user_profiles")
      .select("id, active, must_change_password, role_id")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || !profile || !profile.active) {
      console.error("Profile authorization failed:", {
        profileError: profileError?.message,
        profileFound: Boolean(profile),
        profileActive: profile?.active
      });
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    const { data: role, error: roleError } = await supabaseAdmin
      .from("roles")
      .select("active")
      .eq("id", profile.role_id)
      .maybeSingle();

    if (roleError || !role || !role.active) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    // This endpoint serves the mandatory first-password-change flow only.
    if (!profile.must_change_password) {
      return jsonResponse({ error: "No mandatory password change is pending." }, 409);
    }

    const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(
      user.id,
      { password }
    );

    if (passwordError) {
      console.error("Password update failed:", passwordError.message);
      return jsonResponse({ error: "Unable to update password" }, 400);
    }

    let welcomeNotificationCreated = false;

    // Only the first mandatory password change generates the welcome notification.
    if (profile.must_change_password) {
      const { data: existingWelcome, error: lookupError } = await supabaseAdmin
        .from("notifications")
        .select("id")
        .eq("user_id", user.id)
        .eq("type", WELCOME_NOTIFICATION_TYPE)
        .limit(1)
        .maybeSingle();

      if (lookupError) {
        console.error("Welcome notification lookup failed:", lookupError.message);
        return jsonResponse({
          error: "Your password was updated, but account setup could not be completed. Please submit the form again using your new password."
        }, 500);
      }

      if (!existingWelcome) {
        const { error: notificationError } = await supabaseAdmin
          .from("notifications")
          .insert({
            user_id: user.id,
            actor_id: user.id,
            type: WELCOME_NOTIFICATION_TYPE,
            title: "Welcome to HIMEX-PMP",
            message: "Your password has been updated. Your account is ready to use. You can find your updates and pending actions in the notifications panel.",
            source_module: "auth",
            reference_url: "/",
            metadata: { reason: "first_password_change" }
          });

        if (notificationError && notificationError.code !== "23505") {
          console.error("Welcome notification creation failed:", notificationError.message);
          return jsonResponse({
            error: "Your password was updated, but the welcome notification could not be saved. Please submit the form again using your new password to complete setup."
          }, 500);
        }

        // A concurrent retry may have inserted the same welcome first.
        welcomeNotificationCreated = !notificationError;
      }

      // Keep the mandatory-change flag until the welcome notification is safely persisted.
      const { error: profileUpdateError } = await supabaseAdmin
        .from("user_profiles")
        .update({ must_change_password: false })
        .eq("id", user.id);

      if (profileUpdateError) {
        console.error("Profile update failed:", profileUpdateError.message);
        return jsonResponse({
          error: "Your password and welcome notification were saved, but account setup could not be finalized. Please submit the form again using your new password."
        }, 500);
      }
    }

    return jsonResponse({
      success: true,
      welcome_notification_created: welcomeNotificationCreated
    }, 200);
  } catch (error) {
    console.error("change-password error:", error);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
