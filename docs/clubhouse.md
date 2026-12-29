# Running the Spotsy clubhouse

Anyone can open **Home** for the next events and recent group posts, **Play** for the calendar and public tee times, **Community** to search updates, **Courses** for directions, or **Club** to get started. Share the address after opening an event, course or post. A post link lasts while that post is in the mirrored feed. A dated calendar link shows the event through its Virginia calendar day.

## For organizers

- In **Manage club → Club information**, add a club-approved public email and the current dues, payment and tag pickup instructions. Leave private addresses and financial details out. This is also where you can publish a short announcement, set an optional last day, or clear the announcement and publish the change.
- Open **Community** and choose **Feature on homepage** on a post to prepare an announcement. Review the wording before publishing. To list an activity, select **Add to calendar** or **Course alert**. Confirm the suggested date, location and description and enter the local time. Use **Schedule Thursday Night League** for a league with check-in.
- **Hide post** suppresses a post in the site interface. Use **Review hidden posts** to restore it. Hiding cannot retract information already in the public feed file, repository history or Facebook. A separate calendar listing must be removed separately. Keep the mirror limited to content cleared for public redistribution.
- New official events publish a public listing automatically. For pre-existing events, review the title, description and links before choosing **Publish** in **Manage Events**. **Unlist** keeps the member event. Cancelling a scheduled Thursday also takes it off the calendar.
- When posting a casual round, choose whether to publish an invitation. Visitors see course, tee time, beginner status and open spots. Names, notes and conversations stay off the public listing. Google sign-in is needed to join.
- See [league night](league-night.md) for the QR code, walk-ups, card publication and score import. Players get their own card and proposed tag pickup on the same check-in page. Call out groups and confirm tag exchanges for everyone, including walk-ups.

## Release and tests

Deploy the reviewed rules for the named database before deploying the site. See [release order](league-night.md#president-access). No backfill runs. Public data uses calendar, openRounds, clubPublic/details and hiddenUpdates. The personal documents myCards and myScores are keyed by attendance ID. A player can only fetch their own published details. Existing account and roster rules stay in place.

Run each scenario from the project root in fresh isolated emulators. Use Node 24, Java 21, installed dependencies and Playwright Chromium.

```sh
for test in club-access clubhouse course-photos league-night; do
  npx --yes firebase-tools@14.22.0 emulators:exec --project demo-spotsy --only auth,firestore --config firebase.demo.json "node tests/$test.mjs" || exit 1
done
```

The clubhouse test uses synthetic group posts, a fixed local date and separate authenticated and signed-out sessions. No invitations, real payments or production records are involved.
