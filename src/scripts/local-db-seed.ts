import type { SupabaseClient } from '@supabase/supabase-js';
import { getCurrentSeason } from '../lib/season';
import { PLAYER_NAMES, TOURNAMENT_DATA } from './michigan-tournament';

// One player per Playwright worker, so parallel tests never share a login
export const TEST_ACCOUNTS = [
  ...[0, 1, 2, 3].map((n) => ({ email: `player${n}@example.com`, name: `Player ${n}`, isAdmin: false })),
  { email: 'admin@example.com', name: 'Admin', isAdmin: true },
];

export interface TestTournament {
  name: string;
  state: string;
  year: number;
  playerCount: 16 | 24;
  matchplayId?: string;
}

/** Add a tournament with a full list of players, and return its id. */
export async function addTournament(service: SupabaseClient, options: TestTournament): Promise<string> {
  const { data, error } = await service
    .from('tournaments')
    .insert({
      ...TOURNAMENT_DATA,
      name: options.name,
      state: options.state,
      year: options.year,
      start_date: `${options.year}-01-17T13:00:00-05:00`,
      end_date: `${options.year}-01-18T20:00:00-05:00`,
      player_count: options.playerCount,
      matchplay_id: options.matchplayId ?? null,
      scoring_config: options.playerCount === 16
        ? { opening: 0, round_of_16: 1, quarters: 2, semis: 3, finals: 4 }
        : TOURNAMENT_DATA.scoring_config,
    })
    .select('id')
    .single();
  if (error) throw new Error(`Could not add "${options.name}": ${error.message}`);

  const players = PLAYER_NAMES.slice(0, options.playerCount).map((name, index) => ({
    tournament_id: data.id,
    name,
    seed: index + 1,
    ifpa_id: 1000 + index + 1,
  }));
  const { error: playersError } = await service.from('players').insert(players);
  if (playersError) throw new Error(`Could not add players: ${playersError.message}`);

  return data.id;
}

export async function seedLocalDb(service: SupabaseClient, password: string): Promise<string[]> {
  const ids: string[] = [];
  for (const account of TEST_ACCOUNTS) {
    const { data, error } = await service.auth.admin.createUser({
      email: account.email,
      password,
      email_confirm: true,
      user_metadata: { display_name: account.name },
    });
    if (error) throw new Error(`Could not add ${account.email}: ${error.message}`);
    ids.push(data.user.id);

    if (account.isAdmin) {
      const { error: adminError } = await service
        .from('profiles')
        .update({ is_admin: true })
        .eq('id', data.user.id);
      if (adminError) throw new Error(`Could not make ${account.email} an admin: ${adminError.message}`);
    }
  }

  // The app can edit these pages but not add them
  const { error: contentError } = await service.from('site_content').insert(
    [['about', 'About'], ['changelog', 'Changelog'], ['privacy', 'Privacy Policy']].map(([slug, title]) => ({
      page_slug: slug,
      title,
      content: `# ${title}\n\nExample text.`,
    }))
  );
  if (contentError) throw new Error(`Could not add the site pages: ${contentError.message}`);

  const season = getCurrentSeason();
  await addTournament(service, { name: `${season} Michigan`, state: 'Michigan', year: season, playerCount: 24 });
  await addTournament(service, { name: `${season} Ohio`, state: 'Ohio', year: season, playerCount: 16 });
  await addTournament(service, { name: `${season - 1} Michigan`, state: 'Michigan', year: season - 1, playerCount: 24 });
  return ids;
}
