/**
 * GENERATED — DO NOT EDIT.
 *
 * Source:     docs/privacy/notice.md  (the reviewed artifact; PRIV-1)
 * Generator:  apps/web/scripts/generate-privacy-notice.ts
 * Regenerate: pnpm privacy:generate
 *
 * The reviewable diff is the SOURCE, not this file: this is the same words, in the same order, as
 * data. `generate-privacy-notice.test.ts` fails byte-exactly when the two disagree, so editing
 * this file by hand only reddens `pnpm test`.
 *
 * Ignored by Prettier (.prettierignore) and ESLint (eslint.config.mjs) — a formatter rewriting it on
 * commit would fail the drift test on a fix nobody made.
 */

import type { Block } from '@/lib/privacy/notice-model';

export const NOTICE_SOURCE_PATH = "docs/privacy/notice.md";

export const NOTICE_TITLE = "Privacy notice — mat-plan";

export const NOTICE_BLOCKS: readonly Block[] = [
  {
    "k": "h1",
    "children": [
      {
        "k": "text",
        "text": "Privacy notice — mat-plan"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Last updated: 2026-12-31. This is a beta."
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "mat-plan is a training log for athletes 13 and older. It records what an athlete did in a session:\nthe movements, the sets and reps, the weight lifted, and their bodyweight when they weigh in. Some\nathletes are 13 to 17, so this is health information about minors, and this notice tries to be\nstraight with you about all of it: what is stored, who can see it, who else it passes through, how\nlong it is kept, and how to get it back or get rid of it."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "It is written by the person who built and runs the app. It is a side project, maintained a few hours\na week, and the source code is public. Where something is not yet as good as it should be, this notice\nsays so rather than leaving you to find out."
      }
    ]
  },
  {
    "k": "hr"
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Who it is for"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A group is the athletes and adults who share one log."
                }
              ]
            },
            {
              "k": "text",
              "text": " Its admins are the adults who can\nexport an athlete's log, archive an athlete, and ask for an athlete or the whole group to be deleted;\ntoday every adult with a sign-in to a group is one. This notice called them \"household\" and \"owner\" until 21 December 2026."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "mat-plan is for people 13 or older."
                }
              ]
            },
            {
              "k": "text",
              "text": " We do not check ages: each adult states it (below), and\nan athlete we know to be under 13 is never added."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Only adults (18 or older) have accounts."
                }
              ]
            },
            {
              "k": "text",
              "text": " An adult signs in and can add other athletes, every\none of them 13 or older. Athletes under 18 never sign in."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Each adult ticks one statement when they set up a group or join one:"
                }
              ]
            },
            {
              "k": "text",
              "text": " \"I'm 18 or older,\nand everyone I add will be 13 or older.\" We store which version of that statement you ticked, and\nwhen. We do not ask for anyone's age or date of birth. The setup screen asks for this tick before it\nmakes a group. Joining a group in the app is not built yet."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Two kinds of adult have no statement on record."
                }
              ]
            },
            {
              "k": "text",
              "text": " An adult in a group set up before the\nstatement existed: today that is only the maintainer's own. And an adult we add to an existing\ngroup by hand: they are not asked. That will include the admin who asked for a\ngroup to be deleted, once we can put a group back (\"What remains afterwards\")."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If we learn an athlete is under 13,"
                }
              ]
            },
            {
              "k": "text",
              "text": " we erase that athlete without waiting for anyone to ask,\nand tell the group's admins."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What we store"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Everything here is entered by you or by your athlete, except a ready-made program your group\nchooses to copy (below) and what is recorded automatically: how\neach number in a logged set was entered (below), the technical bits and the sign-in details\nbelow. Nothing is bought, imported or inferred."
      }
    ]
  },
  {
    "k": "h3",
    "children": [
      {
        "k": "text",
        "text": "About the people in your group"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "A "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "name"
                }
              ]
            },
            {
              "k": "text",
              "text": " for each athlete. Whatever you type — a first name, a nickname, \"Athlete 1\". It is up to you\nhow identifying that is."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "The group's "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "name"
                }
              ]
            },
            {
              "k": "text",
              "text": ", typed when it is set up. The box starts filled in with \"Home\", and that is\nenough: a family name is not needed. A group we set up by hand is named \"Home\". No screen shows\nthe name yet and it is not in the export. It can't be changed in the app: ask and we change it. It\nis kept until the group is deleted."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "Whether each athlete is "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "13–17 or 18 or older"
                }
              ]
            },
            {
              "k": "text",
              "text": ". That is all; there is no age and no date of\nbirth.\n"
            },
            {
              "k": "em",
              "children": [
                {
                  "k": "text",
                  "text": "(The database has an unused column for a date of birth. Nothing writes to it and the app never asks\nfor one. It is listed here because the schema is public and you would otherwise find it.)"
                }
              ]
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h3",
    "children": [
      {
        "k": "text",
        "text": "What gets logged"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Bodyweight"
                }
              ]
            },
            {
              "k": "text",
              "text": " — a number, a unit, a date, and whether it was morning or another time."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Training"
                }
              ]
            },
            {
              "k": "text",
              "text": " — the movements, how many sets, how many reps, the weight used or a time,\ndistance or count, whether the set\nwas bodyweight or banded, and what day of the program it was. For a set logged from a program, the\napp also records whether each number was typed, filled in from the program's target, or copied from\nan earlier set. Sets logged before this was added may have no such record.\nAn "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "extra"
                }
              ]
            },
            {
              "k": "text",
              "text": " is an exercise you add to today that is not in the athlete's program. The app stores the movement and,\nif you enter them, how many sets and the reps, time, distance or count, and no weight. A distance is stored with the\nunit you pick. The app also records that the reps, time, distance or count was typed."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Wrestling practice"
                }
              ]
            },
            {
              "k": "text",
              "text": " — how many minutes, and the day. Typed by whoever logs it (before 16\nNovember 2026 a tap always recorded 90 minutes)."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Earlier check-ins and wake-up times"
                }
              ]
            },
            {
              "k": "text",
              "text": " — whether a habit was done or a count, and the day, and\nthe clock time a wake-up was tapped. These are still stored from before November 2026; the day page\nno longer records new ones."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "How a session felt"
                }
              ]
            },
            {
              "k": "text",
              "text": " — a note typed in a free-text box. Notes typed before November 2026 are\nstill stored; the app no longer asks for one."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A daily readiness colour"
                }
              ]
            },
            {
              "k": "text",
              "text": " (green, yellow, red), and the program your group is following,\nincluding any prescribed loads written for a specific athlete."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Programs you build yourself"
                }
              ]
            },
            {
              "k": "text",
              "text": " (the "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Programs"
                }
              ]
            },
            {
              "k": "text",
              "text": " screen, opened from the home screen): anyone\nsigned in to your group can create and rename a program, write and change its workouts, add\na movement of your own, rename a movement your group added, set its week and copy a workout,\nput an athlete on a program or take\nthem off it, and, from an athlete's page, change the order their programs show in. What is\nstored: a program's name, its\nworkouts' names and descriptions, the label you give a workout on a day of the week, and, when you\ncopy a workout from another of your programs, that program's name as it was when you copied it.\nFor each exercise in a workout: its instructions and rest note, the name you give a superset\n(exercises done together), and the targets you set (sets, reps, and a weight, time, distance or\ncount). "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "You can also copy a ready-made program"
                }
              ]
            },
            {
              "k": "text",
              "text": ", Daily Five, into your group. Anyone signed in to your\ngroup can copy it, and can change the copy. The copy is stored like a program you build. It comes with no\nweights, and nobody is on it until someone in your group puts them on. The app also keeps which program is that\ncopy, even if you rename or change it, so that if someone asks for another, the app offers the one you\nhave. Programs, copied ones included, belong to the group, so removing one athlete does not\nremove them; deleting the group does. A movement name someone in your group types with \"+ New item\" is added to the list that anyone signed in to your group picks from, and it\nstays in that list whether or not any program still uses it. Anyone signed in to your group\ncan rename it, in Group settings; it can't be removed in the\napp. Please type only the name of an exercise, never a person's name or anything personal.\nIn the builder, a workout taken off a day of the program's week or moved to another day of that week (with its label) is hidden, not erased, and so is an exercise you remove from a workout or swap for another, a target you clear and a workout you save with nothing in it. These pile up: nothing in the app can show,\nrestore, export or erase them, and they stay until the program or the group is removed.\n"
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Who is on which program"
                }
              ]
            },
            {
              "k": "text",
              "text": ": which athlete is on it, from which day and through which day, and on\nwhich days of the week. That belongs to the athlete, and goes with them if they are removed. Taking\nan athlete off a program keeps the record that they were on it. If they had not started yet, or the\nprogram only started that day and nothing was logged in it, the record is hidden rather than kept on the athlete's list; it is\nstill held until the athlete or the group is erased.\nWhen an athlete logs a workout, its name as it was that day, and the name you gave a superset\n(exercises done together), are kept with the session, so renaming or deleting the workout later\ndoes not change what was logged. A movement your group added is different: when someone renames\nit, the app shows the new name on past days too, and each log still holds the name it had when\nit was logged."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A workout moved to another day."
                }
              ]
            },
            {
              "k": "text",
              "text": " Anyone signed in to your group can move one workout to another\nday, for any athlete who is not archived. The app stores which workout it was, the day it was due, the\ndays it moved from and to, and a reason if you pick one (rest, competition, travel, family or other;\nthere is no box to type in). Everyone in your group can see the move and its reason.\nIf the workout is moved again, the app stops showing the earlier move but keeps it, with its reason.\n"
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A move is kept until the athlete, the workout, its program or the group is deleted, unless the\nworkout is put back on its own day."
                }
              ]
            },
            {
              "k": "text",
              "text": " Putting it back erases the reasons from the database at once\nand hides the days it moved between. Those days are deleted the first time, 48 hours or more later,\nthat the athlete is put on a program, taken off one or has a workout moved; if none of those\nhappens, they stay. A workout can be put back only while it is still due on its own day and the\nathlete is not archived, until a set of it is logged on the new day, and for 7 days after the day it\nwas due. It also can't be put back while the same workout from another day has been moved onto that\nday."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The text boxes have no filter."
          }
        ]
      },
      {
        "k": "text",
        "text": " The "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "group's name"
          }
        ]
      },
      {
        "k": "text",
        "text": "; an "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "athlete's name"
          }
        ]
      },
      {
        "k": "text",
        "text": "; and, in the program builder, a program's name, a workout's name and\ndescription, each exercise's instructions and rest note, the name of a superset, the label\nof a workout on a day (in the week and when copying), and the name of a movement you add with\n\"+ New item\" or rename. Whatever goes in is stored exactly as typed — and a name is now typed when an athlete is "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "created"
          }
        ]
      },
      {
        "k": "text",
        "text": ", not only when one is renamed, so it\nis the first thing the app asks about an athlete. A first name or a nickname is enough; the app never needs a legal\nname, and does not ask for a birthdate.\nWorth knowing, because of who is usually typing. A typed movement appears in your export only\nthrough something logged with it, and a workout's name only once an athlete logs that workout; \"How\nit felt\" does not, the athlete's name field does not (the export is filed under an id, not a name), the group's name does not,\nand nothing else typed into the program builder does."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Technical bits"
          }
        ]
      },
      {
        "k": "text",
        "text": ": a sign-in cookie, a cookie holding your timezone, your theme choice in the\nbrowser, and an identifier made by your device or by the app per logged item, per athlete added, per move of a workout, and, in the\nprogram builder, per program, per workout, per copy and per exercise in a workout, so the same thing\nis not saved twice. Each is a random-looking code that also shows when it was made. The database also keeps the time each thing was saved and, where it applies, when it was last\nchanged and hidden."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "What we never ask for"
          }
        ]
      },
      {
        "k": "text",
        "text": ": no phone number, no address, no payment details, no location, and no date\nof birth. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "This app never asks you to type an email address, and no athlete's record contains one."
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "Signing in with Google is "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "how you get in"
              }
            ]
          },
          {
            "k": "text",
            "text": ", since 1 November 2026."
          }
        ]
      },
      {
        "k": "text",
        "text": " Here is what\nis honest about it, because the shorter version would not be:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Google tells Clerk your email address, your name and your profile picture"
                }
              ]
            },
            {
              "k": "text",
              "text": " — that set comes with\nGoogle's basic sign-in and "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "cannot be narrowed"
                }
              ]
            },
            {
              "k": "text",
              "text": "; it is the minimum Google issues to sign someone\nin, not a choice this app made."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "This app reads which account signed in, and, while you have no group, your account record\nat Clerk."
                }
              ]
            },
            {
              "k": "text",
              "text": " Each time you open the app without a group, it asks Clerk for that record. It takes\none thing from it: the email address you sign in with, and only when Clerk marks it verified, to\ncompare with the address you were invited at. Clerk's answer also holds your name, your picture's\naddress and any other email address on the account. The app uses none of those, and stores and logs\nnothing from the answer. Your name and picture are "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "never used and never stored"
                }
              ]
            },
            {
              "k": "text",
              "text": " by this app, no\nathlete's record contains them, and nothing here can display a photo. What the database keeps is an opaque account identifier and nothing else (and,\nuntil you set up your group, the address you were invited at: see \"If you were invited\")."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An athlete under 18 is never asked to sign in"
                }
              ]
            },
            {
              "k": "text",
              "text": ", and never asked for an email address. Sign-in\nis for adults."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "See \"What changed on 1 November 2026\"."
      }
    ]
  },
  {
    "k": "h3",
    "children": [
      {
        "k": "text",
        "text": "If you were invited"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The email address you were invited at, so that you can set up your group."
                }
              ]
            },
            {
              "k": "text",
              "text": " When the\nmaintainer invites you, that address is stored in the database with the date the invitation\nexpires, so that signing in with it for the first time takes you to setup. Setting up your\ngroup removes the address in the same step; what stays is when the invitation was made, when it\nexpired and when it was used, which group it set up, and the random-looking code made for that step. If you never set up, the address is deleted at a clean-up we run by\nhand each week, once 30 days have passed since the invitation expired. It is never in an export,\nand it is only ever an invited adult's."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Clerk holds it too, from the invitation."
                }
              ]
            },
            {
              "k": "text",
              "text": " The invitation is made at Clerk, which runs the\nsign-in, so Clerk has your address before you have an account, whether or not you ever sign in.\nIf you never set up your group, the invitation is deleted at Clerk with the address here, at\nthe same weekly clean-up, or at once if you ask. A sign-in account made from an invitation you never\nused stays at Clerk until you ask us to delete it."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "What you write to the address under \"Asking for anything\""
                }
              ]
            },
            {
              "k": "text",
              "text": " stays in the maintainer's mailbox,\na Gmail account, while you are in the beta, and is deleted when the beta ends or you leave. When\na group or an athlete is deleted, any full copy we emailed and any message naming an erased\nathlete or carrying their numbers are deleted on the day of the deletion (for a group, the\nrest of its mail too), and the emails that confirmed the request once the restore point is\ndeleted (\"Deleting your data\"). "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If a deletion request is cancelled, withdrawn after an\nobjection, or lapses, its emails are deleted at once"
                }
              ]
            },
            {
              "k": "text",
              "text": ", any full copy we emailed, the messages\ntelling the other admins and any reply included. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The emails about removing an adult from a group are kept as\n\"How long we keep it\" says."
                }
              ]
            },
            {
              "k": "text",
              "text": " If you never set up your group, the maintainer's invitation\nemails to you and your replies to them are deleted at the weekly clean-up that deletes the address\nyou were invited at, unless you set up a group from another address we invited."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Athletes aged 13–17"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Athletes under 18 do not have accounts."
          }
        ]
      },
      {
        "k": "text",
        "text": " An adult holds the login, and the profile tiles inside\nthe app are how you switch between athletes."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "But a teen tapping a tile is a teen using this app"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and in practice the athlete is usually the\none doing the logging; that is what it was built for. So:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "A group admin can export the data or have it deleted. Today every adult given a sign-in to\nthe group is an admin, so a group can have more than one."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "The athlete types into the free-text boxes. Nothing filters what they write."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Please tell your athletes what is being recorded."
                }
              ]
            },
            {
              "k": "text",
              "text": " Their weight and their training are being\nkept, and they should know that."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The tiles are a convenience, not a lock."
                }
              ]
            },
            {
              "k": "text",
              "text": " An athlete who taps another athlete's tile can read\nthat athlete's log, including their weigh-ins. If that matters in your group, it is the thing\nto know before you hand over the phone."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "If you would rather an athlete's weight were not recorded at all, simply don't log it; everything\nelse still works."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Who can see it"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Your group"
                }
              ]
            },
            {
              "k": "text",
              "text": ": anyone signed in to it, each with their own sign-in, sees every athlete's\nhistory in the app, weigh-ins included. Only a group admin can download an athlete's export."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The maintainer."
                }
              ]
            },
            {
              "k": "text",
              "text": " The person who runs the app has direct access to the database and can see\neverything in it. There is no technical barrier to that, and pretending otherwise would be false."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Everyone signed in to your group sees every program"
                }
              ]
            },
            {
              "k": "text",
              "text": ": who is on each one, from which day\nand through which day, and, for each athlete, which programs they are on and which workouts were\nmoved to another day, with the reason if one was picked. That includes an adult\nathlete's own programs. These are the same people who can already open every athlete's page."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Nobody else"
                }
              ]
            },
            {
              "k": "text",
              "text": " — no page shows your data to anyone outside your group, there is no advertising,\nno analytics about you, and your data is never sold or shared for anyone else's purposes. Three\npages can be opened without signing in — the landing page, this notice, and the sign-in screen — and\nnone of the three reads your data."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Honest limitations during the beta:"
          }
        ]
      }
    ]
  },
  {
    "k": "ol",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "✅ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The shared access code is gone"
                }
              ]
            },
            {
              "k": "text",
              "text": " (new in this version). Until now getting in took a code that\neveryone in the group typed, with no way to withdraw it from one person — rotating it meant\neveryone had to learn a new one. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Signing in with your own Google account is now the only way in"
                }
              ]
            },
            {
              "k": "text",
              "text": ",\nso access is per-person for the first time. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing someone from the group stops them"
                }
              ]
            },
            {
              "k": "text",
              "text": ": the\napp works out whose data you get from who you are. Ask, and we remove them. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Any admin can ask for another adult\nto be removed, and any adult can ask to leave."
                }
              ]
            },
            {
              "k": "text",
              "text": " We write to whoever asks at the address they sign in\nwith, and go on once they reply from it. First we tell them who else will be told; in a group with two\nadmins, the other will know who asked. We tell an adult who is removed the same day, and they can object;\nwhen an adult leaves or is removed, we tell the other admins. If the admin who joined later asks, the other is told first and can\nobject. If neither admin joined first, if each asks to remove the other, or if the adult has asked for a\ndeletion that is still open, nobody is removed until the maintainer has looked. An adult who asks to leave\ndoes not wait for any of these. A group's last admin is never removed, and cannot leave until another adult\njoins or the group is deleted. If the maintainer takes a removal back, every admin of the group is told\nfirst. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An adult who left or was removed can still ask for a full copy of their own record, or for it to be erased; it stays with the group unless it is erased."
                }
              ]
            },
            {
              "k": "text",
              "text": " ⚠️ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing someone\nhides their membership record rather than erasing it, so it keeps their account identifier and\ntheir 13+ statement until the whole group is deleted."
                }
              ]
            },
            {
              "k": "text",
              "text": " Their sign-in account at Clerk is theirs: "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "only they can ask for\nit to be deleted"
                }
              ]
            },
            {
              "k": "text",
              "text": ", not the group on their behalf. Deleting it removes the account at Clerk;\nthe hidden record keeps its identifier and their 13+ statement until that group is deleted. And signing in still does not mean the app records\n"
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "who"
                }
              ]
            },
            {
              "k": "text",
              "text": " did what. See the limitation below."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Separating one group's data from another's is done in the parts that read your log"
                }
              ]
            },
            {
              "k": "text",
              "text": " (new in\nthis version): who you are signed in as decides which group's data the app will show you, and\nthat is checked on every read and every write. ✅ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The list of exercise names is separated too"
                }
              ]
            },
            {
              "k": "text",
              "text": ":\nevery name the app supplies is written by the project, and the other names in your list were typed\nin your group, which no other group sees, except in the one case \"Movement names\" below\ndescribes, where a name can pass from one group's list to another's. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The\nbeta still starts with a single invited family."
                }
              ]
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Anyone signed in to your group can see any athlete's full history in the app"
                }
              ]
            },
            {
              "k": "text",
              "text": " — including\nan athlete tapping another athlete's tile — "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "and only a group admin can download it."
                }
              ]
            },
            {
              "k": "text",
              "text": " Today every\nadult given a sign-in to a group is an admin, so anyone signed in can still download; the\nlimit applies once people can be invited as members. The tiles are a convenience, not a lock. What is new in this\nversion is that getting in takes "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "your own sign-in and a membership in your group"
                }
              ]
            },
            {
              "k": "text",
              "text": ", and\nnothing else opens the app.\n⚠️ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Why that is still a limitation:"
                }
              ]
            },
            {
              "k": "text",
              "text": " a membership is held by a PERSON, not by an athlete, so one\nmembership opens every athlete in the group — and the app does not record who did what.\nRemoving someone from the group is what closes it for them (limitation 1). Guard your Google\naccount the way you would guard a password."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Who else it passes through"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Running the app means other companies handle some of your data. Each one, and what it gets:"
      }
    ]
  },
  {
    "k": "dl",
    "head": {
      "term": [
        {
          "k": "text",
          "text": "Who it reaches"
        }
      ],
      "desc": [
        {
          "k": "text",
          "text": "What they get"
        }
      ]
    },
    "rows": [
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Neon"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "The database — "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "everything stored"
              }
            ]
          },
          {
            "k": "text",
            "text": "."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Vercel"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Runs the app, so "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "everything you enter passes through it"
              }
            ]
          },
          {
            "k": "text",
            "text": ". It also keeps request logs with your IP address, the time, and the page requested."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "GitHub"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Hosts the public source code, and its automation "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "holds the key to the live database"
              }
            ]
          },
          {
            "k": "text",
            "text": " in order to apply updates."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Sentry"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Error reports when something breaks on the server. Deliberately built to carry none of your data — see below."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Upstash"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "The identifier of whoever is signed in"
              }
            ]
          },
          {
            "k": "text",
            "text": ", briefly, to stop the app being hammered. A counter that expires in minutes. ✅ "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "It no longer receives your IP address at all"
              }
            ]
          },
          {
            "k": "text",
            "text": " (new in this version): the IP was only ever used to stop someone guessing the shared access code, and there is no code to guess. No name, no email, and never any training or weigh-in data."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Clerk"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Runs the sign-in screen, and "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "sign-in is switched on"
              }
            ]
          },
          {
            "k": "text",
            "text": ". Clerk holds your email address, your name, your profile picture, your Google account identifier and your sign-in sessions, and sees your IP address and browser on the sign-in screen and on every page once you are signed in (new in this version: no longer on the home page or this one, below). ⚠️ "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "And, if you joined the waitlist before it closed, your email address — no account attached to it"
              }
            ]
          },
          {
            "k": "text",
            "text": ", on Clerk's page. Never any training or weigh-in data."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Google"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Provides the sign-in, and "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "it is the only sign-in method offered — so everyone who signs in goes through Google"
              }
            ]
          },
          {
            "k": "text",
            "text": ". Google is told that you signed in to this app, and gives Clerk your email address, your name, your profile picture and your account identifier. Nothing about your athletes is sent to Google by the app or by signing in; the Gmail row below is a Google service too, and holds what that row says."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Gmail"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "The mailbox at the address under \"Asking for anything\": "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "what you write to it"
              }
            ]
          },
          {
            "k": "text",
            "text": ", the maintainer's invitation emails, the emails about a deletion or a restore (confirming it with you, telling the group's other admins, and telling each adult athlete whose profile an admin's request would erase), the emails about removing an adult from a group, and about a copy of their record they ask for afterwards, and any full copy of your data we email you. Only the maintainer reads it."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Anthropic"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Only source code, and only when a code review is explicitly requested on a change. Never the database."
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clerk also holds an invited adult's email address from the moment the invitation is made"
          }
        ]
      },
      {
        "k": "text",
        "text": ", before any\naccount exists (\"If you were invited\")."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "On error reports."
          }
        ]
      },
      {
        "k": "text",
        "text": " The app strips cookies, request bodies, form data, query strings and headers\nbefore anything reaches Sentry, there is no error reporting in your browser at all, and no session\nrecording anywhere. The honest version is "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "\"designed and tested to carry none of your data\""
          }
        ]
      },
      {
        "k": "text",
        "text": ", not\n\"cannot\" — an unexpected fragment in an error message is always possible."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "One thing is sent on purpose: when a signed-in request asks for an athlete, a program, a workout or\na workout item that the app will not show it, or asks to rename a movement that is not in the group's\nown list, the app sends Sentry a security event with that item's id and whether it belongs to another group. The id is a random-looking code that also shows when\nthe item was created. The event carries no name and nothing that was logged. This is how an attempt\nto reach another group's data gets noticed."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "The app also sends Sentry a report on purpose when setting up a group is refused, or when Clerk\ncannot be reached to check an invitation. It has one fixed word saying which, the time, and the\ntechnical details every report has (which page, which version of the app). It is built and tested to\ncarry no id, name or address."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "No tracking."
          }
        ]
      },
      {
        "k": "text",
        "text": " No advertising network, no analytics product, no social buttons, no third-party\nfonts. ✅ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "New in this version: opened directly, before you sign in, the home page and this page\nload no Clerk code."
          }
        ]
      },
      {
        "k": "text",
        "text": " Your browser talks to this app, which runs on Vercel (above), and nothing else.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clerk's code loads when you open the sign-in screen, and on every page once you are signed in"
          }
        ]
      },
      {
        "k": "text",
        "text": ",\nfrom clerk.mat-plan.dev — Clerk's own servers, under a name on this app's domain — and opens a\nconnection to them, so Clerk sees your IP address and your browser there, and so does Cloudflare,\nwhich Clerk puts in front of that address. Two edges, so this is exact: if you reach this page from a\nsigned-in page, Clerk's code is already running in your browser; and "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "if you are signed in, opening\nany page directly, this one included, usually sends your browser briefly to Clerk to refresh your\nsign-in"
          }
        ]
      },
      {
        "k": "text",
        "text": " (Clerk then sees the address of the page you asked for). The \"before you sign in\" above is\nthe part that holds for everyone."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Until 2026-11-18 Clerk's code loaded on every page, including this one"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and an earlier\nversion of this paragraph wrongly said the sign-in screen was the only exception (checked against the\nlive site on 2026-11-03). That is fixed, not just disclosed."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Tapping "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Continue with Google"
          }
        ]
      },
      {
        "k": "text",
        "text": " then sends you to Google, which sees your IP address and browser\ntoo. Nothing about your athletes, their training or their weight is ever involved in any of it, and\nClerk's own usage reporting is switched off in this app's code rather than left on by default."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "How long we keep it"
      }
    ]
  },
  {
    "k": "dl",
    "head": {
      "term": [
        {
          "k": "text",
          "text": "What"
        }
      ],
      "desc": [
        {
          "k": "text",
          "text": "How long"
        }
      ]
    },
    "rows": [
      {
        "term": [
          {
            "k": "text",
            "text": "Your training data"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "While you are using the app. Deleted when you ask, and we will ask you once when the beta ends."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "A workout moved to another day"
              }
            ]
          },
          {
            "k": "text",
            "text": " (the move and its reason)"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Until the athlete, the workout, its program or the group is deleted. If it is put back on its own day, the reason goes at once, and the rest as \"What gets logged\" says. Database backups, below, hold it until they expire."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Something you \"delete\" in the app"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "⚠️ "
          },
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Hidden, not erased."
              }
            ]
          },
          {
            "k": "text",
            "text": " See below."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "The timezone cookie"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "One year. ⚠️ The access-code cookie listed here previously no longer exists; a browser still holding one is cleared on its next visit."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Your sign-in session"
              }
            ]
          },
          {
            "k": "text",
            "text": " (a cookie, and the record at Clerk)"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Held by Clerk, not by this app. Its exact length is Clerk's setting and this notice does not yet state it — ask and you will be told. Signing out ends it immediately."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "A waitlist entry"
              }
            ]
          },
          {
            "k": "text",
            "text": " (your email address, no account)"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Held by Clerk. The sign-in screen no longer offers to join. One made before goes when your invitation does, or at a clean-up we run by hand every 30 days. Ask and it is removed sooner."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "The email address you were invited at"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Until you set up your group, when it is removed. If you never do, at a weekly clean-up by hand once 30 days have passed since the invitation expired."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "The address of the admin who asked for a group's deletion"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "About 14 days: from the request until the restore point is deleted (the 7-day pause, then 7 days). Sooner if you cancel. Up to 7 days longer while our last check before the deletion waits for an answer; with none, the request lapses and the address goes. Longer while something on our side holds the deletion up, and, with no fixed limit, while an objection, or a question about who must be told, waits on the maintainer."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "Your 13+ statement"
              }
            ]
          },
          {
            "k": "text",
            "text": " (which version you ticked, and when)"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Until your group is deleted."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "Your invitation at Clerk"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Held by Clerk. If you never set up your group, deleted with the address you were invited at; ask and it is deleted at once. Once you have set up, Clerk's own setting decides — ask and you will be told."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "What you write to us (the maintainer's mailbox)"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "While you are in the beta. Deleted when it ends or you leave, except the emails about a deletion, kept until its restore point is deleted, or deleted at once, any full copy we emailed included, if the request is cancelled, withdrawn or lapses, and the emails about removing an adult from a group, deleted with the record of the removal, or at once if the request is refused or withdrawn, and the emails about a copy of their record an adult asks for after leaving, the copy included, deleted once they tell us they have it, or 7 days after we send it, whichever is first, or, if we send none, once the request is withdrawn or decided; while a request waits on the maintainer, they are kept until it is decided. If you never set up, the invitation emails and your replies go at the weekly clean-up."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "Your theme choice"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "In your browser, until you clear it"
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "The signed-in account identifier, used for rate limiting"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Minutes. ⚠️ No IP address is used for this any more."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "Server error reports"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "30 days"
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "Server request logs"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "24 hours"
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "Database backups"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Point-in-time recovery: 6 hours. A copy made before deleting data, or before changing the database's structure or the data in it, is kept at most 7 days (see below)."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "A record of a deletion or removal you asked for"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "7 days and 6 hours after it is carried out. No one's name, though a group's record holds an email address for about 14 days (above). Longer only in the cases under \"Deleting your data\"."
          }
        ]
      },
      {
        "term": [
          {
            "k": "strong",
            "children": [
              {
                "k": "text",
                "text": "A record that an adult was removed from a group"
              }
            ]
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "7 days and 6 hours after the removal, so that restoring a backup can't let them back in, or longer while an objection to it waits on the maintainer or we are taking the removal back. It holds the date, the internal identifiers of the group and of their membership, whether they, another admin or the maintainer asked, and, if the removal cancelled a deletion they had asked for, which one, until everyone is told. No one's name or email address. If the removal is undone, it is deleted then."
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "An export you have downloaded"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Yours — we cannot keep or delete it"
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "The public source code"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Permanently, including its history"
          }
        ]
      },
      {
        "term": [
          {
            "k": "text",
            "text": "A sign-in account kept after your group is deleted (\"Deleting your data\")"
          }
        ],
        "desc": [
          {
            "k": "text",
            "text": "Held by Clerk until its holder asks for it to be deleted, or, for one that joined another group, until that group is deleted. Nothing else removes it."
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Right now, \"delete\" means \"hidden\"."
          }
        ]
      },
      {
        "k": "text",
        "text": " The app has no Delete button yet. You can "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "clear a\nweigh-in or a wrestling practice"
          }
        ]
      },
      {
        "k": "text",
        "text": " on today or yesterday (tap Change, empty the field, tap its Clear button): that\nhides it, and the app "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "does not offer to put a cleared one back"
          }
        ]
      },
      {
        "k": "text",
        "text": ", so re-enter the right number\ninstead. Anyone signed in to your group can clear any athlete's weigh-in or practice, and the app\ndoes not record who did. A cleared one is not removed from the database, and it is "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "not in the\nexport"
          }
        ]
      },
      {
        "k": "text",
        "text": " (ask for a full copy, below, and it is included). You can also "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "remove an extra"
          }
        ]
      },
      {
        "k": "text",
        "text": " on\ntoday or yesterday. That hides it, and "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Undo"
          }
        ]
      },
      {
        "k": "text",
        "text": " puts it back only until you add or remove another\nextra, or leave or reload the page. After that the app does not offer to put it back, and one from\nyesterday cannot be added again. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Undo"
          }
        ]
      },
      {
        "k": "text",
        "text": " also can't put one back while the day already has 70 extras,\nthe most a day can hold. It stays hidden in the database, is "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "not in the export"
          }
        ]
      },
      {
        "k": "text",
        "text": " (a full\ncopy includes it), and is deleted only when the athlete or the group is. Anyone signed in to your\ngroup can add or remove an extra for any athlete, and the app does not record who did. Apart from a workout move that was put back (\"What gets logged\", above), the only ways anything comes out of the database today are deleting a whole athlete\nor group, and asking for one program, workout or typed item to be removed. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Nothing else automatically removes a hidden row."
          }
        ]
      },
      {
        "k": "text",
        "text": " You should know that before you log\nsomething you might regret."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clear this day."
          }
        ]
      },
      {
        "k": "text",
        "text": " On "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "today's"
          }
        ]
      },
      {
        "k": "text",
        "text": " page, "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clear this day"
          }
        ]
      },
      {
        "k": "text",
        "text": " hides every entry logged for that\nathlete on that day, at once, after you type a word to confirm. Nothing is erased. Unlike a cleared\nweigh-in or practice, a cleared day can be "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "put back"
          }
        ]
      },
      {
        "k": "text",
        "text": ": a banner offers "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Restore all"
          }
        ]
      },
      {
        "k": "text",
        "text": " while that\nday is today or yesterday, so a day cleared today can be put back until the end of tomorrow. After\nthat the entries stay hidden and out of the export; a full copy on request includes them, and\nnothing short of deleting the athlete or the group removes them (though a cleared workout row\nticked again is written over, below). The offer survives a reload,\nbecause nothing about it is held on your phone. Things worth saying plainly:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "It hides from everyone in your group, not just from the person who cleared it."
                }
              ]
            },
            {
              "k": "text",
              "text": " Anyone\nsigned in to your group can clear any athlete's day, and restore it, unless that athlete is\narchived. The app does not record who did either. ⚠️ Per-person sign-in is now the only way in,\nbut the app records no author on an entry, so sign-in alone did not fix this."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A restore sometimes cannot bring an entry back"
                }
              ]
            },
            {
              "k": "text",
              "text": ", when something has since been logged in its\nplace, or, for an extra, when it would put the day over 70 extras; the app says so rather than\nfailing quietly. And ticking a cleared workout row again writes\nthe new numbers over the cleared ones."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Workout names, and any notes written with them, stay."
                }
              ]
            },
            {
              "k": "text",
              "text": " Clearing hides the day's entries, an\nentry's own note included. The workout's name, its superset names and any \"how it felt\" note stay\nwith the day until the athlete or group is deleted."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Nothing is erased yet."
                }
              ]
            },
            {
              "k": "text",
              "text": " A cleared entry stays in the database, out of sight and out of the\nexport, until a removal that runs a set number of days later is built."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "There is still "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "no way to permanently remove one single logged item on demand"
          }
        ]
      },
      {
        "k": "text",
        "text": ": the finest grain for\nremoving logs is an athlete. Ask, and that is done. (One program, workout or typed item can be removed\non request.) If a person's name was typed as a movement and your logs hold it, renaming the\nmovement in the app changes what the app shows, not the name your logs hold. An admin of your group\ncan ask, and it can be replaced with a neutral name on that movement and on your group's logs; the\nlogs themselves stay.\nIt is not done, and we tell you why, if the same words were also typed into a note or label on those\nlogs, or if the new name is already in use."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Getting your data out"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Open an athlete's page and use the export. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Only a group admin can download an export."
          }
        ]
      },
      {
        "k": "text",
        "text": " Today\nevery adult given a sign-in to a group is an admin, so this changes nothing for anyone yet; it\napplies once people can be invited as members. Then an adult who is not an admin can ask for a copy of\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "their own"
          }
        ]
      },
      {
        "k": "text",
        "text": " data (below); a copy of an athlete under 18 goes only to an admin. Anyone signed in to the group\nstill sees weigh-ins and every other entry in the app. You get a zip of spreadsheet files, one per month: the\nstrength log, the bodyweight log and the check-ins: each practice's minutes, and the older check-ins\n(habits, counts and any wake-up time, written as a time of day). A workout an\nathlete logs from a program has one row per exercise in the strength log, with the "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "workout's name as\nit was that day"
          }
        ]
      },
      {
        "k": "text",
        "text": " and its targets. An extra has a row too, with no workout name and no target. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The athlete's name field is never written into the files"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and\nthe folders are named by an internal identifier, not by a person. A workout's name goes out exactly as\ntyped, and a typed movement name and a note on a logged entry or weigh-in go out in the file too, so a\nname typed into any of them goes with it. One change is made on the way out: a value that starts with\n=, +, -, @ or a tab gets a leading apostrophe, so a spreadsheet shows it as text instead of running it\nas a formula."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "What the export does not yet include"
          }
        ]
      },
      {
        "k": "text",
        "text": ", so you are not surprised: the group's name, the daily readiness colour, the \"how it felt\" notes, the per-athlete prescribed\ntargets, any workout moved to another day with its reason (what was logged goes out under the day it was done), the programs you build or copy, which program is a copy of the ready-made one, and who is on which program (only a workout's name and the targets of\nan exercise an athlete logged, in the \"prescribed\" column, go out), whether each logged number was\ntyped, filled in or copied, and the name a movement had when it was logged, if your group has\nrenamed it since (the export uses its current name, in lower case with hyphens for spaces). The export covers your logged training; it is\nnot yet a complete copy."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "An archived athlete still exports."
          }
        ]
      },
      {
        "k": "text",
        "text": " Archiving hides an athlete from the picker; it does not hide\nor delete anything they logged. A group admin finds their export on the "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Group settings"
          }
        ]
      },
      {
        "k": "text",
        "text": "\nscreen, beside their name. ⚠️ If an athlete has logged nothing at all, the app says so rather than handing you an empty\nfile — an empty zip looks exactly like a download that failed."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "If you want everything, ask"
          }
        ]
      },
      {
        "k": "text",
        "text": " and you will be sent a full copy — including anything you have\ncleared or hidden, which the export leaves out, and what Clerk holds about\nyour login: your email address, your name, your profile picture, your Google account identifier, and when\nyou signed in. An adult's copy includes their own 13+ statement (which version, its wording, and when\nthey ticked it), never another adult's. A full copy includes the workouts moved to another day and their\nreasons, earlier moves included. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The full copy of an athlete 18 or older goes only to them."
          }
        ]
      },
      {
        "k": "text",
        "text": "\nSo if an admin asks for one, it leaves out every other athlete 18 or older, and we say which; an admin\ncan still export what those athletes logged, as above. And "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "export before you ask for a deletion"
          }
        ]
      },
      {
        "k": "text",
        "text": ":\nonce an athlete is erased there is nothing left to export."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Deleting your data"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Archiving an athlete is not deleting them."
          }
        ]
      },
      {
        "k": "text",
        "text": " It takes them off the picker so nobody taps their name\nby mistake, and that is all it does: everything they logged is kept, their page still opens for anyone\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "in your group"
          }
        ]
      },
      {
        "k": "text",
        "text": " who has the link or who looks in Group settings, and an admin can still export them. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "A group\nadmin archives an athlete; anyone signed in to the group can rename and restore one."
          }
        ]
      },
      {
        "k": "text",
        "text": " An archived\nathlete is kept in full until you restore them, or until you ask us to delete them."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Ask, and one athlete is erased."
          }
        ]
      },
      {
        "k": "text",
        "text": " Their profile, every session and set they logged, their weigh-ins,\nreadiness, the targets set for them, which programs they were on and when, and the record of each workout of theirs that was moved to another day are "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "permanently removed\nfrom the database"
          }
        ]
      },
      {
        "k": "text",
        "text": ". An admin of the group asks; or an adult athlete may ask about their own\nprofile, in which case each admin is told first but "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "none can cancel it"
          }
        ]
      },
      {
        "k": "text",
        "text": ": only the adult can,\nbecause it is their data. When an admin asks, whatever the athlete's age, every other admin of the\ngroup is told the same day and can object, as for a group deletion; "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "when the athlete is\n18 or older, they are told too"
          }
        ]
      },
      {
        "k": "text",
        "text": ", at the address they sign in with, and can object the same way.\nThe same confirmation, 7-day pause and restore point as a group deletion apply, and \"What\nremains afterwards\" below applies too. When an adult asks about their own profile, an admin\nconfirms, the same way as for a group, which profile is theirs, and the adult confirms twice,\nonce with the request and again just before the deletion, "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "at the address they sign in with"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\nTheir full copy goes only to that address. An admin asking to erase their own adult profile is\nasking as that adult. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "An adult with no sign-in to the group, whoever asks, cannot be told or\nconfirm this way, so the request waits on the maintainer"
          }
        ]
      },
      {
        "k": "text",
        "text": ", who decides case by case before anything\nhappens. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "An adult who left the group or was removed from it is the exception:"
          }
        ]
      },
      {
        "k": "text",
        "text": " they can still ask about their\nown record at the address they signed in with, and an admin who did not ask for the removal, or the\nmaintainer if there is none or we no longer hold who asked, confirms which profile is theirs. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "For them, each admin is told first, even if they ask only for a copy, and the copy is sent once every admin has replied, or after 7 days. If any admin says the profile is someone else's, the request stops until the maintainer has looked."
          }
        ]
      },
      {
        "k": "text",
        "text": " What stays is the group's: the programs you built or copied, any name typed into a program, workout or\nmovement, including copies of that text kept on other athletes' logs, and every sign-in account; an\nadult athlete can ask for their own account to be deleted as well. Any athlete can be erased on\nrequest: every athlete in the app was added by someone using the app."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Before anything is removed, we ask you about three things"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and remove each only if you say so:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "a program only that athlete was ever on;"
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "a workout copied out of such a program into another of your programs, which keeps its own copy of\nthe instructions and targets and the name of the program it came from, so you can keep it, ask us\nto clear that name (we cannot do that yet: until we can, the name stays on the copy), or have the\nprogram it was copied into removed too;"
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "a movement your group typed that only that athlete's log, or a program you chose to remove,\nused."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "A program another athlete has trained on is not removed, and we will tell you. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Nothing you answer\nholds up the athlete's erasure."
          }
        ]
      },
      {
        "k": "text",
        "text": " A program you ask to have removed is removed right after it. If, in\nbetween, another athlete starts on that program or logs against it, it is not removed, and we ask you\nagain; if you don't reply within 30 days, it is kept. If something on our side holds a removal up, we\nmay not be able to clear it ourselves. If it clears, we remove it then; after a week we ask you:\nkeep it, or wait 30 days more. If you don't reply within 30 days, it is kept, and after a wait we ask\nyou once more. A copied\nworkout or a movement you ask to have removed is removed afterwards too, as its own request (below)."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The record we keep of the erasure."
          }
        ]
      },
      {
        "k": "text",
        "text": " It holds "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "no names"
          }
        ]
      },
      {
        "k": "text",
        "text": ": the athlete's internal identifier, the\ninternal identifier of the group the request came from, whether an admin or the adult athlete\nasked, how we confirmed the request, the dates, whether a full copy was taken, whether the erasure has\nbeen done, and the internal identifier of each program we asked you about with your answer (keep or\nremove; never its name), and no login ids unless their account went too. If you withdraw the\nrequest, or it is cancelled or lapses, it is deleted then, and the request's emails, any full copy\nwe emailed included, at once; while an objection (another admin's, or the adult athlete's) waits on\nthe maintainer, or a request waits on the maintainer before anything happens, it is kept; otherwise it is deleted 7 days and 6 hours after the erasure. Removing\na program keeps a record of its own: the internal identifier of the group and of each program\nremoved, and of each copied workout we kept with your answer, and whether it was removed. It is\ndeleted 7 days and 6 hours after the removal. If we had to ask you again, the record is kept until\nyou answer or the 30 days are up: if the program is then kept, the record is deleted straight away;\nif it is removed, 7 days and 6 hours after that. If you chose to wait, the record is kept for the\n30 days of the wait. If it still cannot be removed and we ask you once more, the record is kept until you answer; if you don't reply within 30 more days, the program is kept and the record is deleted. If you asked us to clear the name of the program a\nkept copy came from, the record is kept until we have cleared it, and deleted 7 days and 6 hours\nafter that. We cannot clear it yet, so for now that record has no end date. If the copy is removed,\nor you take the answer back, it is deleted then, or 7 days and 6 hours after the program's removal\nif that is later; if your whole group is deleted, it is deleted with your group's own\nrecord."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "A program (one you copied included), a workout or a movement you typed can't be deleted in the app, but any admin of the group\ncan ask and it is removed."
          }
        ]
      },
      {
        "k": "text",
        "text": " First we tell you which athletes it affects, and offer a change that\ntouches nobody's data instead: a rename where one is possible; for a program, taking everyone off it; for a workout, taking\nit off the week. If an adult athlete is affected, they are told first, can't cancel it, and are sent their own copy of their record of being on it, their targets and any moves of its workouts; the removal waits until they confirm they have it, for at most 3 days. Otherwise it is removed with no waiting period. A copy of the whole database is saved just before the\nremoval and deleted 3 days later. It holds every group's data, so it is not a way to bring back what\nyou asked us to remove: "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "a removal cannot be undone."
          }
        ]
      },
      {
        "k": "text",
        "text": " That is one more reason we offer a change\nthat touches nobody's data first. When the removal is part of an athlete's erasure and comes within 4\ndays of it, no new copy is made: the one saved before the erasure already holds what is removed, and it is deleted 7 days\nafter the erasure."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "The removal keeps a short record: the internal identifier of your group and of what was removed, and of each copy of it we kept, with your answer (and, for a rename, the new name), how we confirmed the request, your answers, whether the removal was carried out and on which database, how many adult athletes were told and when, and the dates, and no one's name. It is deleted 7 days and 6 hours after the removal, longer than that copy is kept, so that it outlasts every backup copy we keep that could still hold what was removed. If a workout or a movement is not removed because the data of an athlete in your group still refers to it, or one of your workouts still uses it, we tell you and ask you again; the record is kept until you answer, and if you don't reply within 30 days of that question, the workout or movement is kept and the record is deleted. If something on our side holds a removal up, the record is kept until that has cleared, which we may not be able to make happen ourselves; if it takes more than a week we ask you again whether to keep it or wait, and if you don't reply within 30 days of that question, it is kept and the record is deleted. If you choose to wait, we wait 30 days more; if it still cannot be removed then, we ask you once more, and if you don't reply within 30 days of that question, it is kept and the record is deleted. If you asked us to clear the name a kept copy of a removed program carries, the record is kept as the erasure section above describes."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "What athletes logged keeps its names: a workout's name as it was on the day, the movement\nnames, the targets as they were prescribed and the name of a superset stay on their logs,\nso a movement something logged still uses is not removed. For a movement your group has renamed,\nthe app shows its current name there, and the log still holds the old one. The athletes' record of\nbeing on a removed\nprogram, the targets set for them on it, and any moves of a removed workout or of a removed program's workouts, are deleted with it, and their logs no longer count toward that program or workout in a per-program report. How it is done is in the public\nrunbook, \"Remove one program, workout or typed item on request\"."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Ask, and your group is deleted: every profile, every logged session, every set, every weigh-in,\nevery readiness note and your program — "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "permanently removed from the database"
          }
        ]
      },
      {
        "k": "text",
        "text": ", not hidden. Your\nsign-in accounts are deleted too, except in two cases. Such an account stays at Clerk as a sign-in\nonly (the details listed under \"Who else it passes through\") and holds none of your group's data:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "an account that has joined another group by the time we delete it, because that group\nsigns in with it;"
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "the account of someone removed from your group before it is deleted, because they are not part\nof your request. They can ask us to delete it, at the address under \"Asking for anything\"."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Today, a deletion cannot be undone"
          }
        ]
      },
      {
        "k": "text",
        "text": " (\"What remains afterwards\" says what is being built). So\nthe steps below stay in place:"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Any admin of the group can ask, and we confirm it with the admin who asked, at the address\nthey sign in with."
                }
              ]
            },
            {
              "k": "text",
              "text": " We write to that address and wait for a reply from it: not a reply to\nwhatever message arrives, even one sent to the address below. This is to stop someone else having\nyour group's data deleted. ⚠️ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Until you can ask in the app itself, that email is the whole\ncheck:"
                }
              ]
            },
            {
              "k": "text",
              "text": " anyone who can read that admin's email could pass it, so guard it the way you would guard\na password."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Every other admin of the group is told the same day,"
                }
              ]
            },
            {
              "k": "text",
              "text": " at the address they sign in with:\nwhat was asked, the date, and that replying objects. We do not tell them who asked. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Each athlete\n18 or older who is not an admin is told the same way:"
                }
              ]
            },
            {
              "k": "text",
              "text": " anyone listed as 18 or older, and anyone\nthe admin who asked tells us has turned 18. An objection from any of them pauses the deletion and\ngoes to the maintainer, who decides whether it goes ahead, with a new date, or is cancelled. Each\nof those athletes can also ask, before the date, for a full copy of their own record, sent only to\nthe address they sign in with. If we cannot tell someone (an athlete 18 or older with no sign-in to\nthe group, for example), the request waits on the maintainer, who decides before anything is\ndeleted."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "There is a 7-day pause"
                }
              ]
            },
            {
              "k": "text",
              "text": " between confirming and deleting, so you can cancel. Nothing is removed\nduring that window. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Just before the deletion we check with the admin who asked once more."
                }
              ]
            },
            {
              "k": "text",
              "text": " No\nanswer is not a yes: if 7 days pass after that message without one, the request lapses, nothing is\ndeleted, and we tell you. A restore point is cut immediately "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "before"
                }
              ]
            },
            {
              "k": "text",
              "text": " the deletion and held for\n"
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "7 days after"
                }
              ]
            },
            {
              "k": "text",
              "text": " it — see \"What remains afterwards\"."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "What remains afterwards, honestly:"
          }
        ]
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Database backups."
                }
              ]
            },
            {
              "k": "text",
              "text": " A point-in-time copy made before the deletion still contains the data until\nthat window expires. We also deliberately hold a restore point for "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "7 days after"
                }
              ]
            },
            {
              "k": "text",
              "text": " deleting, so\nthat a deletion obtained with an admin's email could be put right for that admin; then it is\ndeleted too. For a group's deletion, or an admin's request about any one athlete, the protection of every other admin, and of each athlete 18 or older it would erase, is the message they get on the day\nit is asked: object before the date. ⚠️ "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Today we cannot\nuse it to put a group back:"
                }
              ]
            },
            {
              "k": "text",
              "text": " it is a copy of every group's data, so restoring it would also\nundo every other group's changes since it was made. Until a way to put back one group on its\nown is built and tested, the confirmation and the 7-day pause above are the protection. Once that is built, "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "a deleted group is put back within those 7 days only if the admin who\nasked for the deletion asks"
                }
              ]
            },
            {
              "k": "text",
              "text": ": we confirm it at the address the deletion was confirmed at, exactly\nas for a deletion, and nobody else can ask. If that admin's sign-in was deleted with the group, we\ninvite them again, and once they have signed in we confirm with them once more before access comes\nback. Only that admin's sign-in gets access back; anyone else gets access\nagain only if that admin invites them. An adult athlete's own erasure stays erased if the group\nis put back. "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The 13+ statement is not put back:"
                }
              ]
            },
            {
              "k": "text",
              "text": " the admin is added back to the group by\nhand, and has no statement on record from then on. For now, a group that is put back does not get its\nworkout moves back: each moved workout is due on its own day again, and its reason is not kept. What was\nlogged on the day it had been moved to comes back, but the app can't change it. What is being built puts back a whole group, not one athlete."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A copy made before a change to the database."
                }
              ]
            },
            {
              "k": "text",
              "text": " Before some changes to the database's\nstructure, or to the data already in it, we save a copy of the whole database, kept at most 7 days,\nand sometimes a second copy to try the change on first, deleted when that work is finished and\nnever kept more than 7 days. Anything deleted or removed while such a copy exists (a group,\none athlete, a program, a move that was put back) is still in it until that copy is deleted."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A short record of the deletion itself."
                }
              ]
            },
            {
              "k": "text",
              "text": " So that if a backup ever has to be restored, your\ndeletion is applied again rather than quietly undone. It holds an internal identifier for your\ngroup, your login ids, which of them asked for the deletion and whether each was deleted or\nkept, whether an admin or the maintainer asked, how we confirmed the request, the dates, whether\nyou took a full copy, and whether the deletion has been done — "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "no names"
                }
              ]
            },
            {
              "k": "text",
              "text": ". It also holds "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "the\nemail address of the admin who asked"
                }
              ]
            },
            {
              "k": "text",
              "text": " (which may contain a name), because a restore is confirmed\nthere; it is removed from the record when the restore point is deleted, about 14 days after the\nrequest, or longer in the cases \"How long we keep it\" lists. If your group is ever put back, the record also holds when\nand how that was asked and confirmed, and which backup it was restored from. It is kept outside\nthe source code and the database. It is deleted "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "7 days and 6 hours"
                }
              ]
            },
            {
              "k": "text",
              "text": " after the deletion (or\nafter your group was put back): by then we have deleted the restore point, and the database\nprovider's own point-in-time history reaches back only 6 hours. If you cancel before we have changed anything, the record is deleted then; if you cancel after that, it is kept until the backup made for the deletion is deleted, plus 6 hours. Either way, and when a request lapses, the request's emails are deleted at once."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Server logs"
                }
              ]
            },
            {
              "k": "text",
              "text": " at Vercel, and "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "error reports"
                }
              ]
            },
            {
              "k": "text",
              "text": " at Sentry, for their retention periods. Neither\nshould contain your data, but logs record that requests happened, and Vercel's request logs keep the\naddress of an athlete's page (it carries their internal identifier, not a name) for 24 hours."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Movement names."
                }
              ]
            },
            {
              "k": "text",
              "text": " Every name the app supplies is written by the project. The other names in your\nlist were typed in your group (with the one exception below): a name that is not already in\nthe list is stored as your group's own, and it is deleted with your group. Each log\nkeeps the name the movement had when it was logged. If your group renames one, the app and the\nexport use the current name; the old name stays on the log, and is in a full copy but not in the\nexport. An admin of your group can ask us to replace it\non your group's logs; \"How long we keep it\" above says how, and when we can't. No other group sees a\nname you typed, with one exception: if, through a fault in the app, another group's records\nuse one of those names, that group may keep the name, so its records still read. We tell you\nbefore we start deleting your group; the name may stay even if you then cancel. Nothing else you wrote goes with it. Please type only the name of an exercise there, "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "never a person's name or\nanything personal."
                }
              ]
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A sign-in account kept for one of the two reasons above"
                }
              ]
            },
            {
              "k": "text",
              "text": " — a sign-in only, at Clerk, with none\nof your group's data. It stays until its holder asks for it to be deleted."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Any export you downloaded."
                }
              ]
            },
            {
              "k": "text",
              "text": " That copy is yours and outside our reach."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The public source code."
                }
              ]
            },
            {
              "k": "text",
              "text": " The project is open source. Some early test data — including two\nchildren's first names — was committed to it before this review, and "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "removing a name from the current code does not remove it from the history"
                }
              ]
            },
            {
              "k": "text",
              "text": ". A data correction\nfrom the same period also keeps a few record identifiers, and the times some weigh-ins were saved. That is being worked on, and it is a permanent\nlimitation of having built this in the open."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "Asking for anything"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "To get a full copy of your data, delete your group, correct something, or ask a question:\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "write to matplandev@gmail.com."
          }
        ]
      },
      {
        "k": "text",
        "text": " Any address you write from reaches us. An admin's request to\ndelete a group or one athlete, or to put a group back, is confirmed at the address that admin signs in with,\nso writing from that one is quickest; an adult athlete asking about their own record confirms as\n\"Ask, and one athlete is erased\" says. Please\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "do not"
          }
        ]
      },
      {
        "k": "text",
        "text": "\npost a request publicly — not in a GitHub issue or anywhere else on the open internet — because it\nwould put your group's details on a permanently archived, searchable page."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "About this notice"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "This is not legal advice"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and it is not a lawyer's document. It is an honest description of how\nthis app handles data, written by the person who runs it, reviewed against the actual code rather than\nfrom memory. Every factual claim here traces to a cite in\n"
      },
      {
        "k": "link",
        "href": "https://github.com/ralamode/mat-plan/blob/main/docs/privacy/data-inventory.md",
        "children": [
          {
            "k": "text",
            "text": "data-inventory.md"
          }
        ]
      },
      {
        "k": "text",
        "text": " in the public source."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "text",
        "text": "Bodily measurements of someone under 18 may count as health data under some laws, with obligations this notice\ndoes not attempt to describe. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "If you need that answered, it needs a lawyer, and this document is not\none."
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Reviewed in full against the code and signed off by the maintainer (the household operator),\n2026-10-26. Re-reviewed 2026-11-05"
          }
        ]
      },
      {
        "k": "text",
        "text": " against the retirement of the shared access code, which changed\nwho can get in, what Upstash is sent, and what a refused sign-up leaves behind. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Re-reviewed\n2026-11-19"
          }
        ]
      },
      {
        "k": "text",
        "text": " against the export becoming the household owners' and its rate limit, and against\nClear this day "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(both accepted with the 2026-11-26 sign-off)"
          }
        ]
      },
      {
        "k": "text",
        "text": ". "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-11-20:"
          }
        ]
      },
      {
        "k": "text",
        "text": " \"How it felt\" removed from\nthe text-box list, which no page renders any more "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and so was the old box for typing a movement's name. The Clear this day bullet's heading now says \"workout names, and any notes written with them\" "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-11-26:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the fresh start: the starting household's erasure, the separated list\nof movement names, and the athletes and household that are no longer an exception "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer\nread and approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Signed off for Beta 0 by the maintainer (the household operator), 2026-11-26"
          }
        ]
      },
      {
        "k": "text",
        "text": ", after\nthe fresh start, covering every re-review above.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-01:"
          }
        ]
      },
      {
        "k": "text",
        "text": " \"Technical bits\" now says the database keeps the time each thing was saved and, where it applies, last changed and hidden "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ". A deletion request is confirmed on the email thread the signed consent form was exchanged on, not \"the channel your invitation came through\": invitations now come from the sign-in provider, and replies to them are not known to reach anyone. A request may still arrive at the address under \"Asking for anything\". An adult athlete asking about their own profile confirms from the address they first wrote from, twice, and the owner confirms which profile is theirs. \"Everything here is entered by you\" now excepts what is recorded automatically. The household's name is said to be \"Home\" until setup asks for one "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(maintainer, 2026-12-01)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-10:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the deletion record's new format and the restore it serves: every record of a deletion or removal is kept 7 days and 6 hours, the household's record says which sign-in signed the consent form, who may ask for a deleted household to be put back once that is built, and that today a deletion cannot be undone. Later the same day: everything about a person in the record kept when one athlete is erased is listed, the 3-day copy after removing one program, workout or movement is said not to be a way to undo it, and the contact address and this section now come before the change history "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-11:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the database's new place for an invited adult's email address, held until they set up their household, and the stores outside the app an invitation brings: the invitation at Clerk, the signed consent form in Google Drive, the maintainer's mailbox, and how long a waitlist entry is kept; a consent form for a household never set up is deleted, with its emails, when the invited address is "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-11:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against keeping a program removal's record until a kept copy's \"clear the name\" answer has run, rather than deleting it 7 days and 6 hours after the removal; the choice to clear that name is listed, with the fact that we cannot do it yet. Nothing new is kept in that record. The household's deletion record now says whether the signer or another owner asked, and a household is put back only for a deletion the signer asked for "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-12:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against removing one workout or one movement you typed by a checked script rather than by hand: its record lists your household's internal identifier, each kept copy with your answer, whether the removal was carried out and on which database, and how many adult athletes were told and when, and it is kept while the removal waits on you (at most 30 days after we ask again) or on us (until we have fixed that; after a week we ask again). Still no one's name "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-13:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the copies of the whole database made before a change to its structure or to the data in it: the one kept at most 7 days in case the change goes wrong, and the one made to try the change on first, deleted when that work is finished and never kept more than 7 days. These copies were already being made; the notice now lists them. Neither is a new kind of data, and only the provider that already holds the database holds them "
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(the maintainer approved it)"
          }
        ]
      },
      {
        "k": "text",
        "text": ".\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-14:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against closing the waitlist: the sign-in screen no longer offers to join it, and an entry made before it closed is removed under the same rule.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-16:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against setting up a household: while you have no household, the app asks Clerk for your account record and uses one thing from it, your verified sign-in email address, to compare with your invitation; nothing from the answer is stored or logged. Your name and picture are now said to be never used rather than never read, because they arrive in that answer.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-16:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against how long a removal held up on our side can wait: after a week we ask you to keep it or wait; a wait lasts 30 days, then we ask once more, and with no reply within 30 days it is kept and its record deleted. We no longer say we will fix what holds it up. Nothing new is kept.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-17:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the script that sends invitations and writes the invited address: if you never set up your household, your invitation at Clerk is now deleted with that address, at the weekly clean-up or at once if you ask, where before this notice did not say how long Clerk kept it; and a sign-in account made from an invitation you never used is now said to stay at Clerk until you ask.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-17:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against mat-plan being for people 13 and older, with accounts for adults only, and against confirming a deletion or a restore with the owner who asked, at the address they sign in with. The signed consent form, its email thread and its Google Drive row are gone: none was ever stored. Every other owner is told of a deletion the same day and can object; a deletion whose last check goes unanswered lapses; the asking owner's address is kept about 14 days; and each adult's 13+ statement is listed, with the two kinds of adult who have none on record.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-17:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against erasing an adult athlete's profile: an owner's request is now told to the adult as well, at the address they sign in with, and they can object; an adult's own request is confirmed at their sign-in address, no longer at \"the address they first wrote from\", and an adult with no sign-in, whoever asks, waits on the maintainer; and a cancelled, withdrawn or lapsed request's emails, any full copy we emailed included, are deleted at once. Nothing new is kept.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-18:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against where the 13+ statement is kept: two fields on each adult's membership of a household. Nothing in the app writes them until the setup screen asks, and nothing reads them. A removed member's hidden record keeps the statement until the household is deleted; a household put back after a deletion does not get it back; a full copy carries only your own.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-18:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against deleting a whole household that has adult athletes: each athlete 18 or older who is not an owner is now told the same day, as the other owners are, and can object; one with no sign-in to the household makes the request wait on the maintainer, and the asking owner's address is kept while it waits. Nothing new is stored. The settings screen is named as the app now names it, and the line on exporting says what an export before a deletion is for.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-21:"
          }
        ]
      },
      {
        "k": "text",
        "text": " the notice now says \"group\" and \"admin\" where it said \"household\" and \"owner\", as the app's screens do. Nothing about what is stored, who can see it, how long it is kept or who may ask changed. The other dated lines in this section and the change history below keep the words they were written in.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-23:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the setup screen asking for the 13+ statement: the setup screen now makes a group only with the tick, and which version was ticked, and when, is stored in the two fields that were already there for it. No new kind of information is stored.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-23:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against the setup screen going live: an invited adult now types the group's name, which no screen shows, the export leaves out and only we can change; and a refused setup, or a failed check with Clerk, sends Sentry a report with one fixed word.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-24:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against renaming a movement your group added: any signed-in member can do it, past days and new exports then use the new name, and the old name stays on what was already logged, where an admin can ask us to replace it. A refused rename can send Sentry that movement's id. No new kind of information is stored.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-29:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against extras going live: an exercise can be logged outside the program and\nremoved. A removed one is hidden, with a short Undo. No new kind of information is stored.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-29:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against copying a ready-made program: anyone signed in to a group can copy Daily Five into it, and the app keeps which program is that copy. That mark says nothing about any athlete.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-29:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against moving a workout to another day: the app stores the move and a reason if one is picked. A move put back on its own day is the first thing about an athlete that the app deletes by itself.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-30:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against removing an adult from a group: a short record of the removal and the emails about it are kept, for the times in \"How long we keep it\". The script that removes an adult is not built yet, and no such record is written until it is.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-30:"
          }
        ]
      },
      {
        "k": "text",
        "text": " an extra can now record a distance, with the unit you pick.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "2026-12-31:"
          }
        ]
      },
      {
        "k": "text",
        "text": " re-reviewed against removing an adult from a group: a short record of the removal and the emails about it are kept, for the times in \"How long we keep it\". The script that removes an adult is now built.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Previously re-reviewed 2026-11-03"
          }
        ]
      },
      {
        "k": "text",
        "text": " against the sign-in claims, after sign-in went live on\n1 November 2026 — one of the triggers this notice sets for itself below, which had fired and not been\nanswered. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Re-reviewed again 2026-11-04"
          }
        ]
      },
      {
        "k": "text",
        "text": " against the household-scope change: the app now works out\nwhose data you get from who you are, which made three of the limitations under \"Who can see it\" out of date in the\ndirection of understating what the app protects."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "This notice must be reviewed again when"
          }
        ]
      },
      {
        "k": "text",
        "text": " a new company starts receiving data, a retention period\nchanges, a new kind of information starts being stored, sign-in goes live, or anything is made\npublicly visible. The engineering triggers are in "
      },
      {
        "k": "link",
        "href": "https://github.com/ralamode/mat-plan/blob/main/docs/privacy/data-inventory.md",
        "children": [
          {
            "k": "text",
            "text": "data-inventory.md"
          }
        ]
      },
      {
        "k": "text",
        "text": "."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 31 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"Ask, and we remove them\" now says who may ask for an adult to be removed, who is told, and what an adult who left\nor was removed can still ask for."
                }
              ]
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When an adult is removed from a group, we keep a short record of it"
                }
              ]
            },
            {
              "k": "text",
              "text": " for 7 days and 6 hours,\nor longer in the cases \"How long we keep it\" gives, and the emails about it until that record is deleted. \"How long we keep it\" says what the record holds."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 30 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When an adult is removed from a group, we will keep a short record of it"
                }
              ]
            },
            {
              "k": "text",
              "text": " for 7 days and 6 hours,\nand the emails about it until that record is deleted. \"How long we keep it\" says what the record holds."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An extra can now record a distance."
                }
              ]
            },
            {
              "k": "text",
              "text": " It is stored with the unit you pick, and it goes out in the\nexport."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 29 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "You can log an "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "extra"
                }
              ]
            },
            {
              "k": "text",
              "text": ", an exercise that is not in the program, for today. The app stores what\nyou type for it, and it goes out in the export."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "text",
              "text": "You can remove an extra, today or the day after. Removing hides it; it is deleted only when the\nathlete or the group is."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A day holds at most 70 extras for each athlete."
                }
              ]
            },
            {
              "k": "text",
              "text": " While it is full, "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Undo"
                }
              ]
            },
            {
              "k": "text",
              "text": " and "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Restore all"
                }
              ]
            },
            {
              "k": "text",
              "text": "\ncannot put another one back; it stays hidden. A removed one does not count."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Your group can copy a ready-made program, Daily Five,"
                }
              ]
            },
            {
              "k": "text",
              "text": " and change the copy. The app keeps\nwhich program is that copy. The export leaves out both the program and that mark; a full copy on\nrequest has them. Once an athlete logs its workout, the workout's name and targets go out with\ntheir log, as for any program."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A workout can be moved to another day,"
                }
              ]
            },
            {
              "k": "text",
              "text": " with a reason picked from a short list. Everyone in your\ngroup can see the move and its reason. If it is put back on its own day, the reason is erased."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The export leaves moves out;"
                }
              ]
            },
            {
              "k": "text",
              "text": " a full copy on request has them."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 24 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Anyone in your group can now rename a movement the group added."
                }
              ]
            },
            {
              "k": "text",
              "text": " Past days and new exports use\nthe new name."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The old name is not erased by a rename."
                }
              ]
            },
            {
              "k": "text",
              "text": " It stays on what was already logged, and in a full\ncopy. An admin of your group can ask us to replace it."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 23 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An invited adult can now set up their group in the app,"
                }
              ]
            },
            {
              "k": "text",
              "text": " and types its name. The name is stored\nuntil the group is deleted. No screen shows it yet, and the export leaves it out."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The setup screen now asks for the 13+ statement,"
                }
              ]
            },
            {
              "k": "text",
              "text": " and makes no group without the tick. It stores\nwhich version you ticked, and when, as this notice already said it would."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 22 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When you log a set with its reps left empty, the app can now copy the reps of an earlier set\nthat day,"
                }
              ]
            },
            {
              "k": "text",
              "text": " and it records that the number was copied and from which set. The day page says\n\"copied\" under the number, or names the set while that set still shows the same reps. It is kept,\nshared and deleted with the set it describes. The export does not include it; a full copy on\nrequest does."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 21 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"Household\" is now \"group\", and \"owner\" is now \"admin\","
                }
              ]
            },
            {
              "k": "text",
              "text": " the words the app's screens use.\nThe meaning is the same: who can see what, who can export, who may ask for a deletion and who is\ntold have not changed. The dated entries below keep the old words, and so do the engineering\ndocuments this notice links to and the database."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"A group of exercises done together\" is now \"a superset\","
                }
              ]
            },
            {
              "k": "text",
              "text": " as the day page calls it, so that\n\"group\" means only the people who share a log."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"Family\" is now \"group\""
                }
              ]
            },
            {
              "k": "text",
              "text": " where it meant the people who share a log."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 18 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Where the 13+ statement is kept now exists:"
                }
              ]
            },
            {
              "k": "text",
              "text": " two fields on each adult's membership of a\nhousehold. Nothing fills them until the setup screen asks, and nothing in the app shows them."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing someone keeps their 13+ statement"
                }
              ]
            },
            {
              "k": "text",
              "text": " with their hidden membership record, until the\nwhole household is deleted, as it already kept their account identifier."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A household put back after a deletion does not get its owner's 13+ statement back."
                }
              ]
            },
            {
              "k": "text",
              "text": " The owner\nis added back by hand, so they are now named among the adults with no statement on record, and\n\"before the app can do that itself\" is gone: a put-back owner is always added by hand."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A full copy on request includes your own 13+ statement"
                }
              ]
            },
            {
              "k": "text",
              "text": ", and never another adult's."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When an owner asks to delete the whole household, each athlete 18 or older who is not an owner is\ntold too,"
                }
              ]
            },
            {
              "k": "text",
              "text": " the same day, at the address they sign in with, and can object, which pauses the\ndeletion until the maintainer decides. They can ask for a full copy of their own record before the\ndate. Until now only the other owners were told."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A full copy an owner asks for leaves out every other athlete 18 or older,"
                }
              ]
            },
            {
              "k": "text",
              "text": " and we say which. It\nholds more than an owner can export, so each of those athletes can ask for their own, at the\naddress they sign in with."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If we cannot tell one of them, the request waits on the maintainer"
                }
              ]
            },
            {
              "k": "text",
              "text": " before anything is deleted,\nand the address of the owner who asked is kept while it waits."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"Household settings\" is now \"Group settings\","
                }
              ]
            },
            {
              "k": "text",
              "text": " the name on the screen."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An archived athlete can still be exported."
                }
              ]
            },
            {
              "k": "text",
              "text": " A line that could be read as saying otherwise is\ngone."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 17 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "mat-plan is for people 13 and older, and only adults (18 or older) have accounts."
                }
              ]
            },
            {
              "k": "text",
              "text": " \"Who it is\nfor\", a new section, says so. Each athlete is now described as 13–17 or 18 or older, not as a\nchild or an adult. Still no age and no date of birth."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Each adult ticks one statement when they set up or join a household"
                }
              ]
            },
            {
              "k": "text",
              "text": ", and we store which\nversion they ticked, and when. Adults in a household set up before the statement existed, and an\nadult we add to a household by hand, have none on record. If we learn an athlete is under 13, we\nerase that athlete and tell the household's owners."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The signed consent form is gone, and so are its rows."
                }
              ]
            },
            {
              "k": "text",
              "text": " No form was ever kept, so nothing in\nGoogle Drive is deleted; Google Drive is no longer listed."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A deletion or a restore is confirmed with the owner who asked, at the address they sign in\nwith,"
                }
              ]
            },
            {
              "k": "text",
              "text": " not on a consent form's email thread. Every other owner is told the same day and can\nobject, which pauses the deletion until the maintainer decides; the same holds when an owner asks\nto erase any one athlete, and, when that athlete is 18 or older, they are told too and can object (below). For an\nadult athlete's own request each owner is told, but nobody can object: only that adult can cancel it. If our last check before a\ndeletion goes unanswered for 7 days, the request lapses and nothing is deleted. Only the owner who\nasked can have a deleted household put back."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The address of the owner who asked is kept about 14 days"
                }
              ]
            },
            {
              "k": "text",
              "text": ", in the record of the deletion, until\nthe restore point is deleted, and longer in the cases listed there. It is listed under \"How long we keep it\"."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "\"Children\" is now \"Athletes aged 13–17\"."
                }
              ]
            },
            {
              "k": "text",
              "text": " The tiles are still a convenience, not a lock."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When an owner asks to erase an athlete 18 or older, that adult is told too,"
                }
              ]
            },
            {
              "k": "text",
              "text": " at the address\nthey sign in with, and can object, which pauses the erasure until the maintainer decides."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "An adult asking to erase their own profile confirms at the address they sign in with,"
                }
              ]
            },
            {
              "k": "text",
              "text": " not at\n\"the address they first wrote from\", and their full copy goes only there. An owner asking to erase\ntheir own adult profile is asking as that adult. An adult with no sign-in to the household, whoever\nasks, waits on the maintainer, who decides case by case."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The emails of a deletion request that is cancelled, withdrawn after an objection, or lapses are\ndeleted at once,"
                }
              ]
            },
            {
              "k": "text",
              "text": " any full copy we emailed included."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 16 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Setting up your household reads your sign-in email address from Clerk."
                }
              ]
            },
            {
              "k": "text",
              "text": " While you have no\nhousehold, the app asks Clerk for your account record each time you open it, and uses one thing from\nthe answer: the email address you sign in with, when Clerk marks it verified, to check it against\nthe address you were invited at. Nothing from the answer is stored or logged."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Your name and picture are now said to be \"never used\", not \"never read\"."
                }
              ]
            },
            {
              "k": "text",
              "text": " They are part of\nClerk's answer, so the app receives them; it uses neither and stores neither."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A wait on a held-up removal now lasts 30 days."
                }
              ]
            },
            {
              "k": "text",
              "text": " If a program, workout or movement you asked us\nto remove cannot be removed for more than a week because of something on our side, we ask you to\nkeep it or wait. A wait lasts 30 days; if it still cannot be removed, we ask you once more, and if\nyou don't reply within 30 days, it is kept and the record of the request is deleted. We no longer\nsay we will fix what holds it up: sometimes we cannot, and then it is kept."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 14 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The waitlist is closed."
                }
              ]
            },
            {
              "k": "text",
              "text": " The sign-in screen no longer offers "
            },
            {
              "k": "em",
              "children": [
                {
                  "k": "text",
                  "text": "\"Join waitlist\""
                }
              ]
            },
            {
              "k": "text",
              "text": ". Getting an\naccount is by invitation only."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If you joined the waitlist before it closed, Clerk may still hold your email address"
                }
              ]
            },
            {
              "k": "text",
              "text": ", under\nthe same rule as before: it is removed when your invitation goes out, and otherwise at a clean-up we\nrun by hand every 30 days. You can ask to be taken off it sooner: write to the address under\n\"Asking for anything\"."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If you are not invited and try to sign in,"
                }
              ]
            },
            {
              "k": "text",
              "text": " Google's consent screen still comes first. Once you\nagree on it, Clerk is given your email address, your name, your profile picture and your Google\naccount identifier, and only then is the sign-in refused. That was true before the waitlist opened.\nWe do not yet know whether Clerk keeps a record of a refused sign-in. If you want one deleted,\nwrite to the address under \"Asking for anything\", and we will tell you what we found either way."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 13 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Copies of the database made before a change to it are now listed."
                }
              ]
            },
            {
              "k": "text",
              "text": " They are kept at most 7\ndays, and a copy made only to try the change on is deleted when that work is finished. These\ncopies were already being made; the notice now lists them."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 12 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing one workout or one movement you typed now keeps its record while it waits on you."
                }
              ]
            },
            {
              "k": "text",
              "text": "\nIf an athlete's data in your household still refers to it, it is not removed: we ask you again,\nand the record is kept until you answer, at most 30 days after we ask (before, it was deleted at\nonce). If something on our side holds it up, the record is kept until we have fixed that, where\nbefore it was deleted at once. The record now also lists your household's internal identifier and\nwhether the removal was carried out and on which database, and the notice now lists the count of\nadult athletes told, which it already held. Still no one's name."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "For a set logged from a program, the app now records whether each number was typed or filled in\nfrom the program's target."
                }
              ]
            },
            {
              "k": "text",
              "text": " It is worked out from what was sent, never asked for, and nothing\nabout the person is inferred from it. It is kept, shared and deleted with the set it describes.\nThe export does not include it; a full copy on request does."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 11 December 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(The consent-form parts of this section were superseded on 17 December 2026: no form was ever kept,\nand a deletion is confirmed with the owner who asked. The text is left as published rather than\nrewritten.)"
          }
        ]
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "If you are invited, the database now has a place for your email address"
                }
              ]
            },
            {
              "k": "text",
              "text": ", so that your first\nsign-in takes you to set up your household. Setting up removes it; if you never do, it is deleted\nat a weekly clean-up by hand once 30 days have passed since the invitation expired. Nothing is\nstored there until invitations are sent this way."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Clerk holds an invited adult's address from the invitation"
                }
              ]
            },
            {
              "k": "text",
              "text": ", before any account exists. This\nwas already true of every invitation; the notice now says so."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Your signed consent form, kept in Google Drive, and the mailbox you write to are now listed"
                }
              ]
            },
            {
              "k": "text",
              "text": "\nunder \"Who else it passes through\", with how long each is kept. If you never set up your\nhousehold, your form and its emails are deleted when the address you were invited at is."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A waitlist entry now has a stated rule:"
                }
              ]
            },
            {
              "k": "text",
              "text": " it is removed when your invitation goes out, and\notherwise at a clean-up we run by hand every 30 days. Before, this notice said how long was not\nyet stated."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The record of removing a program is kept longer when it is still waiting to clear a name."
                }
              ]
            },
            {
              "k": "text",
              "text": " If\nyou asked us to clear the name of the program a kept copy came from, the record is kept until we\nhave done it, rather than deleted 7 days and 6 hours after the removal. We cannot clear names yet.\nThis also applies to answers given since 10 December 2026. Nothing new is kept in it."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "When you are asked about a copied workout, you can ask us to clear the name of the program it\ncame from."
                }
              ]
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The record of a household's deletion now says whether the adult who signed the consent form or\nanother owner asked for it."
                }
              ]
            },
            {
              "k": "text",
              "text": " Only a deletion the signer asked for can be put back, at the\nsigner's request."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 10 December 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(The consent-form parts of this section were superseded on 17 December 2026, as above.)"
          }
        ]
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Every record of a deletion or removal is now kept for the same time: 7 days and 6 hours after\nit is carried out, then deleted."
                }
              ]
            },
            {
              "k": "text",
              "text": " For removing a program, a workout or a typed movement on its\nown, that is "
            },
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "about four days longer"
                }
              ]
            },
            {
              "k": "text",
              "text": " than before (it was 3 days); for a household or an athlete\nit is about the same as before, now stated exactly. A record still waiting on your answer is kept\nwhile it waits, as before. The record of removing a program, a workout or a typed movement on its\nown was not listed before; it now is, under \"Deleting your data\"."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The record of a household's deletion now says which sign-in signed the consent form, whether\neach sign-in was deleted or kept, and whether the deletion is done."
                }
              ]
            },
            {
              "k": "text",
              "text": " If the household is ever put\nback, it also says when and on which email thread that was asked, and which backup it was restored\nfrom."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A deletion still cannot be undone."
                }
              ]
            },
            {
              "k": "text",
              "text": " We now say how putting a household back will work once it\nis built: within the 7 days the restore point is held, only the adult who signed the consent form\ncan ask, confirmed on that form's email thread, and only their sign-in gets access back. It will put\nback a whole household, not one athlete."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The record kept when one athlete is erased has not changed; the notice now lists everything in\nit about a person."
                }
              ]
            },
            {
              "k": "text",
              "text": " It\nalso holds how we confirmed the request, the dates, whether a full copy was taken, and whether the\nerasure is done. The notice had left these out."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing one program, workout or typed movement cannot be undone, and the notice now says so."
                }
              ]
            },
            {
              "k": "text",
              "text": "\nThe 3-day copy was called a restore point; it was never a way to bring back one family's removal.\nNothing about the copy changed."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 9 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing a program alongside an athlete is built, so nothing holds up an athlete's erasure."
                }
              ]
            },
            {
              "k": "text",
              "text": " A\nprogram you ask to have removed when an athlete is erased is removed right after the erasure, or,\nwhen an adult asked for their own erasure, once you have answered. If, in between, another athlete starts on it or logs against it, it is not removed\nand we ask you again; with no reply within 30 days, it is kept."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Removing a program keeps a short record of its own,"
                }
              ]
            },
            {
              "k": "text",
              "text": " with the internal identifiers of your\nhousehold, the programs removed and any copied workout we kept with your answer. No names. It is\nkept until the restore window covering the removal has passed."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 7 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Erasing one athlete: asking to remove a program at the same time can hold up a child's erasure,\nnever an adult's own."
                }
              ]
            },
            {
              "k": "text",
              "text": " \"Deleting your data\" says we ask, before an athlete is erased, about a\nprogram only they were on, a workout copied out of it, and a movement only they used, and remove\neach if you say so. Removing the program is not built yet. If the household owner asked for the\nerasure, as for every child, and you ask for the program to be removed, the athlete is not erased\nuntil it can be, and we tell you; or you can keep it for now and ask for it to be removed\nafterwards, so the athlete's data goes at once. If an adult asked to erase their own profile, it\ngoes ahead whatever you answer, and a program you ask to have removed is removed afterwards. A\ncopied workout or a movement is removed after the athlete is erased, as its own request, and holds\nnothing up."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "The record of an athlete's erasure holds three more things:"
                }
              ]
            },
            {
              "k": "text",
              "text": " the internal identifier of the\nhousehold the request came from, whether the owner or the adult athlete asked, and the internal\nidentifier of each program we asked you about, with your answer. No names. While an erasure\nwaits, that record is kept for as long as it waits; if you withdraw the request, it is deleted\nthen."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 6 December 2026"
      }
    ]
  },
  {
    "k": "ul",
    "items": [
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Deleting your household says which sign-in accounts are kept."
                }
              ]
            },
            {
              "k": "text",
              "text": " Until now this notice said every\nsign-in account is deleted with the household. Two are kept: one that has joined another household,\nand one of someone removed from your household before it is deleted. See \"Deleting your data\"."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "A movement name another household's records already use may stay with that household."
                }
              ]
            },
            {
              "k": "text",
              "text": " \"Movement\nnames\" said every name your household typed is deleted with it, and that no other household sees\nit. Such a name can stay: if, through a fault in the app, another household's records use it, that\nhousehold may keep it when yours is deleted. We tell you first."
            }
          ]
        }
      ],
      [
        {
          "k": "p",
          "children": [
            {
              "k": "strong",
              "children": [
                {
                  "k": "text",
                  "text": "Only the person removed from a household can ask for their sign-in account to be deleted."
                }
              ]
            },
            {
              "k": "text",
              "text": " \"Honest\nlimitations during the beta\" used to say a household could ask for that too. It cannot: the account\nis that person's, not the household's."
            }
          ]
        }
      ]
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 26 November 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The app was started fresh."
          }
        ]
      },
      {
        "k": "text",
        "text": " On the maintainer's decision, the household the app started with, and\neverything logged in it, was erased; the adults' sign-in accounts were kept and joined to a new, empty\nhousehold, so nobody had to sign up again. Before that, each athlete's data was offered as an export.\nThe app was not paused, so anything logged after that export and before the erasure was erased too,\nand for that time a signed-in adult had no household to open; the restore point holds it. That restore\npoint, from just before, is held for 7 days and then deleted. The old list of movement names went\nwith it: every name the app supplies is now written by the project, and the only other names in a\nhousehold's list are ones it typed itself. So the two limitations about shared\nnames are gone, and the athletes the app started with are no longer an exception to erasure."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 20 November 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(This section describes what was true on 20 November 2026. The notes and names it mentions were\nerased with the starting household on 26 November 2026.)"
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "\"How it felt\" and the box for typing a movement's name are no longer listed as text boxes."
          }
        ]
      },
      {
        "k": "text",
        "text": " No\npage shows either any more. A note or a movement name typed there before is still kept with its\nworkout, as \"How long we keep it\" says. A movement you add in the program builder is still named by\nwhat you type, and is still in that list."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 19 November 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clear this day is in the app."
          }
        ]
      },
      {
        "k": "text",
        "text": " On today's page, it hides every entry logged for an athlete that\nday, after you type a word to confirm, and "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Restore all"
          }
        ]
      },
      {
        "k": "text",
        "text": " puts them back while the day is today or\nyesterday. Anyone signed in to the household can do either. Nothing is erased; see \"How long we\nkeep it\" above."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Removed two notes that said no page logged a workout yet."
          }
        ]
      },
      {
        "k": "text",
        "text": " The day page has logged workouts since\nan athlete could be put on a program, so a workout logged there is kept and exported as this notice\ndescribes."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Only a household owner can download an athlete's export."
          }
        ]
      },
      {
        "k": "text",
        "text": " Any other sign-in is refused the\ndownload, and the export link is not shown to it. Everyone signed in to the household still sees\nevery athlete's history in the app, weigh-ins included. Today every adult given a sign-in to a\nhousehold is its owner, so nobody's access changes yet: this is a rule that now exists, for when\npeople can be invited as members. An adult member exporting their own data is planned for later.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The export is also rate-limited per signed-in person"
          }
        ]
      },
      {
        "k": "text",
        "text": ", with room to export every athlete of a full\nhousehold before deleting anything."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 5 November 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(The waitlist half of this section was superseded on 14 December 2026, when the waitlist closed — see\nthe section of that date. The text is left as published rather than rewritten.)"
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "The shared access code is retired."
          }
        ]
      },
      {
        "k": "text",
        "text": " Until now getting into the app took two things: this\nhousehold's access code AND a sign-in. The code is gone, and "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "signing in with your own Google\naccount is the only way in"
          }
        ]
      },
      {
        "k": "text",
        "text": ". Nothing else opens the app. This supersedes the paragraph below, which\nsaid both were required \"until the code is retired in a later release\" — this is that release."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Upstash stops receiving your IP address."
          }
        ]
      },
      {
        "k": "text",
        "text": " It was only ever used to count failed guesses at the\nshared code, briefly, and there is no code to guess. Upstash now sees only the identifier of whoever\nis signed in, for the same few minutes, to stop the app being hammered. That is a reduction in what\none of our processors is given, so it is recorded here rather than only in the source."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "There is now a waitlist, and joining it stores your email address."
          }
        ]
      },
      {
        "k": "text",
        "text": " The sign-in screen offers\n"
      },
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "\"Want early access? Join waitlist\""
          }
        ]
      },
      {
        "k": "text",
        "text": ". ⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "That link leaves this app."
          }
        ]
      },
      {
        "k": "text",
        "text": " It opens a page at\naccounts.mat-plan.dev, run by "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clerk"
          }
        ]
      },
      {
        "k": "text",
        "text": " — it is on a sub-domain of this app's\naddress, so it looks like us, but it is theirs, and it does not carry a link to this notice. If you\nsubmit your address there, "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Clerk stores it"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and we can see it. Nothing else is asked for and no\naccount is created.\n"
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "How long Clerk keeps a waitlist entry is Clerk's setting, and this notice does not yet state it —\nask and you will be told."
          }
        ]
      },
      {
        "k": "text",
        "text": " It is not guessed at here. "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "You can ask to be taken off the list at any\ntime"
          }
        ]
      },
      {
        "k": "text",
        "text": ", whether or not you were ever invited: write to the address under \"Asking for anything\"."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Signing IN still needs an invitation, and Google's consent screen comes first."
          }
        ]
      },
      {
        "k": "text",
        "text": " Google's screen\nappears "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "before"
          }
        ]
      },
      {
        "k": "text",
        "text": " this app checks whether your address was invited — so an address that is then\nrefused has already passed its email address, name and profile picture to Clerk. That part is\ncertain: it follows from the order the two screens run in. ⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "What we do not yet know is whether\nClerk keeps a record of a refusal"
          }
        ]
      },
      {
        "k": "text",
        "text": ", and this notice will not guess. If it does, you can ask for it\nto be deleted, and we will tell you what was found either way."
      }
    ]
  },
  {
    "k": "h2",
    "children": [
      {
        "k": "text",
        "text": "What changed on 1 November 2026"
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "em",
        "children": [
          {
            "k": "text",
            "text": "(This section describes what was true on 1 November 2026. The access-code half of it was superseded\non 5 November 2026, and what it says about the waitlist on 14 December 2026, when the waitlist closed —\nsee those sections above. The text is left as published rather than rewritten.)"
          }
        ]
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Sign-in with Google is switched on."
          }
        ]
      },
      {
        "k": "text",
        "text": " You sign in with your Google account, and you "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "also"
          }
        ]
      },
      {
        "k": "text",
        "text": " need\nthis household's access code — both are required until the code is retired in a later release. Clerk\nholds your account and your sign-in sessions; Google tells Clerk your email address, your name, your\nprofile picture and your Google account identifier. What each of them holds is listed in the table\nabove. Nothing about your athletes is sent to either of them."
      }
    ]
  },
  {
    "k": "p",
    "children": [
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "How your agreement is recorded."
          }
        ]
      },
      {
        "k": "text",
        "text": " Getting an account is still by invitation, so the record of who\nwas asked, and when, is the invitation itself — this app does not store a separate consent timestamp.\n⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "Joining the waitlist is not that"
          }
        ]
      },
      {
        "k": "text",
        "text": ": it is you asking us, not us asking you, and the only record\nof it is the address Clerk holds.\n⚠️ "
      },
      {
        "k": "strong",
        "children": [
          {
            "k": "text",
            "text": "This paragraph used to end "
          },
          {
            "k": "em",
            "children": [
              {
                "k": "text",
                "text": "\"if you would rather not have an account, say so and the shared code\nkeeps working for you\""
              }
            ]
          },
          {
            "k": "text",
            "text": ", and that stopped being true on 1 November 2026."
          }
        ]
      },
      {
        "k": "text",
        "text": " An adult now needs a Google\naccount to get in; there is no longer a way in with the access code alone. (A child still never signs\nin — they use a device an adult has already unlocked.) If you would\nrather not have one, the honest answer is that the app cannot be used without it — which is a\nlimitation you should hear before you start, not at the door."
      }
    ]
  }
] as const;
