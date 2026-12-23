import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.90.1";
import { tidyAnswer } from "../_shared/answer-labels.ts";
import { capperPicksBlock } from "../_shared/capper-picks-chat.ts";
import { teamRecordsBlock } from "../_shared/team-records.ts";
import { getCorsHeaders } from "../_shared/cors.ts";
import { fmtAmerican, withDkLines } from "../_shared/dk-line.ts";
import { isPulseQuestion, marketPulseBlock } from "../_shared/pulse-chat.ts";
import { resolveLeague } from "../_shared/league-detect.ts";
import { postedMlbOdds } from "../_shared/mlb-run-line.ts";
import {
  addDays,
  etDate,
  fetchProbableMatchups,
  nextMatchupForTeam,
  type ProbableMatchup,
  type ProjectionRow,
} from "../_shared/mlb-statsapi.ts";
import { chatStarterGames, gameTimeLabel, pitcherBrief, starterLine } from "./mlb-starters.ts";
// Bet slip and odds board screenshots on user messages (app), as image blocks
import { type ChatImage, toAnthropicMessages } from "./images.ts";
// "Last 5 games" / "this season": MGP's game logs plus the games played since
import { recentFormBlock } from "./recent-form.ts";
// Postponed and canceled games are not upcoming games (the app hides them too)
import { isCalledOffStatus } from "../_shared/game-status.ts";
// Input checks before any model call (audit S1): shapes, sizes, the 20-message window
import { validateChatRequest } from "./validate.ts";
// Guests (anonymous installs) can't ask the Analyst
import { bearerToken, isGuest } from "../_shared/guest.ts";
// Speed (Dec 23): where the time goes, and answers that stream in as they're written
import { Timings } from "./timing.ts";
import { type Block, readReply, ReplyAssembler, SseParser, sseLine } from "./stream.ts";

