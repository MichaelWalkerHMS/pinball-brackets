"use server";

import { createClient } from "@/lib/supabase/server";
import { logger, LogContext } from "@/lib/logger";

export async function deleteFeedback(id: string) {
  if (!id) {
    return { error: "Feedback ID is required." };
  }

  const supabase = await createClient();

  // RLS will verify the user is an admin
  const { error } = await supabase
    .from("feedback")
    .delete()
    .eq("id", id);

  if (error) {
    logger.error(LogContext.FEEDBACK, "Failed to delete feedback", { id, error });
    return { error: "Failed to delete feedback. Please try again." };
  }

  return { success: true };
}
