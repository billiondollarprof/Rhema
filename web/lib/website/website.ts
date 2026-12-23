/*
 * lib/website/website.ts: what the Website screen reads and changes
 * (request 340).
 *
 * Why: Anthony, 2026-12-16 and 17: the hospital website is run from the
 * app. The admin adds the video links (Testimonials, and Life at the
 * hospital) and the written testimonials, with the person's written
 * permission, and keeps the address of the posting platform (Buffer) one
 * tap away. The website reads them through the Worker at once.
 *
 * Who may: the database lets only an admin read these tables or call the
 * doors, and refuses an item without the permission tick
 * (supabase/migrations/20261217023848_website_links_and_media_consent.sql).
 *
 * Never: delete. Remove only hides an item from the website; the row stays.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

// ===== 1. Shapes =====
export type Section = 'testimonials' | 'life'

export const SECTION_WORDS: Record<Section, string> = {
  testimonials: 'Testimonials',
  life: 'Life at the hospital',
}

export type Link = { id: number; section: Section; link: string; title: string | null }
export type Words = { id: number; shown_name: string; words: string }
export type WebsiteItems = { links: Link[]; words: Words[]; platform: string | null }

// ===== 2. Checking a link before it is sent =====
// The 3 places the website can play a video from, in their own player.
const VIDEO_PLACES = ['tiktok.com', 'youtube.com', 'youtu.be', 'instagram.com']

// Answers null when the link is fine, or the words to show.
export function linkProblem(link: string): string | null {
  const trimmed = link.trim()
  if (!trimmed) return 'Paste the link to the video.'
  let address: URL
  try {
    address = new URL(trimmed)
  } catch {
    return 'That is not a link. Copy it from the Share button on the video.'
  }
  if (address.protocol !== 'https:') return 'The link must start with https://'
  const host = address.hostname.replace(/^www\.|^m\.|^vm\.|^vt\./, '')
  if (!VIDEO_PLACES.some((place) => host === place || host.endsWith(`.${place}`)))
    return 'Use a link from TikTok, YouTube or Instagram.'
  if (trimmed.length > 500) return 'That link is too long.'
  return null
}

// ===== 3. Reading =====
// Where the Website screen's lists are kept in memory.
export const WEBSITE_KEY = 'website'

export async function loadWebsite(client: SupabaseClient): Promise<WebsiteItems | null> {
  const [links, words, settings] = await Promise.all([
    client
      .from('website_links')
      .select('id, section, link, title')
      .is('removed_at', null)
      .order('added_at', { ascending: false }),
    client
      .from('website_words')
      .select('id, shown_name, words')
      .is('removed_at', null)
      .order('added_at', { ascending: false }),
    client.from('website_settings').select('posting_platform').maybeSingle(),
  ])
  if (links.error || words.error || settings.error) return null
  return {
    links: (links.data ?? []) as Link[],
    words: (words.data ?? []) as Words[],
    platform: (settings.data?.posting_platform as string | null | undefined) ?? null,
  }
}

// ===== 4. Changing =====
// Each answers null when it worked, or the words to show.
function problemWords(code: string | undefined): string {
  if (code === '42501') return 'Only an admin changes the website.'
  if (code === '22023') return 'Tick that you have the person’s written permission.'
  if (code === '23514') return 'Check what you typed and try again.'
  return 'That did not save. Check the internet and try again.'
}

export async function addLink(
  client: SupabaseClient,
  section: Section,
  link: string,
  title: string,
  permission: boolean,
): Promise<string | null> {
  const { error } = await client.rpc('website_add_link', {
    section,
    link: link.trim(),
    title: title.trim() || null,
    permission,
  })
  return error ? problemWords(error.code) : null
}

export async function addWords(
  client: SupabaseClient,
  shownName: string,
  words: string,
  permission: boolean,
): Promise<string | null> {
  const { error } = await client.rpc('website_add_words', {
    shown_name: shownName.trim(),
    words: words.trim(),
    permission,
  })
  return error ? problemWords(error.code) : null
}

export async function removeItem(
  client: SupabaseClient,
  kind: 'link' | 'words',
  item: number,
): Promise<string | null> {
  const { error } = await client.rpc('website_remove', { kind, item })
  return error ? problemWords(error.code) : null
}

export async function setPlatform(client: SupabaseClient, address: string): Promise<string | null> {
  const trimmed = address.trim()
  if (!trimmed.startsWith('https://')) return 'The address must start with https://'
  const { error } = await client.rpc('website_set_platform', { address: trimmed })
  return error ? problemWords(error.code) : null
}
