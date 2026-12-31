/**
 * **The caps of a program a household builds, of a day's extras, and of a kept-weights list**, zod-free: this module
 * imports nothing. `./program-shapes` and `../programming` re-export them, where their importers find
 * them; `@mat-plan/shared/values` has the kept list's two.
 */

/** The items of one workout (FAM-1 plan D5; the other limits of that decision are in `../programming`). */
export const MAX_WORKOUT_ITEMS = 30;

/**
 * **How much one household may make** (contract change C35; maintainer, 2026-11-18: "Approve 500 /
 * 50 / 30"). Generous for any family; they stop a runaway script or a bug from filling the
 * database. A write that would pass one answers `limit_reached` and writes nothing.
 *
 * - `MAX_HOUSEHOLD_ITEMS`: the household's own items (movements it made with "+ New item"). The
 *   library's movements do not count. `householdItemsFull` is the count.
 * - `MAX_PROGRAM_WORKOUTS`: the workouts of one program, a saved new one and a copy alike.
 * - `MAX_DAY_SLOTS`: the workouts on one weekday of one program's week. `weekDaysSchema` holds it,
 *   so a week past it fails the parse: `weekExceedsDaySlots` tells that from any other failure.
 *   ⚠️ `ProgramView.week` is the same schema, so a READ is held to it too. That is safe because
 *   every writer that adds a slot holds the cap and the week's table is new with FAM-1, so no
 *   stored week is longer: `saveWeek` parses the draft, and **`copyWorkout`, which writes slots
 *   with no week draft, refuses the whole copy when a weekday it names is already full**. No
 *   other read shape has a `.max` for these caps.
 *
 * **The workouts cap is the program's the write lands in**: for a copy into another program, that
 * program's, never the source's.
 *
 * **What a cap never refuses:** an edit of a workout that exists, a replay of a create (the same
 * client id answers as the first call did), and `newItem` for a name that already names an item
 * (it selects that item, C8). **For a create the cap is judged before the name**, so a full
 * program says so and nobody renames a workout only to be told the program is full.
 */
export const MAX_HOUSEHOLD_ITEMS = 500;
export const MAX_PROGRAM_WORKOUTS = 50;
export const MAX_DAY_SLOTS = 30;

/**
 * **How many extras one athlete may have on one day** (maintainer, 2026-12-29). A day page loads all
 * of them, so with no cap a script could fill a day until it no longer opens. Only listed ones count:
 * a removed extra does not load. Each write that puts one on the day holds it, counting under the
 * athlete's exclusive lock: Add and Undo answer `limit_reached`, and Restore all brings back what
 * fits (`pastLimit`). Unlike the create caps above it is judged last, and a replay is never refused.
 */
export const MAX_DAY_EXTRAS = 70;

/**
 * **How long a kept list Put on or Restore may send**: as many weights as a full program has cards,
 * and this many entry-and-athlete pairs in all. Both, because the pairs are what fill a request: a full
 * program for a full household would be 37,500 of them, several times the 1 MB a Server Action
 * takes, and a request over that fails with no answer a screen can show. A longer list is `invalid`.
 * It takes 200 weights for each of 25 athletes at once, and fewer athletes at a time takes more.
 * ⚠️ The answer is not bounded, so one longer than this cannot be kept in one go: a screen counts it
 * before it sends, and says to start fewer athletes at a time.
 */
export const MAX_KEPT_PROGRAM_WEIGHTS = MAX_PROGRAM_WORKOUTS * MAX_WORKOUT_ITEMS;
export const MAX_KEPT_PROGRAM_PAIRS = 5000;
