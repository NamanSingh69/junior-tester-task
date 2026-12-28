# A work test for junior software testers

Every applicant gets their own small order page for an invented shop, with twelve written rules. The page breaks five of them. The applicant finds out which, shows each fault with one test, and says what to fix first. It takes a browser and is planned for about 60 minutes.

![The order page after one saved order, and part of the hand-in form](docs/pages.png)

## What is different for everybody, and what is not

- Shop, prices, limits, coupon, dates and the five faults come from the applicant's code. 22 different faults are in use.
- Everybody gets two faults that show up in ordinary orders and three that need a test at the edge, so nobody gets a clearly easier page.
- The page and the marker run the same code, so the answer key cannot differ from the page.

## Marking: fixed rules, no AI

| Points | For |
|---:|---|
| 40 | the broken rules found; half if the test does not show the fault |
| 30 | one test for each that shows it, with the value seen and the right value |
| 20 | reliable statements: 5 off for a false alarm, 4 off for calling a broken rule fine, nothing off for "not tested" |
| 10 | what to fix first: a fault that quietly spoils saved orders |

There is no list of accepted answers. The marker runs the applicant's own test on a right page and on theirs, so any test that shows the fault counts. It then prints the reason for every point lost and up to five interview questions about that person's own work.

## Use it

Node 18 or newer, nothing to install.

    node make.js ASHA-01                          # out/ASHA-01/applicant goes to the applicant
    node mark.js out/ASHA-01/KEY-do-not-send.json findings.json

## What a score means

`node testers.js` marks invented testers on 300 different pages:

| Invented tester | Lowest | Middle | Highest |
|---|---:|---:|---:|
| Tries every edge, finds the cause | 100 | 100 | 100 |
| Tries every edge, but blames every rule that looks wrong | 50 | 60 | 80 |
| Tries only ordinary orders | 46 | 46 | 46 |
| Calls everything broken, tests nothing | 20 | 20 | 30 |
| Says that everything works | 0 | 0 | 0 |

## Limits

- **No person has done it yet.** The 60 minutes, and whether good testers really score higher, are guesses until some do.
- The faults can be read in the page's source. An applicant, or an AI given the file, may find them that way. A hosted version should keep the rules on the server.
- It measures careful testing of one small page. It says nothing about test plans, automation or work in a team.

## Checks

`node --test` runs the marking tests. `python tests/browser_check.py` does the whole task in Chromium on three different pages, from the first click to the mark.

Written with the help of an AI assistant (Claude). MIT licence.
