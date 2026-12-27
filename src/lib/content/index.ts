import { createClient } from "@/lib/supabase/server";
import type { SiteContent, FAQItem } from "@/lib/types";
import { logger, LogContext } from "@/lib/logger";

/**
 * Fetch page content by slug.
 * Returns null if the page doesn't exist.
 */
export async function getPageContent(slug: string): Promise<SiteContent | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_content")
    .select("*")
    .eq("page_slug", slug)
    .single();

  if (error) {
    // PGRST116 = no rows returned, which is expected for missing content
    if (error.code !== "PGRST116") {
      logger.error(LogContext.CMS, "Failed to fetch page content", { slug, error });
    }
    return null;
  }

  return data as SiteContent;
}

/**
 * Fetch all FAQ items ordered by sort_order.
 */
export async function getFAQItems(): Promise<FAQItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("faq_items")
    .select("*")
    .order("sort_order", { ascending: true });

  if (error) {
    logger.error(LogContext.CMS, "Failed to fetch FAQ items", { error });
    return [];
  }

  return (data || []) as FAQItem[];
}

/**
 * Fetch all editable pages for the admin content dashboard.
 */
export async function getAllPageContent(): Promise<SiteContent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("site_content")
    .select("*")
    .order("page_slug", { ascending: true });

  if (error) {
    logger.error(LogContext.CMS, "Failed to fetch all page content", { error });
    return [];
  }

  return (data || []) as SiteContent[];
}
