/**
 * The program builder's paths (FAM-1 lane B). The screens link with these, and step 7b builds its
 * pages at exactly these paths (the list and a program's page since 7b-i; the workout pages since
 * 7b-ii), so a link and its route have one source.
 *
 * Chosen at step 8a _(maintainer, 2026-11-15)_: the screens' props carry only data and actions
 * (plan §4), so the screens build their own links. On the preview route these links 404; each
 * preview state is reached by its fixture instead.
 *
 * Contract-owned since chunk 0 PR 13 (BETA1-G1): the nav rail, the day page, the DAL's revalidation
 * and the e2e steps link here as well as the builder, so no lane owns the file. `program-routes.test.ts`
 * pins the paths and holds 7b to a page per path.
 */
export const PROGRAMS_PATH = '/programs';

export const programPath = (programPublicId: string) => `${PROGRAMS_PATH}/${programPublicId}`;

export const workoutPath = (programPublicId: string, workoutPublicId: string) =>
  `${programPath(programPublicId)}/workouts/${workoutPublicId}`;

export const newWorkoutPath = (programPublicId: string) =>
  `${programPath(programPublicId)}/workouts/new`;

/**
 * The item picker's options as a read of their own (BETA1-G1 2w8, a Route Handler), for "Add an
 * extra" on the day page, which loads them on the first tap and never with the page. A static
 * segment, so it wins over `[programId]`.
 */
export const LISTED_ITEMS_PATH = `${PROGRAMS_PATH}/items`;

/**
 * The "How to" read for one picker option (FAM-1 7b, a Route Handler: reads are Route Handlers). A
 * static segment, so it wins over `[programId]`; the id is encoded, since it comes from the client.
 */
export const howToPath = (optionId: string) =>
  `${PROGRAMS_PATH}/how-to/${encodeURIComponent(optionId)}`;
