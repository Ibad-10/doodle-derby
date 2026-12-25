# Features

**What it is:** a party game for phones. Friends join a room, draw an animal for the same riddle, guess each other's doodles while the animals train, then race them live.
**Hero moment:** your wobbly doodle, alive in clay, is thrown across a desert by a boulder and still wins in front of its own drawing.

Status: `todo`, `designing`, `building`, `built` (its own tests pass), `done` (the owner has played and accepted it). "Done when" is something anybody can check.

## Must have
| ID | Feature | Why | Done when | Status |
|---|---|---|---|---|
| M1 | Desert and snow courses with real bends and gentle hills | The race is the weakest part today | Every bot finishes both; a race takes 30 to 60 s | built, owner to play |
| M2 | Obstacles that suit each world, seen in advance, funny when they hit | Today they are the same three balls and sticks | At least 5 kinds a course; none traps anyone | built, owner to play |
| M3 | Camera behind and above; on a phone animals run by themselves, on a keyboard you hold Up; gears are automatic | Most people play on a phone | A full race with one thumb at 390 x 844 | built, owner to play |
| M4 | Rooms by code, 5 racers, bots in empty places | The point of the new version | 5 robot players finish 3 rounds; one drops and a bot takes over; all see the same order | built; live on this laptop only |
| M5 | Guess the Doodle, during training and as its own mode | Fills the wait; fun alone | A full round works alone and with friends; no answer leaks | built, owner to play |
| M6 | Lower Modal cost by cutting idle time only, never quality | Idle machines cost more than work | Training machines stop about 30 s after use; nothing wakes in a lobby; training effort and clay quality are unchanged | changed and tested, not deployed |
| M8 | Clay for every player, and no dull waits | The clay is what makes it look good | Every human's animal races in clay when the sculptor works; the game opens in under 5 s on ordinary 4G; nobody looks at a loading screen for more than 5 s | building: real 4G load time and clay in rooms not measured |
| M7 | Training camp animation instead of the coach's notebook | Players do not care about jobs | No server words or numbers on screen | built |
| M9 | Phone screens that are easy to use | Most people play on a phone, and the owner found drawing cramped there | On 390 x 844 the paper fills the width and at least half the height; every button is 44 px or more; nothing is cut off or covered | drawing screen built; other screens and a real phone still to check |
| M10 | One new look: less Christmas, a colour and badge for each player in lobby, guessing, race and podium, less text, more movement between screens | The owner wants a real game, not a hackathon demo | Applied to every screen from `agents/ui/STYLE.md`, after the owner has seen the pictures | building: remaining old screens, "Demo data" and Santa still to go |
| M11 | A new course every race: random bends, hills and obstacles from one seed | The owner asked for variety | Every phone builds the same course; 600 seeds pass the safety test; bots finish 20 random courses in each world | built |
| M12 | Obstacles, crowd and finish that look finished | The owner is not sure about some obstacles, wants a better crowd and a line you cross under the board | The owner has seen and kept each obstacle; the arch stands on the line | built, owner to choose which obstacles stay |
| M13 | Runs smoothly on phones | Hits, jumps and new scenery must not make it heavy | Five racers under 6 ms a frame on the laptop, scene within 45,000 triangles and 55 draws, automatic quality, and tried on the owner's phone | building: some views reach 112,000 triangles; not tried on a real phone |
| M14 | Guess the Doodle as its own game with friends | The owner wants our own idea, not a skribbl.io copy | See `docs/GUESS.md`; 5 robot players finish a match in a room, no answer leaks, nothing costs money per guess | built, owner to play |
| M15 | A landing page where something is always happening, and you can draw right on it | The owner found the new one empty and wants fun and movement | A scribble on the title comes alive and runs, with no server; the real desert and snow race plays behind it once the tracks are finished | built, owner to play |
| M16 | Results as a show with one clear next step | The owner called the board cluttered | Big podium, one main button, one share button, everything else under More with nothing removed; no scrolling on a phone | built |

## Should have
| ID | Feature | Done when | Status |
|---|---|---|---|
| S1 | 8 to 12 more bots, picked at random | No repeats inside a match | todo |
| S2 | Podium for 5 with doodles beside animals, votes, points and awards | Works in rooms and alone | built |
| S3 | Share card for Twitter | One tap saves a picture with doodle, animal and place | built |
| S4 | Animals shove each other when close | Never traps or throws anyone off the course | built |
| S5 | Better drawing reader (`fix/drawing-reader`) | Scores clearly better than today's | todo |
| S6 | Jungle and candy worlds | Same checks as M1 | built: jungle and candy |

## Nice to have
| ID | Feature | Status |
|---|---|---|
| N1 | Emoji reactions | built |
| N2 | Photo-finish replay of the last 3 seconds | built: three seconds in slow motion, then the photo |
| N3 | Daily riddle | built: the same riddle and road for everybody each day |
| N4 | Weekly leaderboards and best guessers | daily top ten and the week's winners built, needs the new helper online; best guessers of the day and week built, needs the rooms server online |
| N5 | Doodle gallery, once there is moderation | todo |
| N6 | Hats and colours | todo |
| N7 | Watching a full room | late joiners can watch; the rest todo |

**Owner's rule (25 December): quality and smooth play come before cost.** Save money on idle machines, never on clay, training or looks.

Before a tweet: new name, limits and budgets set, load test.