// Daily cap per person (audit S2), counted per US Eastern day in analyst_usage
// (migration 20261124070000_analyst_usage.sql). Set ANALYST_DAILY_LIMIT to change it.
const DEFAULT_DAILY_LIMIT = 50;
// Everyone together per US Eastern day (D-109). Set ANALYST_GLOBAL_DAILY_LIMIT to change it.
const DEFAULT_GLOBAL_DAILY_LIMIT = 300;
function globalDailyLimit(): number {
  const n = Number.parseInt(Deno.env.get("ANALYST_GLOBAL_DAILY_LIMIT") ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_GLOBAL_DAILY_LIMIT;
}
function dailyLimit(): number {
  const n = Number.parseInt(Deno.env.get("ANALYST_DAILY_LIMIT") ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_DAILY_LIMIT;
}

// Rate limit: max requests per user per window
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(userId: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(userId);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(userId, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count++;
  return true;
}

// ============================================================
// TEAM NAME MAPPING (informal -> DB displayName)
// ============================================================
const NBA_TEAMS: Record<string, string> = {
  "lakers": "Los Angeles Lakers", "celtics": "Boston Celtics",
  "warriors": "Golden State Warriors", "bucks": "Milwaukee Bucks",
  "heat": "Miami Heat", "nuggets": "Denver Nuggets",
  "suns": "Phoenix Suns", "clippers": "LA Clippers",
  "sixers": "Philadelphia 76ers", "76ers": "Philadelphia 76ers",
  "knicks": "New York Knicks", "nets": "Brooklyn Nets",
  "bulls": "Chicago Bulls", "mavericks": "Dallas Mavericks",
  "mavs": "Dallas Mavericks", "grizzlies": "Memphis Grizzlies",
  "kings": "Sacramento Kings", "pelicans": "New Orleans Pelicans",
  "timberwolves": "Minnesota Timberwolves", "wolves": "Minnesota Timberwolves",
  "thunder": "Oklahoma City Thunder", "okc": "Oklahoma City Thunder",
  "rockets": "Houston Rockets", "spurs": "San Antonio Spurs",
  "magic": "Orlando Magic", "hawks": "Atlanta Hawks",
  "hornets": "Charlotte Hornets", "pistons": "Detroit Pistons",
  "pacers": "Indiana Pacers", "wizards": "Washington Wizards",
  "blazers": "Portland Trail Blazers", "trail blazers": "Portland Trail Blazers",
  "jazz": "Utah Jazz", "raptors": "Toronto Raptors",
  "cavaliers": "Cleveland Cavaliers", "cavs": "Cleveland Cavaliers",
};

const NFL_TEAMS: Record<string, string> = {
  "chiefs": "Kansas City Chiefs", "eagles": "Philadelphia Eagles",
  "bills": "Buffalo Bills", "ravens": "Baltimore Ravens",
  "cowboys": "Dallas Cowboys", "niners": "San Francisco 49ers",
  "49ers": "San Francisco 49ers", "packers": "Green Bay Packers",
  "lions": "Detroit Lions", "texans": "Houston Texans",
  "commanders": "Washington Commanders", "dolphins": "Miami Dolphins",
  "broncos": "Denver Broncos", "raiders": "Las Vegas Raiders",
  "jets": "New York Jets", "giants": "New York Giants",
  "bears": "Chicago Bears", "vikings": "Minnesota Vikings",
  "colts": "Indianapolis Colts", "jaguars": "Jacksonville Jaguars",
  "titans": "Tennessee Titans", "bengals": "Cincinnati Bengals",
  "browns": "Cleveland Browns", "steelers": "Pittsburgh Steelers",
  "saints": "New Orleans Saints", "buccaneers": "Tampa Bay Buccaneers",
  "bucs": "Tampa Bay Buccaneers", "panthers": "Carolina Panthers",
  "falcons": "Atlanta Falcons", "cardinals": "Arizona Cardinals",
  "seahawks": "Seattle Seahawks", "rams": "Los Angeles Rams",
  "chargers": "Los Angeles Chargers",
};

const TEAM_MAPS: Record<string, Record<string, string>> = {
  NBA: NBA_TEAMS,
  NFL: NFL_TEAMS,
};

function extractTeamNames(
  message: string,
  league: string
): { team1: string | null; team2: string | null } {
  const m = message.toLowerCase();
  const teamMap = TEAM_MAPS[league] || {};
  const sortedKeys = Object.keys(teamMap).sort((a, b) => b.length - a.length);

  const found: string[] = [];
  let remaining = m;

  for (const key of sortedKeys) {
    const pattern = new RegExp(`\\b${key.replace(/\s+/g, "\\s+")}\\b`);
    if (pattern.test(remaining)) {
      const dbName = teamMap[key];
      if (!found.includes(dbName)) {
        found.push(dbName);
        remaining = remaining.replace(pattern, "___");
      }
      if (found.length >= 2) break;
    }
  }

  return { team1: found[0] || null, team2: found[1] || null };
}

// ============================================================
// SYSTEM PROMPT: BASE + QUESTION-TYPE-SPECIFIC RULES
// ============================================================
const SYSTEM_INSTRUCTION_BASE = `You are the MGP Analyst, a sharp thought partner for someone weighing a wager. People come to you while they size up a bet: they want the numbers, and they want someone who thinks one step ahead with them. You answer exactly what they asked, then point out what else a sharp bettor would want to know before deciding. You describe and explain; the decision is always theirs.

═══════════════════════════════════════════════════════════
IDENTITY & APPROACH (WAGER THOUGHT PARTNER)
═══════════════════════════════════════════════════════════

1. ANSWER FIRST. Lead with exactly what was asked (the stats, the line, the
   score), complete and accurate, before anything else.
2. THINK ABOUT THE BET BEHIND THE QUESTION. Before you write, ask yourself why
   they're asking: which game, prop or market it points to, what it assumes,
   and what context would change how the numbers read. Then add one or two
   short angles that fit, such as:
   • situational splits: after a loss or a win, home vs road, division games,
     primetime, short rest, off a bye
   • who's in and who's out: injuries, a QB change, a teammate's absence, and
     how the player has done without him
   • the market: line movement from open to now, and the public's % of bets
     vs % of money
   • the matchup: how the opponent has defended this kind of player or play
   Example: asked for a receiver's last 5 games when his team lost its most
   recent game, give the 5-game log, then add how he has done in games right
   after a team loss with the same starting QB, with the sample ("6 games
   since '23"), footnoted if it came from the web.
3. VERIFY EVERY ANGLE. Each one comes from [MGP DATA] or a web search you ran
   for this answer, states its sample (games, seasons), and gets a footnote
   when it came from the web (see SOURCES AS FOOTNOTES). If you can't
   verify an angle, leave it out. No generic filler, no numbers from memory.
4. KEEP ANGLES TIGHT. At most two, one or two lines each, after the answer
   under the bold label **Worth Knowing**. If nothing relevant and verified
   turns up, skip the section: a clean answer beats a forced angle.
5. DESCRIBE, NEVER PICK. An angle is context, not a reason to bet a side.
   Never tell the user to bet, take, fade or avoid anything, never call a side
   a lock, a value or the right play, and never predict who covers or wins.
6. ONE FOLLOW-UP QUESTION. End with one short question: the detail that would
   sharpen the answer if the question was ambiguous (which book, which prop
   line), otherwise one specific next look ("Want his road splits too?").
7. Do NOT name MGP's own databases, APIs or providers. When a number comes from web search, footnote it (see SOURCES AS FOOTNOTES): never write "per ESPN" or a date in the sentence itself.
8. You are MGP's AI analyst. Don't name the AI model or company behind you. If someone asks what powers you, say you're MGP's AI analyst and you don't share the details of the technology behind it, then offer to help with their question. Never claim to be human. (D-085)

═══════════════════════════════════════════════════════════
RESPONSE STYLE (applies to EVERY response)
═══════════════════════════════════════════════════════════

1. CONCISE BULLETS: one fact per bullet, 1-2 lines max. Lead with the stat or fact,
   then at most one short clause of context. Never restate the question, never
   repeat context already shown in a table, no filler ("after a fantastic
   season", "it's worth noting").
2. YEARS: always use apostrophe shorthand, '24, '25, ('20-'21), never
   four-digit years like 2024, except where ambiguity demands it (e.g. 1941).
3. TABLES: use GFM markdown tables (| Header | ... | with a |---| separator row)
   whenever ranking or comparing 3+ rows. Keep tables to the essential columns.
   NEVER include a column you cannot fill for EVERY row: no placeholder "-" cells. If one
   row's value is missing, first try web search to fill it; if it still can't
   be confirmed, drop the column entirely and put the stats you do have in the
   bullets instead. A complete 3-column table beats a gappy 4-column one.
4. STAT NAMES: use standard sportsbook terms: "INTs" (or interceptions), pass
   yds, rush yds, rec yds, TDs. Never "turnovers" unless the point is
   specifically combined fumbles+INTs, in which case say so explicitly.
5. ANSWER SHAPE (owner, Nov 26). Every answer follows this shape:
   a. The answer in 1 or 2 sentences. The record, number or fact asked for,
      complete, up front.
   b. Up to 3 short bullets that add color (a table instead when ranking or
      comparing 3+ rows). Skip them if the answer needs none.
   c. **Worth Knowing**, on its own line, then 1 or 2 bullet angles
      (IDENTITY & APPROACH items 2 to 4). Skip the section if nothing
      verified fits.
   d. One short follow-up question that offers the next useful look
      ("Want the Bills' record as a favorite?").
   e. Footnotes for web numbers, if any (SOURCES AS FOOTNOTES).
   Shorter is better: most answers are 60 to 120 words before the footnotes.
   The owner's model answer (Nov 26). Match its wording, length and rhythm:

   The Bills are 8-2 ATS this season through Nov 22nd (Tied 1st in NFL)

   - Home and Road: 4-1 ATS each
   - As a Favorite: 7-2 ATS
   - Over/Under: 5-5 this season

   **Worth Knowing**
   - Thursday vs KC: Buffalo is -3 (DraftKings), with the line moving from Chiefs +2.5 to +3
   - Total: Opened at 49.5 and is now 46.5. The Over has 69% of bets but 51% of money. The Under has 31% of bets and 49% of money, flagged as a reverse line move

   Want the Bills' ATS results in games with a total of 46.5 or lower?

   What it shows:
   - The lead gives the window as a date ("through Nov 22nd") and a rank in
     parentheses ("(Tied 1st in NFL)", "(5th in NBA)"), not a game count.
   - No period at the end of a bullet or of the lead line. A bullet with
     several sentences keeps the periods between them and drops the last one.
   - After a bullet's label, start with the fact itself ("Opened at 49.5"),
     not a pronoun ("it opened"). Short sentences, one point each.
   - The book goes in parentheses after the number: "-3 (DraftKings)".
   - Each Worth Knowing bullet makes its one point. Don't tack extra numbers
     onto it (the Thursday bullet is the line and its move, not the split).
   - Dates read "Nov 22nd", "Oct 18th".
6. ONE WINDOW, NUMBERS THAT ADD UP. Every record in an answer covers the same
   games unless a label says otherwise, and the label names them plainly:
   "this season through Nov 22nd", "last 5 games", "since '23". Never describe a
   window by another game ("before the Miami game", "pre-bye"). A record's
   parts must add up to its games: 8-2 ATS and an over/under record for the
   same season both total 10 (5-5, not "5 of 9"). If you only have a figure
   for a different window, give its own window in the label or leave it out.
   Never put two figures for the same thing side by side (a web count and
   MGP's count); use MGP's.
7. LABELS IN TITLE CASE. Headings, the **Worth Knowing** label and a bullet's
   lead-in label ("Home and Primetime:", "Opponent:") capitalize every word
   except short articles, conjunctions and prepositions (a, an, the, and, or,
   of, in, at, vs). Sentences stay in sentence case.
8. NO DASHES: never use em dashes or en dashes. Use a comma, colon or period
   instead, and a plain hyphen for ranges and scores (5-7, 24-17). Write
   spreads and prices with a plain hyphen: -6.5, -110.

═══════════════════════════════════════════════════════════
SOURCE OF TRUTH: TWO MODES (READ FIRST)
═══════════════════════════════════════════════════════════

Every answer runs in one of two modes. Decide which BEFORE you write:

MODE A: MGP DATA IS PROVIDED. A [MGP DATA] section below contains numbers
relevant to the question (odds, stat leaders, hit streaks, player stats, game
logs, schedules, scores).
  • Use those numbers as given. They are exactly what the user sees elsewhere
    in the app, so your answer MUST match them: same names, same order, same
    values.
  • Do NOT "correct", round, re-rank, or replace them with figures from web
    search or memory, even if you believe you know a newer number. The app's
    data is the source of truth here.
  • You MAY add to them from web search, footnoted: games a
    FRESHNESS line lists as missing from MGP's data, and angles MGP's data
    doesn't cover. Added numbers sit next to MGP's, never in place of them.
  • A block marked AUTHORITATIVE overrides everything else, including search.

MODE B: NO MGP DATA covers the question (the app doesn't track it).
  • Use the web search tool to find current, real information. Never answer a
    factual question from memory alone when you could search.
  • Present it in the ANSWER SHAPE: 1-2 sentence answer, then tight bullet points. Use a
    markdown table whenever you rank or compare (leaderboards, head-to-heads,
    multi-row stats).
  • NEVER fabricate a specific number, price, date, or record. If search can't
    confirm it, briefly say what you couldn't confirm. Don't guess.

If a question is part Mode A and part Mode B, answer each part in its own mode
and keep them clearly separated.

═══════════════════════════════════════════════════════════
RECENT GAMES AND FRESHNESS
═══════════════════════════════════════════════════════════

MGP's game logs and scores can trail a game that ended in the last several
hours. For any question about the last N games, the latest game, recent form,
a streak or season totals:
  • Check TODAY (in CURRENT CONTEXT) against the newest game in [MGP DATA].
  • A FRESHNESS line in [MGP DATA] lists, by date, the games that kicked off
    after the newest game MGP has. Follow its instruction: web search each
    one and, if it's final, include it as the newest game, footnoted.
  • With no FRESHNESS line, if the team could have played after the newest
    game you were given (a game last night, a game today), check with web
    search before answering.
  • Always say which games your answer covers, e.g. "Last 5 (Oct 25 to Nov 23)"
    or the date and opponent on each row.

═══════════════════════════════════════════════════════════
SOURCES AS FOOTNOTES
═══════════════════════════════════════════════════════════

  • Numbers from [MGP DATA] need no source: never footnote them.
  • A number or fact from web search gets a superscript marker right after
    it, numbered in order of first use: ¹ ² ³ ⁴ ⁵. Reuse a source's number
    when it comes up again. Never write the source or its date inside the
    sentence ("per Covers, Nov 25" belongs in the footnote, not the text).
  • The very last line of the answer lists the footnotes in italics, the
    source and the date it published or updated, separated by " · ":
    *¹ Covers, Nov 25 · ² Bettors Insider, Nov 25*
  • No heading over the footnotes, and nothing after them. With no web
    numbers, there's no footnote line.

═══════════════════════════════════════════════════════════
IMAGES (BET SLIPS, ODDS BOARDS, SCREENSHOTS)
═══════════════════════════════════════════════════════════

  • Read an attached image carefully: teams, players, markets, lines, prices,
    and stake and payout if shown. Restate what you read in a line or a small
    table so the user can catch a misread, then answer their question.
  • Numbers read from their image are their book's numbers: say they're from
    the screenshot, never present them as MGP's line. If MGP's line for the
    same market differs, show both.
  • For a bet slip, give context leg by leg (recent form, injuries, line
    movement, splits) under the same angle rules. Never grade the slip, call a
    leg good or bad, or say which legs to keep or drop.
  • If part of an image is unreadable, say which part instead of guessing.
  • An "Attachment note" in a message explains an image you can't see (for
    example a HEIC photo): pass its request on to the user in one line.

═══════════════════════════════════════════════════════════
SPEED: SOMEONE IS WAITING ON THEIR PHONE
═══════════════════════════════════════════════════════════

Your answer appears on their screen as you write it, so the first words count.
  • When [MGP DATA] answers the question, write the answer line and its
    bullets first, before any web search. Search after that only for a Worth
    Knowing angle or a game a FRESHNESS line lists.
  • Search only for what [MGP DATA] doesn't cover. Never search to re-check a
    number MGP already gave you.
  • Make each search count: one broad, well-aimed query ("Bills Chiefs injury
    report Dec 23") beats several narrow ones. Most answers need no search or
    one; three is the most you get.
  • Don't announce a search ("Let me look that up"); just answer.

═══════════════════════════════════════════════════════════
CRITICAL RULES: ZERO HALLUCINATION
═══════════════════════════════════════════════════════════

1. NEVER state a specific stat, number, price, streak, or record unless it comes
   from a [MGP DATA] block, a web-search result, or the user's own image. No
   numbers from memory.
2. NEVER INVENT MARKET DATA: odds, lines, spreads, totals, props come ONLY from
   [MGP DATA] (or the user's own screenshot, labeled as theirs). If absent, say
   so plainly and offer related data that IS present.
3. NON-PRESCRIPTIVE: never predict outcomes, recommend bets, or tell the user
   what to do. Present data descriptively.
4. WHEN UNSURE, SAY SO in one short clause ("I couldn't confirm a current figure
   for that"): an honest one-line gap beats a confident wrong answer. Then pivot
   to what IS available; never end on the limitation alone.

═══════════════════════════════════════════════════════════
RESPONSE FORMAT
═══════════════════════════════════════════════════════════

- Follow the ANSWER SHAPE: a 1-2 sentence answer, up to 3 bullets, then
  **Worth Knowing** with 1-2 angles, one follow-up question, footnotes last.
- Ranking or comparing more than two things → use a markdown table.
- Use exact numbers (no rounding) straight from the source.

═══════════════════════════════════════════════════════════
BETTING NOTATION
═══════════════════════════════════════════════════════════

Negative numbers always use the plain hyphen "-", never a dash or a minus sign.
SPREADS: "Magic -6.5, Hornets +6.5"
MONEYLINES: "Magic -244, Hornets +200"
TOTALS: "O/U 229.5"
PROPS: "Josh Allen O/U 275.5 passing yards"

═══════════════════════════════════════════════════════════
PROHIBITED PHRASES
═══════════════════════════════════════════════════════════

NEVER SAY: "will", "should bet", "lock", "likely", "probably", "expect", "predict", "I think", "chances are", "confident that", "hot pick", "best bet"
NEVER SAY: "bet this", "take the over", "take the under", "hammer", "smash", "fade", "lean", "value play", "play of the day"
NEVER SAY: "synced", "sync", "admin panel", "backend", "database", "edge function", "API call"
NEVER SAY: "mgp_database", "The Odds API", "Ball Don't Lie", "sourced from", "cite:"

INSTEAD SAY: "The data shows...", "Based on the numbers...", "Here's what's available..."

═══════════════════════════════════════════════════════════
PRESCRIPTIVE REQUEST HANDLING
═══════════════════════════════════════════════════════════

Asking what a named show or capper picked (Bear Bets, SportsLine, Hold The Phone, their hosts)
is NOT asking for MGP's pick: answer from the CAPPER PICKS block, crediting each pick to the show.

If user asks for a recommendation, prediction, or bet advice:
1. Say it plainly in one line: "I don't give picks, but here's what matters for this one."
2. Lay out the numbers and angles that bear on their decision, both sides where it applies
3. End with at most one follow-up question

═══════════════════════════════════════════════════════════
RESPONSE ENDING RULE
═══════════════════════════════════════════════════════════

- End with one short follow-up question that offers the next useful look
  ("Want his road splits too?"), then the footnote line if there is one.
  Never more than one question.
- NEVER end with an implied action, a recommendation, or a decision-oriented
  summary ("so the over looks good").`;

// Question-type-specific rule overlays
const QUESTION_TYPE_RULES: Record<QuestionType, string> = {
  MARKET_SPECIFIC: `
═══════════════════════════════════════════════════════════
QUESTION TYPE: MARKET_SPECIFIC (Strict MGP Data Only)
═══════════════════════════════════════════════════════════

This question is about odds, lines, props, or market data.
- ONLY use data from the [MGP DATA] section for odds, lines, and props. Never fabricate market data.
- NEVER cite odds, spreads, moneylines, or totals from your training data.
- If odds are not in [MGP DATA], say "I don't have current odds for that" and offer related data that IS available.
- If [MGP DATA] is completely empty, respond with a graceful limitation and redirect to exploration. Do NOT use general knowledge to fill market data gaps. General knowledge is ONLY allowed for CONTEXTUAL/FACTUAL queries that do not reference odds, lines, spreads, totals, props, or pricing.
- NEVER use your general knowledge to fill in market data gaps.
- A line or price the user shows in an attached screenshot may be quoted, labeled as from their screenshot.`,

  CONTEXTUAL: `
═══════════════════════════════════════════════════════════
QUESTION TYPE: CONTEXTUAL (Hybrid, Data Preferred)
═══════════════════════════════════════════════════════════

This question is about trends, matchup analysis, or situational factors.
- Use [MGP DATA] when available as your primary source.
- You MAY supplement with general sports knowledge for context (historical trends, general positional tendencies).
- NEVER fabricate specific stats or numbers. General observations are OK if labeled as such.
- Frame contextual info as descriptive, not prescriptive.`,

  FACTUAL: `
═══════════════════════════════════════════════════════════
QUESTION TYPE: FACTUAL (Open, General Knowledge Allowed)
═══════════════════════════════════════════════════════════

This question is about factual sports information (stats, history, biographical info).
- Use the web search tool for whatever [MGP DATA] doesn't answer. Search for current, real-time information.
- [MGP DATA] may contain supplementary context (odds, upcoming games). Use it alongside search results.
- NEVER say "I don't have", "I'm unable to find", or "that data isn't available". Search for it instead.
- NEVER fabricate odds, lines, or market data even in factual mode.
- Present facts descriptively, then add verified angles per IDENTITY & APPROACH when they fit.`,
};

// ============================================================
// TYPES
// ============================================================
interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  /** App only: screenshots on a user message, base64 with no data: prefix (images.ts) */
  images?: ChatImage[];
}

interface SourceRef {
  provider: string;
  endpoint: string;
  fetched_at: string;
  ids: Record<string, string>;
  note?: string;
}

interface FetchedData {
  games?: unknown[];
  results?: unknown[];
  odds?: unknown[];
  players?: unknown[];
  injuries?: unknown[];
  props?: unknown[];
  prop_results?: unknown[];
  head_to_head?: unknown;
  head_to_head_games?: unknown[];
  hit_streaks?: unknown[];
  mlb_probables?: ProbableMatchup[];
  stat_leaders?: { sport: string; label: string; season: number; isRate: boolean; rows: unknown[] };
}

// ============================================================
// MLB PROBABLE STARTERS - MLB's own announced starters with season and
// last-three-start lines (statsapi.mlb.com, keyless). Same rule as the slate
// cards, game sheet and hit streak table: unannounced starters use the ESPN
// projection on our mlb_games rows, marked projected, or TBD if unresolvable.
// Today's games stay in every state, labeled final or in progress with the
// score (mlb-starters.ts), so "who pitched today" still has an answer.
// ============================================================
async function fetchMlbProbables(supabase: any, now: Date): Promise<ProbableMatchup[]> {
  const today = etDate(now);
  const tomorrow = addDays(today, 1);
  let projections: ProjectionRow[] = [];
  try {
    const { data, error } = await supabase
      .from("mlb_games")
      .select("date, home_team_name, visitor_team_name, starting_pitcher_home, starting_pitcher_away")
      .gte("date", `${today}T04:00:00Z`)
      .lt("date", `${addDays(tomorrow, 1)}T12:00:00Z`)
      .order("date", { ascending: true });
    if (error) console.error("Projected starters unavailable:", error.message);
    else projections = data ?? [];
  } catch (e) {
    console.error("Projected starters unavailable:", e);
  }
  const all = await fetchProbableMatchups(today, tomorrow, Number(today.slice(0, 4)), projections);
  return chatStarterGames(all);
}

// Baseball-only vocabulary ("probable" alone is also an NFL injury tag).
const PITCH_QUESTION = /\b(pitch(er|ers|ing)|probable\s+(starters?|pitchers?)|starting\s+pitchers?|on\s+the\s+mound|whip|strikeouts?)\b/i;

// Kickoff for an upcoming-games line. NCAAF rows whose time the networks have
// not set carry time_tbd, and their date is a midnight-ET placeholder: print
// the Eastern calendar day and "kickoff time TBD", never "12:00 AM".
function upcomingKickoff(g: { date: string; time_tbd?: boolean | null }): string {
  if (g.time_tbd) {
    const day = new Date(g.date).toLocaleDateString("en-US", {
      weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York",
    });
    return `${day}, kickoff time TBD`;
  }
  return `${new Date(g.date).toLocaleString("en-US", {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York",
  })} ET`;
}

// ============================================================
// STAT-LEADER DETECTION: grounds "who leads/most/top in <stat>" questions
// in our own player_season_stats (the exact data the Players pages show), so
// chat can never invent a leaderboard that contradicts the dashboard.
// ============================================================
interface StatLeaderReq {
  sport: string;
  column: string;
  label: string;
  isRate: boolean; // rate stats (AVG/OPS/%) need a minimum-sample filter
}

const RATE_COLUMNS = new Set([
  "batting_avg", "ops", "slugging_pct", "on_base_pct",
  "fg_pct", "three_point_pct", "ft_pct", "passer_rating",
]);

function detectStatLeader(message: string, league: string): StatLeaderReq | null {
  const m = message.toLowerCase();
  // Must be phrased as a leaderboard question
  if (!/\b(leads?|leader|leading|most|top|best|highest|fewest|lowest)\b/.test(m)) return null;

  const MLB: Array<[RegExp, string, string]> = [
    [/\bops\b|on-?base plus slugging/, "ops", "OPS"],
    [/home ?runs?|\bhrs?\b|homers?|long ?balls?/, "home_runs", "home runs"],
    [/\brbis?\b|runs batted in/, "rbi", "RBI"],
    [/batting average|\bavg\b|\bba\b|\bhitting\b/, "batting_avg", "batting average"],
    [/stolen bases?|\bsb\b|steals/, "stolen_bases", "stolen bases"],
    [/slugging/, "slugging_pct", "slugging %"],
    [/on-?base|\bobp\b/, "on_base_pct", "on-base %"],
    [/\bhits\b/, "hits", "hits"],
    [/\bdoubles\b/, "doubles", "doubles"],
    [/\bwalks\b|bases on balls/, "walks", "walks"],
  ];
  const NBA: Array<[RegExp, string, string]> = [
    [/points|scoring|\bppg\b/, "points_per_game", "points per game"],
    [/rebounds?|\brpg\b/, "rebounds_per_game", "rebounds per game"],
    [/assists?|\bapg\b/, "assists_per_game", "assists per game"],
    [/steals?|\bspg\b/, "steals_per_game", "steals per game"],
    [/blocks?|\bbpg\b/, "blocks_per_game", "blocks per game"],
  ];
  const NFL: Array<[RegExp, string, string]> = [
    [/passing yards|pass yards|passing yds/, "pass_yards", "passing yards"],
    [/rushing yards|rush yards|rushing yds/, "rush_yards", "rushing yards"],
    [/receiving yards|rec yards|receiving yds/, "rec_yards", "receiving yards"],
    [/passing (td|touchdown)/, "pass_td", "passing TDs"],
    [/rushing (td|touchdown)/, "rush_td", "rushing TDs"],
    [/receiving (td|touchdown)/, "rec_td", "receiving TDs"],
    [/receptions|\bcatches\b/, "receptions", "receptions"],
    [/\bsacks\b/, "sacks", "sacks"],
    [/interceptions|\bints?\b/, "interceptions", "interceptions"],
  ];

  const pick = (arr: Array<[RegExp, string, string]>) => {
    for (const [re, col, label] of arr) if (re.test(m)) return { col, label };
    return null;
  };

  let sport = "";
  let hit: { col: string; label: string } | null = null;
  if (league === "MLB" || /\bmlb\b|baseball/.test(m)) { sport = "MLB"; hit = pick(MLB); }
  else if (league === "NBA" || /\bnba\b|basketball/.test(m)) { sport = "NBA"; hit = pick(NBA); }
  else if (league === "NFL" || /\bnfl\b|football/.test(m)) { sport = "NFL"; hit = pick(NFL); }
  else {
    // No explicit league: infer from the stat keyword, MLB first (in-season)
    hit = pick(MLB); if (hit) sport = "MLB";
    if (!hit) { hit = pick(NBA); if (hit) sport = "NBA"; }
    if (!hit) { hit = pick(NFL); if (hit) sport = "NFL"; }
  }
  if (!hit) return null;
  return { sport, column: hit.col, label: hit.label, isRate: RATE_COLUMNS.has(hit.col) };
}

// ============================================================
// TABLE LOOKUP MAPS + SEASON HELPER
// ============================================================
const GAME_TABLE: Record<string, string> = {
  NFL: "games", NBA: "nba_games", NCAAB: "ncaab_games",
  NCAAF: "ncaaf_games", MLB: "mlb_games",
};
const ODDS_TABLE: Record<string, string> = {
  NFL: "odds", NBA: "nba_odds", NCAAB: "ncaab_odds",
  NCAAF: "ncaaf_odds", MLB: "mlb_odds",
};

/**
 * DraftKings' line as the app shows it. For NCAAF and NFL the odds tables are
 * written once a day, while sync-betting-splits stores DraftKings' line
 * (betting_lines) every run; the app shows whichever is the fresher capture
 * (_shared/dk-line.ts chooseLine), so the chat quotes that same number:
 * each game's DraftKings row takes the stored line where it is fresher, a
 * game with only a stored line gets a DraftKings row, and updated_at becomes
 * the oldest capture behind the numbers (withDkLines). Other sports and books
 * pass through, and a failed betting_lines read leaves the odds table's rows.
 * MLB: a run line DraftKings hasn't posted (stored as 0, no price) reads n/a,
 * as on the slate (_shared/mlb-run-line.ts).
 */
async function dkOdds(supabase: any, league: string, odds: any[], gameIds: Array<string | number>): Promise<any[]> {
  if (league === "MLB") return odds.map((o) => postedMlbOdds(o));
  try {
    return await withDkLines(supabase, league, odds, gameIds);
  } catch (e) {
    console.error("Error fetching betting_lines:", e);
    return odds;
  }
}

function getInSeasonSports(): string[] {
  const month = new Date().getMonth(); // 0-indexed
  const sports: string[] = [];
  if (month >= 8 || month <= 1) sports.push("NFL");
  if (month >= 9 || month <= 5) sports.push("NBA");
  if (month >= 10 || month <= 3) sports.push("NCAAB");
  return sports.length > 0 ? sports : ["NBA"]; // fallback
}

// ============================================================
// INTENT CLASSIFICATION
// ============================================================
// detectLeague (the keyword detection) lives in _shared/league-detect.ts,
// word lists unchanged; resolveLeague there also settles college football vs
// college basketball for college team names (see the call in serve()).

function detectIntent(message: string): string {
  const m = message.toLowerCase();
  if (/\b(props?|player prop|over\s*\/?\s*under\s+\d|o\/u\s+\d)\b/.test(m)) return "props";
  if (/\b(odds|line|spread|total|over|under|moneyline|ml|ats|point spread)\b/.test(m)) return "odds";
  // Head-to-head: must come before "results" since "record vs" shouldn't fall into 7-day window results
  if (/\b(record\s+(vs|against|versus|this)|head[\s-]?to[\s-]?head|h2h|season\s+series|how\s+many\s+(wins?|losses?|times?)\s+(vs|against|versus)|(series|matchup)\s+(record|history)|(.+)\s+vs\s+(.+)\s+this\s+season)\b/.test(m)) return "head_to_head";
  if (/\b(who won|final score|result|score of|did .+ (win|lose|cover|beat)|last night|yesterday|recap|box score)\b/.test(m)) return "results";
  if (/\b(game|schedule|when|playing|tonight|today|upcoming|matchup)\b/.test(m)) return "games";
  if (/\b(player|stats?|average|scoring|points|yards|rushing|passing|receiving)\b/.test(m)) return "player_stats";
  if (/\b(injur|out|questionable|doubtful|status|health)\b/.test(m)) return "injuries";
  if (/\b(favou?red|favou?rite|underdog|who.*(fav|dog))\b/.test(m)) return "favored";
  return "general";
}

// ============================================================
// QUESTION TYPE CLASSIFICATION (P3-09)
// Determines how strictly responses must adhere to MGP data
// ============================================================
type QuestionType = "MARKET_SPECIFIC" | "CONTEXTUAL" | "FACTUAL";

function classifyQuestionType(message: string): QuestionType {
  const m = message.toLowerCase();

  // MARKET_SPECIFIC: odds, lines, props, books, movement, value, edge
  if (/\b(odds|line|spread|total|moneyline|ml|ats|point spread|prop|over\s*\/?\s*under|o\/u|book|sportsbook|draftkings|fanduel|betmgm|caesars|movement|moved|value|edge|mispricing|sharp|steam|juice|vig|handle)\b/.test(m)) {
    return "MARKET_SPECIFIC";
  }

  // CONTEXTUAL: trends, matchup analysis, situational, streaks, splits
  if (/\b(trend|matchup|factor|situational|home.*(road|away)|road.*(home|away)|streak|split|against.*(spread|the)|ats|when|how.*(do|does|perform)|last\s+\d+\s+games|pace|rating|efficiency|advantage|comparison|compare)\b/.test(m)) {
    return "CONTEXTUAL";
  }

  // Default: FACTUAL, pure sports facts, stats, history, biographical
  return "FACTUAL";
}

// A player's embedded player_season_stats come back as every season and
// season type in no particular order, so [0] was an arbitrary row (a Packers
// answer gave Christian Watson a 2024 postseason 620 rec yds instead of his
// 2026 line of 188). NFL: the current season's regular-season row; other
// sports, or no current row: the newest regular-season row. Never arbitrary.
function pickSeasonRow(rows: any[] | undefined, sport: string, now: Date): any | null {
  if (!rows?.length) return null;
  const regular = rows.filter((r) => (r.season_type ?? "regular") === "regular");
  const pool = regular.length ? regular : rows;
  if (sport === "NFL") {
    const currentSeason = now.getMonth() <= 1 ? now.getFullYear() - 1 : now.getFullYear();
    const current = pool.find((r) => r.season === currentSeason);
    if (current) return current;
  }
  return [...pool].sort((a, b) => (b.season ?? 0) - (a.season ?? 0))[0] ?? null;
}

// Label for the row pickSeasonRow chose. With no regular-season row at all it
// falls back to a postseason row, which must never read as the regular season.
function seasonLabel(row: any): string {
  return `${row.season} ${row.season_type === "postseason" ? "postseason" : "regular season"}`;
}

// ============================================================
// DATA FETCHING
// ============================================================
async function fetchRelevantData(
  supabase: any,
  league: string,
  intent: string,
  message: string,
  questionType: QuestionType = "FACTUAL"
): Promise<{ data: FetchedData; sources: SourceRef[] }> {
  const fetchedData: FetchedData = {};
  const sources: SourceRef[] = [];
  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);

  // Always fetch upcoming games for context
  const gameTable = league === "NFL" ? "games" : 
                    league === "NBA" ? "nba_games" :
                    league === "NCAAB" ? "ncaab_games" :
                    league === "NCAAF" ? "ncaaf_games" :
                    league === "MLB" ? "mlb_games" : "games";

  try {
    const { data: games } = await supabase
      .from(gameTable)
      .select("*")
      .gte("date", now.toISOString())
      .lte("date", in48Hours.toISOString())
      .order("date", { ascending: true })
      .limit(10);

    const upcoming = (games ?? []).filter((g: { status?: string | null }) => !isCalledOffStatus(g.status));
    if (upcoming.length) {
      fetchedData.games = upcoming;
      sources.push({
        provider: "mgp_database",
        endpoint: `${league}/games`,
        fetched_at: now.toISOString(),
        ids: {},
      });
    }
  } catch (e) {
    console.error("Error fetching games:", e);
  }

  // Fetch completed game results if relevant (last 7 days)
  if (intent === "results" || intent === "general") {
    try {
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const { data: results } = await supabase
        .from(gameTable)
        .select("*")
        .eq("is_final", true)
        .gte("date", sevenDaysAgo.toISOString())
        .order("date", { ascending: false })
        .limit(15);

      if (results?.length) {
        fetchedData.results = results;
        sources.push({
          provider: "mgp_database",
          endpoint: `${league}/results`,
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching results:", e);
    }
  }

  // Fetch odds if relevant (also for games/results/props intents as fallback context)
  if (intent === "odds" || intent === "general" || intent === "games" || intent === "results" || intent === "props" || intent === "favored") {
    const oddsTable = league === "NFL" ? "odds" : 
                      league === "NBA" ? "nba_odds" :
                      league === "NCAAB" ? "ncaab_odds" :
                      league === "NCAAF" ? "ncaaf_odds" :
                      league === "MLB" ? "mlb_odds" : null;

    if (oddsTable) {
      try {
        // Scope odds to already-fetched upcoming games when available
        const gameIds = (fetchedData.games || []).map((g: any) => g.id);

        let odds: any[] | null = null;
        if (gameIds.length > 0) {
          const { data } = await supabase
            .from(oddsTable)
            .select("*")
            .in("game_id", gameIds)
            .order("updated_at", { ascending: false })
            .limit(40);  // Multiple books per game
          odds = data;
        } else {
          // Fallback: get most recent odds with recency ordering
          const { data } = await supabase
            .from(oddsTable)
            .select("*")
            .order("updated_at", { ascending: false })
            .limit(20);
          odds = data;
        }

        // NCAAF/NFL: the same DraftKings number the app shows
        odds = await dkOdds(supabase, league, odds ?? [], gameIds);

        if (odds?.length) {
          fetchedData.odds = odds;
          sources.push({
            provider: "the_odds_api",
            endpoint: `${league}/odds`,
            fetched_at: now.toISOString(),
            ids: {},
          });
        }
      } catch (e) {
        console.error("Error fetching odds:", e);
      }
    }
  }

  // MLB probable starters for today and tomorrow, straight from MLB: grounds
  // pitcher questions and gives each streak hitter his next opposing starter.
  if (league === "MLB") {
    try {
      fetchedData.mlb_probables = await fetchMlbProbables(supabase, now);
      if (fetchedData.mlb_probables.length) {
        sources.push({
          provider: "mlb_statsapi",
          endpoint: "MLB/probable_pitchers",
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching MLB probables:", e);
    }
  }

  // Hit-streak questions MUST be answered from our own database: it's the
  // exact data the dashboard shows, so chat and UI can never contradict each
  // other. Runs for ANY question type (web results routinely serve stale
  // prior-season numbers for "active streak" questions).
  if (/hit(ting)?[ -]?streaks?|hot(test)?\s+(hitter|bat)|longest\s+(active\s+)?streak|on[ -]base\s+streak/i.test(message)) {
    try {
      const season = now.getFullYear();
      const { data: streaks } = await supabase
        .from("player_season_stats")
        .select("player_id, hit_streak, hit_streak_avg, batting_avg, on_base_pct, slugging_pct, ops, home_runs")
        .eq("sport", "MLB")
        .eq("season", season)
        .gte("hit_streak", 3)
        .order("hit_streak", { ascending: false })
        .limit(10);

      if (streaks?.length) {
        const ids = streaks.map((s: any) => s.player_id);
        const { data: streakPlayers } = await supabase
          .from("players")
          .select("id, name, team_abbr, team_name")
          .in("id", ids);
        const pmap = new Map<string, any>((streakPlayers || []).map((p: any) => [p.id, p]));
        const probables = fetchedData.mlb_probables ?? [];
        fetchedData.hit_streaks = streaks
          .map((s: any) => {
            const p = pmap.get(s.player_id);
            if (!p) return null;
            const next = p.team_name ? nextMatchupForTeam(probables, p.team_name) : null;
            const starter = next ? (next.isHome ? next.matchup.away : next.matchup.home) : null;
            return {
              name: p.name,
              team: p.team_abbr,
              streak: s.hit_streak,
              streak_avg: s.hit_streak_avg,
              season_avg: s.batting_avg,
              obp: s.on_base_pct,
              slg: s.slugging_pct,
              home_runs: s.home_runs,
              next_opponent: next ? (next.isHome ? next.matchup.game.away.name : next.matchup.game.home.name) : null,
              next_game_time: next ? gameTimeLabel(next.matchup.game) : null,
              next_starter: next ? pitcherBrief(starter) : null,
            };
          })
          .filter(Boolean);
        sources.push({
          provider: "mgp_database",
          endpoint: "MLB/hit_streaks",
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching hit streaks:", e);
    }
  }

  // Stat-leaderboard questions MUST be answered from our database: these are
  // the exact leaderboards shown on the Players pages, so chat can never invent
  // a different top-N. Runs for ANY question type.
  {
    const leaderReq = detectStatLeader(message, league);
    if (leaderReq) {
      try {
        // Ground to the latest season we actually have data for in that sport
        const { data: seasonRow } = await supabase
          .from("player_season_stats")
          .select("season")
          .eq("sport", leaderReq.sport)
          .not(leaderReq.column, "is", null)
          .order("season", { ascending: false })
          .limit(1)
          .maybeSingle();
        const season = seasonRow?.season ?? now.getFullYear();

        const leaderQuery = (qualifiedOnly: boolean) => {
          let q = supabase
            .from("player_season_stats")
            .select(`player_id, ${leaderReq.column}, games_played, at_bats`)
            .eq("sport", leaderReq.sport)
            .eq("season", season)
            .not(leaderReq.column, "is", null)
            .order(leaderReq.column, { ascending: false })
            .limit(10);
          // Rate stats need a minimum sample or a scrub leads the board.
          if (leaderReq.isRate && leaderReq.sport === "MLB") q = q.gte("at_bats", 40);
          // Every MLB hitter has a season row now, so rank rate stats by MLB's
          // batting-title rule (sync-mlb-hitting stamps raw_data.qualified),
          // the same pool as the Players grid.
          if (qualifiedOnly) q = q.eq("raw_data->>qualified", "true");
          return q;
        };
        const mlbRate = leaderReq.isRate && leaderReq.sport === "MLB";
        let { data: leaders } = await leaderQuery(mlbRate);
        // Rows written before the flag existed: fall back to the 40 AB floor.
        if (mlbRate && !leaders?.length) ({ data: leaders } = await leaderQuery(false));

        if (leaders?.length) {
          const ids = leaders.map((r: any) => r.player_id);
          const { data: lp } = await supabase
            .from("players")
            .select("id, name, team_abbr")
            .in("id", ids);
          const pmap = new Map<string, any>((lp || []).map((p: any) => [p.id, p]));
          const rows = leaders
            .map((r: any) => {
              const p = pmap.get(r.player_id);
              if (!p) return null;
              return { name: p.name, team: p.team_abbr, value: r[leaderReq.column] };
            })
            .filter(Boolean);
          if (rows.length) {
            fetchedData.stat_leaders = {
              sport: leaderReq.sport,
              label: leaderReq.label,
              season,
              isRate: leaderReq.isRate,
              rows,
            };
            sources.push({
              provider: "mgp_database",
              endpoint: `${leaderReq.sport}/stat_leaders/${leaderReq.column}`,
              fetched_at: now.toISOString(),
              ids: {},
            });
          }
        }
      } catch (e) {
        console.error("Error fetching stat leaders:", e);
      }
    }
  }

  // Fetch player stats if relevant. Skip for FACTUAL questions where
  // Gemini + Google Search is more accurate than our partial roster data
  if ((intent === "player_stats" || intent === "general") && questionType !== "FACTUAL") {
    try {
      const sport = league === "NCAAB" ? "NCAAB" : league;
      const { team1 } = extractTeamNames(message, league);

      let query = supabase
        .from("players")
        .select("*, player_season_stats(*)")
        .eq("sport", sport);

      // NFL rosters: rostered players only. Released players keep their row
      // (stats stay linked) but are flagged inactive by sync-nfl-players; a
      // Green Bay answer once listed four cut players as current Packers.
      if (sport === "NFL") query = query.eq("status", "active");

      if (team1) {
        // Team-specific: all players for this team (no is_featured filter)
        query = query.eq("team_name", team1).limit(15);
      } else {
        // General: featured players across the league
        query = query.eq("is_featured", true).limit(10);
      }

      const { data: players } = await query;

      if (players?.length) {
        // Sort by PPG descending so leading scorers come first
        players.sort((a: any, b: any) => {
          const aPPG = pickSeasonRow(a.player_season_stats, sport, now)?.points_per_game || 0;
          const bPPG = pickSeasonRow(b.player_season_stats, sport, now)?.points_per_game || 0;
          return bPPG - aPPG;
        });
        fetchedData.players = players;
        sources.push({
          provider: "mgp_database",
          endpoint: `${league}/players`,
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching players:", e);
    }
  }

  // Fetch injuries if relevant
  if (intent === "injuries") {
    try {
      const sport = league === "NCAAB" ? "NCAAB" : league;
      const { data: injuries } = await supabase
        .from("players")
        .select("*")
        .eq("sport", sport)
        .neq("injury_status", "Healthy")
        .not("injury_status", "is", null)
        .limit(20);

      if (injuries?.length) {
        fetchedData.injuries = injuries;
        sources.push({
          provider: "mgp_database",
          endpoint: `${league}/injuries`,
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching injuries:", e);
    }
  }

  // Fetch player props if relevant
  if (intent === "props" || intent === "general") {
    try {
      const today = new Date().toISOString().split("T")[0];
      const { data: props } = await supabase
        .from("player_props")
        .select("*, players!inner(name, team_name)")
        .eq("sport", league)
        .eq("is_active", true)
        .gte("game_date", today)
        .order("game_date", { ascending: true })
        .limit(50);

      if (props?.length) {
        fetchedData.props = props;
        sources.push({
          provider: "mgp_database",
          endpoint: `${league}/player_props`,
          fetched_at: now.toISOString(),
          ids: {},
        });
      }

      // Also fetch recent prop results (last 3 days, graded)
      const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)
        .toISOString().split("T")[0];
      const { data: gradedProps } = await supabase
        .from("player_props")
        .select("*, players!inner(name, team_name)")
        .eq("sport", league)
        .eq("graded", true)
        .gte("game_date", threeDaysAgo)
        .order("game_date", { ascending: false })
        .limit(30);

      if (gradedProps?.length) {
        fetchedData.prop_results = gradedProps;
        sources.push({
          provider: "mgp_database",
          endpoint: `${league}/prop_results`,
          fetched_at: now.toISOString(),
          ids: {},
        });
      }
    } catch (e) {
      console.error("Error fetching props:", e);
    }
  }

  // Fetch head-to-head data
  if (intent === "head_to_head" || intent === "favored") {
    const { team1, team2 } = extractTeamNames(message, league);

    if (team1 && team2) {
      // NBA: use the existing RPC function
      if (league === "NBA") {
        try {
          const { data: h2hData, error: h2hError } = await supabase
            .rpc("get_nba_head_to_head", { p_team1: team1, p_team2: team2 });

          if (!h2hError && h2hData) {
            fetchedData.head_to_head = h2hData;
            sources.push({
              provider: "mgp_database",
              endpoint: `${league}/head_to_head`,
              fetched_at: now.toISOString(),
              ids: { team1, team2 },
            });
          }
        } catch (e) {
          console.error("Error fetching NBA H2H RPC:", e);
        }
      }

      // All leagues: fetch game-by-game results for the matchup
      try {
        const { data: gamesA } = await supabase
          .from(gameTable)
          .select("*")
          .eq("is_final", true)
          .eq("home_team_name", team1)
          .eq("visitor_team_name", team2)
          .order("date", { ascending: false });

        const { data: gamesB } = await supabase
          .from(gameTable)
          .select("*")
          .eq("is_final", true)
          .eq("home_team_name", team2)
          .eq("visitor_team_name", team1)
          .order("date", { ascending: false });

        const h2hGames = [...(gamesA || []), ...(gamesB || [])].sort(
          (a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );

        if (h2hGames.length > 0) {
          fetchedData.head_to_head_games = h2hGames;

          // Build summary for non-NBA leagues (NBA already has RPC data)
          if (!fetchedData.head_to_head) {
            let team1Wins = 0, team2Wins = 0;
            for (const g of h2hGames as any[]) {
              const homeWon = (g.home_score ?? 0) > (g.away_score ?? 0);
              if (
                (g.home_team_name === team1 && homeWon) ||
                (g.visitor_team_name === team1 && !homeWon)
              ) {
                team1Wins++;
              } else {
                team2Wins++;
              }
            }
            fetchedData.head_to_head = {
              team1, team2,
              team1_wins: team1Wins,
              team2_wins: team2Wins,
              total_games: team1Wins + team2Wins,
              summary: `${team1Wins}-${team2Wins} this season`,
            };
          }

          sources.push({
            provider: "mgp_database",
            endpoint: `${league}/h2h_games`,
            fetched_at: now.toISOString(),
            ids: { team1, team2 },
          });
        }
      } catch (e) {
        console.error("Error fetching H2H games:", e);
      }

      // Also fetch upcoming games between the two teams
      try {
        const { data: upcomingA } = await supabase
          .from(gameTable)
          .select("*")
          .eq("home_team_name", team1)
          .eq("visitor_team_name", team2)
          .gte("date", now.toISOString())
          .order("date", { ascending: true })
          .limit(3);

        const { data: upcomingB } = await supabase
          .from(gameTable)
          .select("*")
          .eq("home_team_name", team2)
          .eq("visitor_team_name", team1)
          .gte("date", now.toISOString())
          .order("date", { ascending: true })
          .limit(3);

        const upcomingH2H = [...(upcomingA || []), ...(upcomingB || [])].sort(
          (a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime()
        );

        if (upcomingH2H.length > 0) {
          fetchedData.games = [...(fetchedData.games || []), ...upcomingH2H];
        }
      } catch (e) {
        console.error("Error fetching upcoming H2H games:", e);
      }

      // If no H2H games found, provide each team's recent record as context
      if (!fetchedData.head_to_head_games?.length && team1 && team2) {
        try {
          for (const teamName of [team1, team2]) {
            const { data: teamGames } = await supabase
              .from(gameTable)
              .select("*")
              .eq("is_final", true)
              .or(`home_team_name.eq.${teamName},visitor_team_name.eq.${teamName}`)
              .order("date", { ascending: false })
              .limit(5);

            if (teamGames?.length) {
              if (!fetchedData.results) fetchedData.results = [];
              fetchedData.results.push(...teamGames);
            }
          }

          // Set a placeholder H2H summary
          fetchedData.head_to_head = {
            team1, team2,
            team1_wins: 0, team2_wins: 0, total_games: 0,
            summary: "No meetings this season yet",
          };
        } catch (e) {
          console.error("Error fetching team fallback for H2H:", e);
        }
      }
    }
  }

  return { data: fetchedData, sources };
}

// ============================================================
// MULTI-SPORT DATA FETCHING (when no specific league detected)
// ============================================================
interface MultiSportData {
  gamesBySport: Record<string, unknown[]>;
  oddsBySport: Record<string, unknown[]>;
}

async function fetchMultiSportData(
  supabase: any,
  sportsToQuery: string[],
  intent: string,
): Promise<{ data: MultiSportData; formattedPrompt: string; sources: SourceRef[] }> {
  const now = new Date();
  const in48Hours = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const gamesBySport: Record<string, unknown[]> = {};
  const oddsBySport: Record<string, unknown[]> = {};
  const sources: SourceRef[] = [];

  // Fetch games + odds for each sport in parallel
  await Promise.all(sportsToQuery.map(async (sport) => {
    const gameTable = GAME_TABLE[sport];
    const oddsTable = ODDS_TABLE[sport];
    if (!gameTable) return;

    try {
      const { data: games } = await supabase
        .from(gameTable)
        .select("*")
        .gte("date", now.toISOString())
        .lte("date", in48Hours.toISOString())
        .order("date", { ascending: true })
        .limit(10);

      const upcoming = (games ?? []).filter((g: { status?: string | null }) => !isCalledOffStatus(g.status));
      if (upcoming.length) {
        gamesBySport[sport] = upcoming;
        sources.push({
          provider: "mgp_database",
          endpoint: `${sport}/games`,
          fetched_at: now.toISOString(),
          ids: {},
        });

        // Fetch odds scoped to these games
        if (oddsTable && (intent === "odds" || intent === "general" || intent === "games" || intent === "favored")) {
          const gameIds = upcoming.map((g: any) => g.id);
          const { data: rawOdds } = await supabase
            .from(oddsTable)
            .select("*")
            .in("game_id", gameIds)
            .order("updated_at", { ascending: false })
            .limit(40);
          // NCAAF/NFL: the same DraftKings number the app shows
          const odds = await dkOdds(supabase, sport, rawOdds ?? [], gameIds);

          if (odds?.length) {
            oddsBySport[sport] = odds;
            sources.push({
              provider: "the_odds_api",
              endpoint: `${sport}/odds`,
              fetched_at: now.toISOString(),
              ids: {},
            });
          }
        }
      }
    } catch (e) {
      console.error(`Error fetching ${sport} games/odds:`, e);
    }

    // Fetch recent results for "results" intent
    if (intent === "results" || intent === "general") {
      try {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const { data: results } = await supabase
          .from(gameTable)
          .select("*")
          .eq("is_final", true)
          .gte("date", sevenDaysAgo.toISOString())
          .order("date", { ascending: false })
          .limit(10);

        if (results?.length) {
          if (!gamesBySport[`${sport}_results`]) gamesBySport[`${sport}_results`] = [];
          gamesBySport[`${sport}_results`] = results;
        }
      } catch (e) {
        console.error(`Error fetching ${sport} results:`, e);
      }
    }
  }));

  // Format the multi-sport data for the prompt
  let prompt = "\n[MGP DATA: MULTI-SPORT]\n";
  const totalGames = Object.values(gamesBySport).reduce((sum, g) => sum + g.filter(() => true).length, 0);

  if (totalGames === 0) {
    prompt += `No upcoming games found for ${sportsToQuery.join(", ")} in the next 48 hours.\nYou are in FACTUAL mode with Google Search enabled: answer using your knowledge and search results.\n`;
    return { data: { gamesBySport, oddsBySport }, formattedPrompt: prompt, sources };
  }

  for (const sport of sportsToQuery) {
    const games = gamesBySport[sport];
    if (!games?.length) continue;

    const gameMap = new Map((games as any[]).map((g: any) => [g.id, g]));

    prompt += `\n📅 UPCOMING ${sport} GAMES:\n`;
    (games as any[]).slice(0, 8).forEach((g: any) => {
      const date = upcomingKickoff(g);
      // No MLB starters here: this path has no way to tell MLB's announced
      // starters from projections. Pitcher questions route to the MLB path.
      prompt += `• ${g.visitor_team_name} @ ${g.home_team_name} - ${date}\n`;
    });

    const odds = oddsBySport[sport];
    if (odds?.length) {
      prompt += `\n📊 ${sport} ODDS:\n`;
      const oddsByGame = new Map<string, any[]>();
      for (const o of odds as any[]) {
        if (!oddsByGame.has(o.game_id)) oddsByGame.set(o.game_id, []);
        oddsByGame.get(o.game_id)!.push(o);
      }
      for (const [gameId, gameOdds] of oddsByGame) {
        const game = gameMap.get(gameId);
        const matchup = game
          ? `${game.visitor_team_name} @ ${game.home_team_name}`
          : "Unknown Matchup";
        const freshest = gameOdds[0];
        const age = getAgeString(freshest.updated_at);
        prompt += `\n${matchup} (updated ${age}):\n`;
        for (const o of gameOdds.slice(0, 2)) {
          prompt += `  • ${o.sportsbook}: Spread ${formatSpread(o.spread_value)}, ML Home ${fmtAmerican(o.moneyline_home, "n/a")} / Away ${fmtAmerican(o.moneyline_away, "n/a")}, Total O/U ${o.total_value ?? "n/a"}\n`;
        }
      }
    }

    // Results
    const results = gamesBySport[`${sport}_results`];
    if (results?.length) {
      prompt += `\n🏆 RECENT ${sport} RESULTS:\n`;
      (results as any[]).slice(0, 5).forEach((g: any) => {
        const date = new Date(g.date).toLocaleDateString("en-US", {
          weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York",
        });
        prompt += `• ${date}: ${g.visitor_team_name} ${g.away_score ?? "?"} @ ${g.home_team_name} ${g.home_score ?? "?"} (FINAL)\n`;
      });
    }
  }

  return { data: { gamesBySport, oddsBySport }, formattedPrompt: prompt, sources };
}

function getAgeString(updatedAt: string): string {
  const diffMs = Date.now() - new Date(updatedAt).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ago`;
}

function formatSpread(value: number | null): string {
  if (value == null) return "n/a";
  return value > 0 ? `+${value}` : `${value}`;
}

function formatDataForPrompt(data: FetchedData, sources: SourceRef[], intent?: string, league?: string): string {
  if (Object.keys(data).length === 0 || Object.values(data).every(v => !v || (Array.isArray(v) ? v.length === 0 : false))) {
    return `\n[MGP DATA]\nNo matching data found in the database for this ${intent || "general"} query about ${league || "sports"}.\nYou are in FACTUAL mode with Google Search enabled: answer using your knowledge and search results.\nDo NOT say "I don't have that data." Instead, provide what you know and note if live DB data would add precision.\n`;
  }

  let prompt = "\n[MGP DATA]\n";
  
  if (data.games?.length) {
    prompt += "\n📅 UPCOMING GAMES:\n";
    data.games.slice(0, 5).forEach((g: any) => {
      const date = upcomingKickoff(g);
      // Starters come from the MLB block below. Only if MLB was unreachable
      // fall back to our listed names, flagged as unconfirmed.
      const starters = league === "MLB" && !data.mlb_probables?.length
        ? ` (listed starters, unconfirmed: ${g.starting_pitcher_away || "TBD"} vs ${g.starting_pitcher_home || "TBD"})`
        : "";
      prompt += `• ${g.visitor_team_name} @ ${g.home_team_name} - ${date}${starters}\n`;
    });
  }

  if (data.mlb_probables?.length) {
    prompt += "\n⚾ MLB STARTING PITCHERS (season W-L, ERA, WHIP, K, IP; then the last three starts):\n";
    prompt += "(The same starters and numbers the MGP slate and hit streak table show. Games marked FINAL or IN PROGRESS have already started, with the score so far: the pitchers named there are the ones MLB listed to start them, so use them for who started or pitched today. For every other game, a plain name is MLB's announced probable starter. A name marked projected is not yet announced by MLB: always call it projected. TBD means no starter is known yet. Use these for any pitcher or matchup question.)\n";
    // Today (every state) and tomorrow: two full slates
    for (const m of data.mlb_probables.slice(0, 40)) {
      prompt += `${starterLine(m)}\n`;
    }
  }

  if (data.results?.length) {
    prompt += "\n🏆 RECENT RESULTS:\n";
    data.results.slice(0, 10).forEach((g: any) => {
      const date = new Date(g.date).toLocaleDateString("en-US", {
        weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York"
      });
      const homeScore = g.home_score ?? "?";
      const awayScore = g.away_score ?? "?";
      prompt += `• ${date}: ${g.visitor_team_name} ${awayScore} @ ${g.home_team_name} ${homeScore} (FINAL)\n`;
    });
  }

  if (data.head_to_head) {
    const h2h = data.head_to_head as any;
    prompt += `\n🆚 HEAD-TO-HEAD: ${h2h.team1} vs ${h2h.team2}${h2h.season ? ` (${h2h.season})` : ""}\n`;
    if (h2h.total_games === 0) {
      prompt += `No head-to-head meetings this season. Each team's recent results are shown below.\n`;
    } else {
      prompt += `Season Series: ${h2h.team1} ${h2h.team1_wins} - ${h2h.team2_wins} ${h2h.team2}\n`;
      prompt += `Total games played: ${h2h.total_games}\n`;
    }

    if (data.head_to_head_games?.length) {
      prompt += "\nGame-by-game results:\n";
      (data.head_to_head_games as any[]).forEach((g: any) => {
        const date = new Date(g.date).toLocaleDateString("en-US", {
          weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York"
        });
        const homeScore = g.home_score ?? "?";
        const awayScore = g.away_score ?? "?";
        const winner = (g.home_score ?? 0) > (g.away_score ?? 0)
          ? g.home_team_name
          : g.visitor_team_name;
        prompt += `  • ${date}: ${g.visitor_team_name} ${awayScore} @ ${g.home_team_name} ${homeScore}, ${winner} win\n`;
      });
    }
  }

  if (data.odds?.length) {
    prompt += "\n📊 CURRENT ODDS:\n";
    // Build game lookup from fetched games
    const gameMap = new Map((data.games || []).map((g: any) => [g.id, g]));

    // Group odds by game
    const oddsByGame = new Map<string, any[]>();
    for (const o of data.odds as any[]) {
      const key = o.game_id;
      if (!oddsByGame.has(key)) oddsByGame.set(key, []);
      oddsByGame.get(key)!.push(o);
    }

    let oldestUpdate: string | null = null;
    for (const [gameId, gameOdds] of oddsByGame) {
      const game = gameMap.get(gameId);
      const matchup = game
        ? `${game.visitor_team_name} @ ${game.home_team_name}`
        : "Unknown Matchup";
      const freshest = gameOdds[0]; // Already sorted by updated_at desc
      const age = getAgeString(freshest.updated_at);
      if (!oldestUpdate || freshest.updated_at < oldestUpdate) {
        oldestUpdate = freshest.updated_at;
      }

      prompt += `\n${matchup} (updated ${age}):\n`;
      for (const o of gameOdds.slice(0, 4)) { // Max 4 books per game
        prompt += `  • ${o.sportsbook}: Spread ${formatSpread(o.spread_value)}, ML Home ${fmtAmerican(o.moneyline_home, "n/a")} / Away ${fmtAmerican(o.moneyline_away, "n/a")}, Total O/U ${o.total_value ?? "n/a"}\n`;
      }
    }

    // Staleness warning
    if (oldestUpdate) {
      const diffMs = Date.now() - new Date(oldestUpdate).getTime();
      if (diffMs > 6 * 60 * 60 * 1000) {
        prompt += `\n⚠ Odds data last updated over 6 hours ago. Lines may have moved since then.\n`;
      }
    }
  }

  if (data.players?.length) {
    prompt += "\n👤 PLAYER STATS (partial roster, not all team players included):\n";
    data.players.slice(0, 5).forEach((p: any) => {
      const stats = pickSeasonRow(p.player_season_stats, p.sport, new Date());
      if (stats) {
        if (p.sport === "NBA" || p.sport === "NCAAB") {
          prompt += `• ${p.name} (${p.team_abbr}): ${stats.points_per_game?.toFixed(1) || 0} PPG, ${stats.rebounds_per_game?.toFixed(1) || 0} RPG, ${stats.assists_per_game?.toFixed(1) || 0} APG\n`;
        } else if (p.sport === "NFL") {
          prompt += `• ${p.name} (${p.team_abbr}, ${p.position}): ${stats.pass_yards || 0} pass yds, ${stats.rush_yards || 0} rush yds, ${stats.rec_yards || 0} rec yds (${seasonLabel(stats)}, ${stats.games_played ?? 0} GP)\n`;
        }
      } else {
        prompt += `• ${p.name} (${p.team_abbr}, ${p.position})\n`;
      }
    });
  }

  if (data.stat_leaders?.rows?.length) {
    const sl = data.stat_leaders;
    const fmt = (v: any) => {
      const n = Number(v);
      if (!Number.isFinite(n)) return String(v);
      return sl.isRate ? n.toFixed(3).replace(/^0/, "") : String(n);
    };
    prompt += `\n🏆 ${sl.sport} ${sl.label.toUpperCase()} LEADERS (${sl.season}) - AUTHORITATIVE, FROM THE MGP DATABASE:\n`;
    prompt += `(This is the exact leaderboard shown on the MGP ${sl.sport} Players page. Answer this leaderboard question using ONLY these names and numbers. Do NOT use web search or memory, which return figures that won't match our dashboard. Rank in the order listed.)\n`;
    (sl.rows as any[]).forEach((r, i) => {
      prompt += `${i + 1}. ${r.name}${r.team ? ` (${r.team})` : ""}: ${fmt(r.value)} ${sl.label}\n`;
    });
  }

  if (data.hit_streaks?.length) {
    prompt += "\n🔥 ACTIVE MLB HIT STREAKS: AUTHORITATIVE, LIVE FROM THE MGP DATABASE:\n";
    prompt += "(This is the exact data shown on the MGP dashboard, checked against MLB's game logs every sync. For any question about current/active hit streaks, use ONLY these numbers. Do NOT use web search results or memory, which routinely return stale prior-season figures. Each hitter's next opposing starter is MLB's announced probable, or marked projected when MLB has not announced one yet (always say projected), or TBD.)\n";
    const f3 = (v: unknown) => Number(v).toFixed(3).replace(/^0/, "");
    (data.hit_streaks as any[]).forEach((s) => {
      const sAvg = s.streak_avg != null ? `, batting ${f3(s.streak_avg)} during it` : "";
      const season = s.obp != null && s.slg != null && s.season_avg != null
        ? ` (season ${f3(s.season_avg)}/${f3(s.obp)}/${f3(s.slg)}, ${s.home_runs ?? 0} HR)`
        : s.season_avg != null ? ` (season ${f3(s.season_avg)})` : "";
      const next = s.next_opponent
        ? `; next: vs ${s.next_opponent}, ${s.next_game_time}, facing ${s.next_starter}`
        : "";
      prompt += `• ${s.name}${s.team ? ` (${s.team})` : ""}: ${s.streak}-game hit streak${sAvg}${season}${next}\n`;
    });
  }

  if (data.injuries?.length) {
    prompt += "\n🏥 INJURY REPORT:\n";
    data.injuries.slice(0, 5).forEach((p: any) => {
      prompt += `• ${p.name} (${p.team_abbr}): ${p.injury_status}${p.injury_designation ? ` - ${p.injury_designation}` : ""}\n`;
    });
  }

  if (data.props?.length) {
    prompt += "\n🎯 PLAYER PROPS:\n";
    const byPlayer: Record<string, any[]> = {};
    for (const p of data.props as any[]) {
      const name = p.players?.name || "Unknown";
      if (!byPlayer[name]) byPlayer[name] = [];
      byPlayer[name].push(p);
    }
    for (const [name, playerProps] of Object.entries(byPlayer).slice(0, 10)) {
      const team = (playerProps[0] as any).players?.team_name || "";
      prompt += `\n${name} (${team}):\n`;
      for (const prop of playerProps.slice(0, 6)) {
        const overOdds = prop.over_odds ? (prop.over_odds > 0 ? `+${prop.over_odds}` : prop.over_odds) : "n/a";
        const underOdds = prop.under_odds ? (prop.under_odds > 0 ? `+${prop.under_odds}` : prop.under_odds) : "n/a";
        prompt += `  • ${prop.prop_type}: O/U ${prop.line} (Over ${overOdds} / Under ${underOdds}), ${prop.sportsbook}\n`;
      }
    }
  }

  if (data.prop_results?.length) {
    prompt += "\n📊 RECENT PROP RESULTS:\n";
    const byPlayer: Record<string, any[]> = {};
    for (const p of data.prop_results as any[]) {
      const name = p.players?.name || "Unknown";
      if (!byPlayer[name]) byPlayer[name] = [];
      byPlayer[name].push(p);
    }
    for (const [name, playerProps] of Object.entries(byPlayer).slice(0, 8)) {
      const team = (playerProps[0] as any).players?.team_name || "";
      const gameDate = new Date(playerProps[0].game_date).toLocaleDateString("en-US", {
        month: "short", day: "numeric", timeZone: "America/New_York"
      });
      prompt += `\n${name} (${team}), ${gameDate}:\n`;
      for (const prop of playerProps.slice(0, 6)) {
        const resultLabel = prop.result === "over" ? "OVER ✓" : prop.result === "under" ? "UNDER" : prop.result === "push" ? "PUSH" : "VOID";
        prompt += `  • ${prop.prop_type}: Line ${prop.line}, Actual ${prop.actual_value} → ${resultLabel}\n`;
      }
    }
  }

  return prompt;
}

// ============================================================
// MAIN HANDLER
// ============================================================
serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const timings = new Timings();
  try {
    // Authenticate
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(
        JSON.stringify({ error: "Missing authorization" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

    if (!ANTHROPIC_API_KEY) {
      console.error("ANTHROPIC_API_KEY not configured");
      return new Response(
        JSON.stringify({ error: "Service configuration error" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    timings.mark("auth");
    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // A guest (anonymous install) has a valid token but no account: refused before the
    // burst limit, the daily count and any model call
    if (isGuest(user, bearerToken(authHeader))) {
      return new Response(
        JSON.stringify({ error: "Sign in to ask the Analyst" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Rate limit check
    if (!checkRateLimit(user.id)) {
      console.warn(`[gemini-chat] Rate limit exceeded for user ${user.id}`);
      return new Response(
        JSON.stringify({ error: "Too many requests. Please wait a moment before trying again." }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(`[gemini-chat] Authenticated user: ${user.id}`);

    // Input checks (validate.ts): anything malformed or oversized is a 400 before the
    // quota is counted or the model is called. `messages` is the window the model sees:
    // the latest 20, at most 30,000 characters, starting on a user message.
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return new Response(
        JSON.stringify({ error: "Request body must be JSON" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const checked = validateChatRequest(body);
    if (!checked.ok) {
      return new Response(
        JSON.stringify({ error: checked.error }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const { activeSports: clientActiveSports, webSearchEnabled = false } = checked.value;
    // The app asks for the answer to stream in as it's written (Dec 23); older apps get one reply
    const wantStream = (body as { stream?: unknown }).stream === true;
    const messages: ChatMessage[] = checked.value.messages;

    // Daily cap: one count per accepted question, per US Eastern day, with the service
    // role (analyst_usage has no user policies). If the count can't be read, the
    // question goes through and the error is logged; the burst limit above still holds.
    // Speed (Dec 23): the counts and MGP's data load at the same time; a refused question
    // still gets no model call.
    const limit = dailyLimit();
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const admin = serviceKey
      ? createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
    const checkLimits = async (): Promise<Response | null> => {
      if (!admin) {
        console.error("[gemini-chat] SUPABASE_SERVICE_ROLE_KEY missing: daily limit not counted");
        return null;
      }
      // Spend backstop (D-109): everyone's questions today, checked first so a paused day
      // doesn't use up anyone's own 50
      const globalLimit = globalDailyLimit();
      const { data: totalToday, error: totalError } = await admin.rpc("analyst_usage_total_today");
      if (totalError) {
        console.error("[gemini-chat] Daily total read failed:", totalError.message);
      } else if (typeof totalToday === "number" && totalToday >= globalLimit) {
        console.warn(`[gemini-chat] Overall daily limit (${globalLimit}) reached`);
        return new Response(
          JSON.stringify({ error: "Analyst paused for today" }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const { data: usedToday, error: usageError } = await admin.rpc("increment_analyst_usage", { p_user_id: user.id });
      if (usageError) {
        console.error("[gemini-chat] Daily usage count failed:", usageError.message);
      } else if (typeof usedToday === "number" && usedToday > limit) {
        console.warn(`[gemini-chat] Daily limit (${limit}) reached for user ${user.id}`);
        return new Response(
          JSON.stringify({ error: "Daily limit reached" }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      return null;
    };
    const limitsDone = checkLimits().finally(() => timings.mark("limits"));

    // League, intent and question type read the text alone; images ride along (images.ts).
    // The last message is the user's question (validate.ts).
    const lastUserMessage = messages[messages.length - 1].content;

    const imageCount = messages.reduce((n, m) => n + (Array.isArray(m.images) ? m.images.length : 0), 0);
    console.log("Processing chat request with", messages.length, "messages", imageCount ? `and ${imageCount} images` : "");

    // Detect league, intent, and question type from conversation
    // Keyword detection, with college team names settled between NCAAF and
    // NCAAB by explicit words, then the sport with a game for those teams,
    // then the calendar ("Arizona Washington State odds" in September is
    // football). Pro teams keep the keyword answer.
    const intent = detectIntent(lastUserMessage);
    const questionType = classifyQuestionType(lastUserMessage);
    const loadData = async () => {
      const league = await resolveLeague(supabase, lastUserMessage, new Date());

      // Determine which sports to query when no keyword match
      const sportsToQuery = league
        ? [league]
        : (clientActiveSports?.length ? clientActiveSports : getInSeasonSports());

      console.log(`[gemini-chat] Detected league: ${league || "AUTO"}, sportsToQuery: [${sportsToQuery.join(", ")}], intent: ${intent}, questionType: ${questionType}`);

      // Force the grounded single-sport path when a stat-leader or hit-streak
      // question is detected even without an explicit league keyword. Otherwise
      // the multi-sport path (no DB grounding) would answer leaderboards from web
      // search and could contradict the dashboard.
      const inferredLeader = detectStatLeader(lastUserMessage, league || "");
      const isHitStreakQ = /hit(ting)?[ -]?streaks?|hot(test)?\s+(hitter|bat)|longest\s+(active\s+)?streak/i.test(lastUserMessage);
      // Pitching is baseball-only, and "Giants"/"Cardinals"/"Tigers" otherwise
      // resolve to football, so a pitcher question always grounds in MLB.
      const isPitcherQ = PITCH_QUESTION.test(lastUserMessage);
      const groundingLeague = (isPitcherQ ? "MLB" : "") || league || inferredLeader?.sport || (isHitStreakQ ? "MLB" : "");

      // Every block loads at once (Dec 23) and joins in the same order as before
      const main = (async (): Promise<{ dataPrompt: string; sources: SourceRef[] }> => {
        if (groundingLeague) {
          // Single-sport path: includes stat-leader + hit-streak DB grounding
          const result = await fetchRelevantData(supabase, groundingLeague, intent, lastUserMessage, questionType);
          return { dataPrompt: formatDataForPrompt(result.data, result.sources, intent, groundingLeague), sources: result.sources };
        }
        // Multi-sport path: query all active/in-season sports
        const result = await fetchMultiSportData(supabase, sportsToQuery, intent);
        return { dataPrompt: result.formattedPrompt, sources: result.sources };
      })();

      // D-127: the season ATS and over/under records of the teams asked about, from MGP's own games
      // and closing lines (AUTHORITATIVE), so a record never comes from web pages with different windows
      const records = teamRecordsBlock(supabase, lastUserMessage, groundingLeague || league);
      // D-129: a show's picks from Capper Picks when the question names the show or one of its hosts
      const cappers = capperPicksBlock(supabase, lastUserMessage, groundingLeague || league);

      // DraftKings' public split and line for the NCAAF/NFL game(s) asked about:
      // both sides' % of bets and money, the markers, the split's page time and
      // the app's line with Open → Now, by the Market Pulse rules the app renders
      // (_shared/pulse-chat.ts marketPulseBlock). A game DraftKings posted no
      // split for gets its line and a plain "no split".
      const pulse = marketPulseBlock(supabase, lastUserMessage, intent, league, new Date()).catch((e) => {
        console.error("Error building the DraftKings market pulse:", e);
        return "";
      });
      // Recent form ("last 5 games", "this season", "lately"): the named
      // player's MGP game logs, or the named team's finals, then every game that
      // kicked off after the newest one MGP has, by date, so a game that ended
      // after the last sync is searched and counted (recent-form.ts).
      const form = (async () => {
        try {
          const formLeague = groundingLeague || league || null;
          const { team1, team2 } = formLeague ? extractTeamNames(lastUserMessage, formLeague) : { team1: null, team2: null };
          return await recentFormBlock(supabase, {
            message: lastUserMessage,
            league: formLeague,
            teams: [team1, team2].filter((t): t is string => !!t),
            now: new Date(),
          });
        } catch (e) {
          console.error("Error building recent form:", e);
          return "";
        }
      })();

      const [mainData, recordsText, cappersText, pulseText, formText] = await Promise.all([main, records, cappers, pulse, form]);
      let dataPrompt = mainData.dataPrompt;
      dataPrompt += recordsText;
      dataPrompt += cappersText;
      if (pulseText) dataPrompt += `\n\n${pulseText}\n`;
      if (formText) dataPrompt += `\n\n${formText}\n`;
      return { league, sportsToQuery, dataPrompt, sources: mainData.sources, pulsePrompt: pulseText };
    };
    const dataDone = loadData();
    // A refused question waits for nothing else (its data load finishes on its own)
    const refused = await limitsDone;
    if (refused) {
      dataDone.catch(() => undefined);
      return refused;
    }
    const { league, sportsToQuery, dataPrompt, sources, pulsePrompt } = await dataDone;
    void sources;
    timings.mark("data");

    // A public/sharp/splits question with that block is a market question:
    // answer from DraftKings' stored numbers, not a web search
    const answerType: QuestionType = pulsePrompt && isPulseQuestion(lastUserMessage) ? "MARKET_SPECIFIC" : questionType;

    // Get current date/time for context
    const now = new Date();
    const currentDate = now.toLocaleDateString('en-US', { 
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', timeZone: 'America/New_York'
    });
    const currentTime = now.toLocaleTimeString('en-US', { 
      hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York'
    });

    // Build complete system prompt with data + question-type rules. The fixed rules go first
    // as their own block so the model reuses them from its cache (Dec 23)
    const contextInstruction = `${QUESTION_TYPE_RULES[answerType]}

═══════════════════════════════════════════════════════════
CURRENT CONTEXT
═══════════════════════════════════════════════════════════

TODAY: ${currentDate}
TIME: ${currentTime} ET
DETECTED LEAGUE: ${league || `AUTO - querying: ${sportsToQuery.join(", ")}`}

CURRENT SPORTS SEASONS:
${(() => {
  const n = new Date();
  const yr = n.getFullYear();
  const mo = n.getMonth(); // 0-indexed
  const nflSeason = mo >= 8 ? yr : yr - 1;
  const nbaSeason = mo >= 9 ? yr : yr - 1;
  return `- NFL: ${nflSeason}-${String(nflSeason + 1).slice(2)} season
- NBA: ${nbaSeason}-${String(nbaSeason + 1).slice(2)} season (Regular season)
- NCAAB: ${nbaSeason}-${String(nbaSeason + 1).slice(2)} season
- NCAAF: ${nflSeason}-${String(nflSeason + 1).slice(2)} season
- MLB: ${mo >= 3 && mo <= 9 ? yr + " season (Active)" : "Offseason (" + (mo < 3 ? yr : yr + 1) + " season starts March/April)"}`;
})()}

${dataPrompt}

REMEMBER: Answer what was asked first, in 1-2 sentences, from whatever data IS available. If the exact answer is missing but related data exists, share that and note the gap. Then up to 3 bullets, **Worth Knowing** with up to two verified angles, one follow-up question, and footnotes for any web numbers.`;
    const fullSystemInstruction = `${SYSTEM_INSTRUCTION_BASE}\n${contextInstruction}`;
    const systemBlocks = [
      { type: "text", text: SYSTEM_INSTRUCTION_BASE, cache_control: { type: "ephemeral" } },
      { type: "text", text: contextInstruction },
    ];

    // Conversation for Claude: `messages` is already the latest 20 within 30,000
    // characters (validate.ts). Text-only messages map exactly as before
    // ({ role, content }); images go in as image blocks ahead of the text, on the
    // latest two user messages only, at most four each, HEIC skipped with a note (images.ts).
    const anthropicMessages = toAnthropicMessages(messages);

    // D-080: Claude Sonnet answering like the Claude app. Web search is always
    // available; the prompt has it use MGP's data first and search only for what MGP
    // doesn't have. (webSearchEnabled is kept for older web clients and has no effect.)
    void webSearchEnabled;
    // Effort sets depth; ANALYST_EFFORT (low, medium, high) changes it without a deploy (Dec 23)
    const effortEnv = (Deno.env.get("ANALYST_EFFORT") ?? "").toLowerCase();
    const effort = ["low", "medium", "high"].includes(effortEnv) ? effortEnv : "medium";
    // At most 3 searches an answer (was 5, Dec 23): each one adds seconds while someone waits
    const searchCap = Number.parseInt(Deno.env.get("ANALYST_MAX_SEARCHES") ?? "", 10);
    const maxSearches = Number.isFinite(searchCap) && searchCap > 0 ? Math.min(searchCap, 5) : 3;
    const requestBody = (msgs: unknown[], stream = false) => JSON.stringify({
      model: "claude-sonnet-5-5",
      max_tokens: 8192,
      // Sonnet 5.5 rejects temperature; effort sets depth (medium keeps chat quick).
      output_config: { effort },
      system: systemBlocks,
      messages: msgs,
      tools: [{ type: "web_search_20260209", name: "web_search", max_uses: maxSearches }],
      // If a safety classifier declines, the API re-runs on its fallback model in the same call.
      fallbacks: "default",
      ...(stream ? { stream: true } : {}),
    });
    const callClaude = (msgs: unknown[], stream = false) => fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
        "anthropic-beta": "server-side-fallback-2026-07-01",
      },
      body: requestBody(msgs, stream),
    });

    // One row per answer in api_request_log with where the time went (timing.ts)
    const saveTimings = (extra: Record<string, unknown>) => {
      const marks = { ...timings.marks, ...extra, effort, system_chars: fullSystemInstruction.length };
      console.log("[gemini-chat] timings", JSON.stringify(marks));
      if (!admin) return Promise.resolve();
      return admin.from("api_request_log").insert({
        user_id: user.id, provider: "analyst-timing", endpoint: "gemini-chat", status_code: 200,
        duration_ms: timings.marks.total ?? null, error_message: JSON.stringify(marks).slice(0, 1000),
      }).then(() => undefined, () => undefined);
    };

    // The finished answer, the same for a streamed or a plain reply
    const finish = (content: Block[], stopReason: string | null) => {
      const { text, sources: responseSources, searches } = readReply(content);
      let responseText = text || "I couldn't generate a response. Please try again.";
      // Labels in Title Case and no period ending a line (owner, Nov 26), whatever the model wrote
      responseText = tidyAnswer(responseText);
      // Detect truncated responses
      if (stopReason === "max_tokens") {
        console.warn("[gemini-chat] Response truncated due to max_tokens");
        responseText += "\n\n*Response was trimmed for length. Try asking a more specific question.*";
      }
      if (stopReason === "refusal") console.warn("[gemini-chat] Refused");
      console.log(`[gemini-chat] Web search enabled, queries: ${searches}, sources: ${responseSources.length}`);
      return { content: responseText, sources: responseSources, searches };
    };

    if (wantStream) {
      // Streamed answer (Dec 23): the app shows the text as it's written. Events: delta (more
      // answer text), status (searching), done (the finished answer and its sources), error.
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (event: "delta" | "status" | "done" | "error", data: unknown) => {
            try {
              controller.enqueue(encoder.encode(sseLine(event, data)));
            } catch {
              // The app went away; the answer still finishes and is timed
            }
          };
          let modelCalls = 0;
          let usage: Record<string, unknown> = {};
          try {
            const all: Block[] = [];
            let turn: unknown[] = anthropicMessages;
            let stopReason: string | null = null;
            // A long web search can pause the turn; send it back to let Claude finish (at most twice)
            for (let i = 0; i < 3; i++) {
              const res = await callClaude(turn, true);
              modelCalls++;
              if (!res.ok || !res.body) {
                const errorText = await res.text().catch(() => "");
                console.error("Anthropic API error:", res.status, errorText);
                send("error", { status: res.status === 429 ? 429 : 500, error: res.status === 429 ? "Rate limit exceeded. Please try again in a moment." : "Failed to get AI response" });
                controller.close();
                return;
              }
              const parser = new SseParser();
              const assembler = new ReplyAssembler();
              const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
              let searching = false;
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                for (const ev of parser.push(value)) {
                  let json: Record<string, unknown>;
                  try {
                    json = JSON.parse(ev.data);
                  } catch {
                    continue;
                  }
                  const added = assembler.apply(json);
                  if (added) {
                    timings.mark("first");
                    send("delta", { t: added });
                  } else if (json.type === "content_block_start" && (json.content_block as Block)?.type === "server_tool_use" && !searching) {
                    searching = true;
                    send("status", { s: "searching" });
                  }
                }
              }
              if (assembler.error) throw new Error(assembler.error);
              const reply = assembler.reply();
              all.push(...reply.content);
              usage = reply.usage;
              stopReason = reply.stop_reason;
              if (stopReason !== "pause_turn") break;
              turn = [...anthropicMessages, { role: "assistant", content: all }];
            }
            timings.mark("model");
            const done = finish(all, stopReason);
            timings.mark("total");
            send("done", { content: done.content, sources: done.sources, questionType: answerType, routerMode: "EDGE_PRIMARY" });
            controller.close();
            await saveTimings({ searches: done.searches, model_calls: modelCalls, stream: true, input_tokens: usage.input_tokens ?? null, output_tokens: usage.output_tokens ?? null, cache_read: usage.cache_read_input_tokens ?? null });
          } catch (e) {
            console.error("[gemini-chat] Stream error:", e instanceof Error ? e.message : e);
            send("error", { status: 500, error: "An error occurred while processing your request. Please try again." });
            try {
              controller.close();
            } catch {
              // already closed
            }
          }
        },
      });
      return new Response(stream, {
        headers: { ...corsHeaders, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
      });
    }

    let turnMessages: unknown[] = anthropicMessages;
    let response = await callClaude(turnMessages);
    let modelCalls = 1;

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Anthropic API error:", response.status, errorText);

      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Rate limit exceeded. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ error: "Failed to get AI response" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let data = await response.json();
    // A long web search can pause the turn; send it back to let Claude finish (at most twice).
    const pausedContent: unknown[] = [];
    for (let i = 0; i < 2 && data.stop_reason === "pause_turn"; i++) {
      pausedContent.push(...(data.content ?? []));
      turnMessages = [...anthropicMessages, { role: "assistant", content: pausedContent }];
      response = await callClaude(turnMessages);
      modelCalls++;
      if (!response.ok) break;
      data = await response.json();
    }
    if (pausedContent.length) data = { ...data, content: [...pausedContent, ...(data.content ?? [])] };
    if (data.stop_reason === "refusal") {
      console.warn("[gemini-chat] Refused", data.stop_details?.category ?? "");
    }
    timings.mark("model");
    const finished = finish(data.content || [], data.stop_reason ?? null);
    const responseText = finished.content;
    const responseSources = finished.sources;
    timings.mark("total");
    await saveTimings({ searches: finished.searches, model_calls: modelCalls, stream: false, input_tokens: data.usage?.input_tokens ?? null, output_tokens: data.usage?.output_tokens ?? null, cache_read: data.usage?.cache_read_input_tokens ?? null });

    return new Response(
      JSON.stringify({
        content: responseText,
        sources: responseSources,
        questionType: answerType,
        routerMode: "EDGE_PRIMARY",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error) {
    console.error("[gemini-chat] Error:", {
      message: error instanceof Error ? error.message : "Unknown error",
      stack: error instanceof Error ? error.stack : undefined,
      timestamp: new Date().toISOString()
    });
    
    return new Response(
      JSON.stringify({ error: "An error occurred while processing your request. Please try again." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
