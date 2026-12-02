# Upstream merge drill

Remote `lt4` is `https://github.com/Lolotron4/Docmost-LT4-Fork.git`. Integration stays on `leonardo`. `origin/main` is the old Docmost history and is not the merge target.

Do this once a week, on a branch, and only fast-forward `leonardo` after the review still holds and Llohann has agreed.

1. `git fetch lt4`
2. `git checkout -b wp/upstream-YYYY-MM-DD leonardo`
3. `git merge --no-ff lt4/main`
4. Read the diff for `eval`, a shell call, or a live network call in server code. A test URL and the Android keystore step are not server code. Stop if a new one appears.
5. From `apps/server`, run the ACL leak suite: `./node_modules/.bin/jest src/leonardo/acl/acl-leak.spec.ts --watchman=false`
6. Run the Leonardo unit tests that the merge touched.
7. Stop. Do not fast-forward `leonardo`, and do not push, until Llohann agrees in the morning note.
8. After that agreement: `git checkout leonardo && git merge --ff-only wp/upstream-YYYY-MM-DD`

The fetched `lt4/main` reviewed on 2 December 2026 was eight commits (v1.14.0). That review is not a standing permission to merge a later fetch.
