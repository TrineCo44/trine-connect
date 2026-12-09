<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Translate platform-owned literal copy through `useUi` / the shared Arabic phrase catalogue, and existing keyed copy through `useTranslation`; never translate user-authored content or machine values, so language switching preserves marketplace data.

- Initialize localization in English for SSR and restore the saved browser language only after hydration; persist language changes explicitly to avoid hydration mismatches.
- Mirror withdrawal transitions in a shared UI helper and enforce them atomically in the database, preventing invalid status changes and duplicate refunds.
- Keep the root `.env` (Lovable Cloud publishable values only) committed; ignoring it removes the backend config from published builds and breaks every page. Real secrets stay in Secrets and `backend/.env` stays ignored.
- Mount the shared TRINE AI assistant in the root layout so it is available platform-wide, and offset it above the authenticated mobile navigation to prevent overlap.
