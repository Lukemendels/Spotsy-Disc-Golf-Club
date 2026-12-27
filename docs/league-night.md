# Thursday league rehearsal

This run uses eleven fictional players and a UDisc-format workbook. It exercises a single league night with an organizer and three separate player browser sessions.

## What to look for

1. Open **Run league night** as the organizer. Alex can save a profile before the table opens. **Open check-in** displays the QR code and the player link.
2. Alex chooses MA3, brings Spotsy 29 and Stafford 18 and requests the ace pot. The player is checked in but still owes the entry. Mark it paid only after collecting it.
3. A second Alex River joins MA4. Their UDisc usernames distinguish them. An invalid tag is rejected, a duplicate prompts a warning, and the correction to 24 reaches the first phone. Refreshing retains the payment and the correction.
4. Check in nine walk-ups. Morgan asks to link a phone to an existing guest entry. Confirm in person and approve the request. Morgan can see tag 3 and the roster stays at eleven.
5. At 5:45 the organizer builds cards, closing check-in. Finalize and call out groups of three, four and four on holes 1, 3 and 5. Phones say to listen. Full groups and starting holes are visible to the organizer.
6. Upload the workbook and review both Alex entries. Skipping a player with no other score blocks saving. Restore the match and save. The Alex who shot three under gets Spotsy 2 and Stafford 4 in the proposed handoff. Verify the ace on hole 2 and the entry payment. Reopening results and uploading the same workbook again leaves a single set of scores.

The organizer controls closing time. Check the course, times and tie policy with the club. The current handoff uses the lower incoming tag as the tiebreaker. Confirm payouts and tag exchanges in person.

## Repeat the browser test

Use Node 24, Java 21 and a clean checkout. Start with fresh emulators. The test refuses other project IDs or emulator addresses.

```sh
npm ci
npx playwright install chromium
npx --yes firebase-tools@14.22.0 emulators:exec --project demo-spotsy --only auth,firestore --config firebase.demo.json "node tests/league-night.mjs"
```

An existing Chromium executable can be selected with BROWSER_EXECUTABLE. The test starts a local Vite server and uses a test-only transform to replace the Google account chooser and connect to the local Auth and Firestore emulators. It loads the repository rules against the emulator default database, blocks off-machine requests from the browser, and disables service workers. There is no test sign-in option in the deployed app.

For the separate signed-out check, run `npm run build`, then `npm run preview -- --host 127.0.0.1` in one terminal and `npm run test:browser` in another. For a Pages build, set DEMO_URL to the full preview URL including the project path and trailing slash. This replaces the old smoke test that expected local demo personas. Casual-round management and event creation are outside this league test.

## Before a club rollout

- Only the configured verified account has organizer access. A second organizer needs an approved role in both app and rules. Do not share a login.
- The league still uses one fixed event record. A calendar event does not create a new roster. Add dated events with separate check-in links and preserved history before running back-to-back weeks.
- Verify a real Google sign-in, a physical QR scan, deployed rules and indexes on the named database, and a returning phone with a cached app. Use a separate test project and a representative club export. The rehearsal does not verify real payments or an actual UDisc account.
