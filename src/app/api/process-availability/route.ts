
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { geminiExtractConstraints } from "@/lib/gemini";
import { INTERNAL_SIGNATURE_HEADER, verifyInternalSignature } from "@/lib/internal-auth";

export const maxDuration = 60; // Vercel Free limitation usually 10s, Pro 60s. Node runtime helps.

export async function POST(req: NextRequest) {
  // 内部呼び出し（候補者回答の送信アクション）以外は拒否
  const rawBody = await req.text();
  if (!verifyInternalSignature(rawBody, req.headers.get(INTERNAL_SIGNATURE_HEADER))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let availabilityId: unknown;
  try {
    availabilityId = (JSON.parse(rawBody) as { availabilityId?: unknown } | null)?.availabilityId;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    if (typeof availabilityId !== "string" || !availabilityId) {
      return NextResponse.json({ error: "Missing availabilityId" }, { status: 400 });
    }

    // Admin Client
    const supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // 1. Fetch Availability & Interview info
    const { data: availability, error: fetchError } = await supabaseAdmin
      .from("availabilities")
      .select("*, interviews(user_id, title, recruiter_name)")
      .eq("id", availabilityId)
      .single();

    if (fetchError || !availability) {
      console.error("Availability not found", fetchError);
      return NextResponse.json({ error: "Availability not found" }, { status: 404 });
    }

    // 2. Fetch custom instructions
    let customInstructions = "";
    const { data: settings } = await supabaseAdmin
        .from('user_settings')
        .select('custom_instructions')
        .eq('user_id', availability.interviews.user_id)
        .single();
    
    if (settings?.custom_instructions) {
        customInstructions = settings.custom_instructions;
    }

    // 3. Extract Constraints (Heavy task)
    console.log(`[Background] Starting extraction for ${availabilityId}`);
    const constraints = await geminiExtractConstraints(availability.raw_text, customInstructions);
    console.log(`[Background] Extraction complete for ${availabilityId}`);

    // 4. Update Availability
    const { error: updateError } = await supabaseAdmin
      .from("availabilities")
      .update({ extracted_json: constraints })
      .eq("id", availabilityId);

    if (updateError) {
      console.error("[Background] Update failed", updateError);
      throw updateError;
    }

    // 5. Create Notification
    await supabaseAdmin.from("notifications").insert({
        user_id: availability.interviews.user_id,
        type: "availability_submitted",
        title: "📅 候補者から回答がありました",
        body: `「${availability.interviews.title}」の面談について、候補者から日程の回答が届きました。`,
        link: `/interviews/${availability.interview_id}/suggestions`,
        metadata: { 
            interview_id: availability.interview_id,
            candidate_email: availability.candidate_email
        }
    });

    return NextResponse.json({ success: true });

  } catch (error) {
    console.error("[Background] Process error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
