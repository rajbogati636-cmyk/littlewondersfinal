import { verifyTurnstile, isPreview, isEmail, readFormJson } from './_turnstile';
import { buildEmail, corsHeaders, sendViaResend, jsonResponse } from "./_email";

interface ParentFormData {
  guardian1_surname: string;
  guardian1_email: string;
  [key: string]: string;
}

export const onRequestPost: PagesFunction<{
  TURNSTILE_SECRET?: string;
  RESEND_API_KEY: string;
  ENQUIRY_TO: string;
  ENQUIRY_FROM: string;
}> = async (context) => {
  if (context.request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  try {
    const raw = await readFormJson(context.request);
    if (raw instanceof Response) return raw;
    const token = raw['cf-turnstile-response'];
    const honeypot = raw.website;
    delete raw['cf-turnstile-response'];
    delete raw.website;
    if (honeypot !== undefined && honeypot !== '') return jsonResponse({ error: 'Invalid submission.' }, 400);
    const security = await verifyTurnstile(context.request, context.env.TURNSTILE_SECRET, token, 'parent-registration');
    if (security) return security;
    const data = raw as ParentFormData;

    if (typeof data.guardian1_surname !== 'string' || !data.guardian1_surname.trim() || !isEmail(data.guardian1_email)) {
      return jsonResponse({ error: "Required fields are missing" }, 400);
    }

    if (!isEmail(data.guardian1_email)) return jsonResponse({ error: 'Please provide a valid email address.' }, 400);
    // Temporary synthetic delivery test: exact preview host and strictly fixed test recipient.
    if (!isPreview(context.request) || new URL(context.request.url).hostname !== 'resend-sender-qa.littlewondersfinal.pages.dev' || context.env.ENQUIRY_TO !== 'delivered@resend.dev' || context.env.ENQUIRY_FROM !== 'admin@littlewondersaustralia.com') return jsonResponse({ error: 'Synthetic test is disabled on this host.' }, 403);

    const { RESEND_API_KEY, ENQUIRY_TO, ENQUIRY_FROM } = context.env;

    if (!RESEND_API_KEY) {
      return jsonResponse({ error: "Email service is not configured" }, 500);
    }

    const subject = `New Parent Registration — ${data.guardian1_surname || "Unknown"}`;
    const html = buildEmail(
      "New Parent Registration",
      "A new parent registration has been submitted through the Little Wonders website.",
      data,
    );

    const result = await sendViaResend(
      RESEND_API_KEY,
      ENQUIRY_FROM,
      ENQUIRY_TO,
      subject,
      html,
      data.guardian1_email,
    );

    if (!result.ok) {
      return jsonResponse({ error: result.error }, 500);
    }

    return jsonResponse({ success: true, message: "Parent registration submitted successfully" });
  } catch (err) {
    console.error("Parent registration error:", err);
    return jsonResponse({ error: "An unexpected error occurred" }, 500);
  }
};
