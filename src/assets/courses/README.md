# Course photos

The president and site maintainer can use **Manage club → Course photos**. Choose the course and a JPG, PNG or WebP up to 15 MB. Review the centered landscape crop, add a description and photographer if desired, then select **Publish photo**. The result is public immediately. To change it, choose a replacement or confirm **Remove photo**.

The browser creates a new JPEG up to 960 × 540 and 96 KiB, without the original metadata. Only that JPEG, description and credit go into the public `coursePhotos` document. Keep the original elsewhere. When adding a course, also update the course ID allowlist in `firestore.rules`. Test with the same emulators as the league walkthrough, substituting `node tests/course-photos.mjs` for the test command.

## Optional bundled fallback

If there is no published photo, the card can use a file from this directory. Without either photo the card starts with course details. To bundle a fallback, add one club-approved landscape photo per course here. Name it with the course ID and a lowercase `.webp` or `.jpg` extension. The next build will include it automatically. A 1200 × 675 photo with the subject near the center works well.

| Course | Suggested filename |
| --- | --- |
| Loriella Park | `loriella-park.webp` |
| Cannon Ridge | `cannon-ridge.webp` |
| Wilderness Ridge | `wilderness-ridge.webp` |
| Hazel Grove at WPR | `hazel-grove-wpr.webp` |
| Curtis Memorial Park | `curtis-memorial.webp` |
| John Lee Pratt Park | `pratt-park.webp` |
| 6 Bears & a Goat | `six-bears-goat.webp` |
| Hawk Hollow | `hawk-hollow.webp` |

Use photos cleared for public distribution in this repository and on the site. Strip location metadata, especially for private courses. Record the photographer and any required credit here and include required visible credits on the card.

Each card links directly to its course's photo gallery on UDisc, even when the club has no photo on file. No gallery images are downloaded by the app.
