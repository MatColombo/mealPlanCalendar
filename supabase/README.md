# Shared calendar deployment

For a fresh, dedicated project only, apply bootstrap.sql, household-sync.sql and registration.sql in order. Never install the registration triggers on a project used by another app. Run verify-households.sql in a single transaction. Seed an owner invitation with a locally generated 24-byte random hex code, storing only its SHA-256 digest in private.invitations. Create the household and its planner_versions row in the same transaction. Keep the original code outside the repository.

Deploy supabase/functions/planner/index.ts with its relative imports from the repository root. verify_jwt is false at the gateway because registration consumes a one-time invitation and the other routes verify the bearer token through Supabase Auth /user. Only the server can invoke planner_command and registration_ticket. The browser uses a publishable key. Never place service credentials in the client.

The client stores a separate IndexedDB cache per account and household. The authoritative shared state is a versioned JSON document in private.planner_data. The Realtime publication sends the revision only. The client merges unrelated edits and refuses incompatible changes. The earlier relational calendar and list tables are reserved for later normalization and are not a second source of truth.

New plans are limited to 1 MiB, 31 days, 20 meals per day and 100 ingredients per meal. The current household snapshot is limited to 2.8 MB of compact JSON and 100 source plans. Export backups regularly. If a sync warning appears, preserve offline changes before resetting. The browser retains the offline cache after logout. Credentials use invitation-only Supabase Auth accounts with non-deliverable login identifiers. There is no email recovery service.

The app does not send invitations or plans to third parties. Share invitation codes privately. A user intentionally copying a planning prompt or uploading a file to a chat determines which service receives that information.

## Shared preferences

After the household schema, apply `planning-profiles.sql` for private account copies and then `household-profiles.sql` followed by `managed-profiles.sql` and `shared-management.sql` for shared profiles. Run `verify-households.sql` to test both with disposable members in a rolled-back transaction.

Each member can publish their own profile and create additional profiles for people without accounts. Each person has an independent profile ID and a unique household alias. The legacy `household_profiles` view limits earlier app versions to personal profiles. All current members, including viewers, can use it in a generation request. Only the author can edit or withdraw their personal profile. Any member, including a viewer, can edit or remove profiles without accounts. Those profiles remain with the household when their creator leaves. Removing a membership removes that member's personal profile. Private profiles remain separate. Existing generated files and copies already given to external AI services cannot be recalled.

Shared profiles are loaded online when opening the profile manager or generator. Other members' preferences are kept out of the offline calendar, backups and shopping list. The portion editor uses only the chosen alias and multiplier.
