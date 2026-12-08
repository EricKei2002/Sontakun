import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// /settings はログイン必須（/dashboard と同じく未ログインは / へ 307 転送）
export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    redirect("/");
  }

  return <>{children}</>;
}
