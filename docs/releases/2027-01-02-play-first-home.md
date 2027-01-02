# The play-first home page (release 1)

Written before launch, so the review cannot be graded against a story made up
afterwards. Review two weeks and again four weeks after the publish date, which
is the `web_releases` row for the sha that carries this.

## What changed

- The home page opens with one tape and one big play button. Song search comes
  second, then building a setlist.
- Sign in is always at the top for guests. It opens over the page in one tap, and
  Apple or Google bring the fan back to the page they were on.
- Upvotes are gone. Hearts stay, and the top community setlists are ranked by
  saves, leaving out a maker's own. The old upvotes stay in the database.
- A signed-out fan who presses Save on a setlist gets the sign-in sheet, and the
  setlist is saved once they are in.
- Every play event says which button started it (`control`).

## The bet

People arrive ready to listen. In the October test about one home visitor in six
started a tape, before and after the page asked them to pick a song. A tape they
can start without choosing anything should beat a question.

## What to measure

Count people, with the shared PostHog filter. Never `page_visits`.

| | Baseline | Target | Undo it if |
|---|---|---|---|
| People landing on home who play a tape | 10 of 47 (42 days to 2027-01-02) | 13 of 47 at two weeks, 16 of 47 at four | under 11 of 47 |
| Of those, taps that reached sound | not known per button | over 90% | |
| Song searches from home | 4 people in the October window | level | halved |
| Guests who start building | 2 people in the October window | level | nobody does |
| New sign-ins | 2 in the October window | up | down |

Plays by button: `play_requested` and `play_first_sound`, by `control`.
`home_card` is the new button. Until now only the surface was recorded.

These are small numbers. One or two people move every row, so read them as a
direction and look at the sessions before deciding anything.

## Launch order

1. Apply `supabase/migrations/20270102120000_top_saved_setlists.sql`. Until it is
   applied the home page hides the top setlists, and Browse's "Most Saved" falls
   back to newest and says so.
2. Publish the site, confirm the live sha, and add the `web_releases` row.
3. The iOS app changes only with its next build.

## Known gaps on launch day

- Few setlists have been saved by someone other than their maker, and the top one
  has 3 saves. The ranking will look thin and can change with one tap.
- On the web, Apple and Google leave the page to sign in, so a tape that is
  playing stops. Email sign-in does not.
