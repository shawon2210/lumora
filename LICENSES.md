# Licenses & Attribution

Lumora is an original work. This file records the provenance of every asset that
ships with the project so that the deliverable can be audited.

## Application code and UI

- All application source code in `apps/` and `packages/` is original work,
  written for this project, and is released under the **MIT License**.
- All UI visuals — including the landing-page hero backgrounds — are original,
  created for Lumora with CSS gradients and hand-authored inline SVG. They do
  **not** embed, hot-link, or derive from any third-party video, image, or
  overlay asset.

## Fonts

The web app loads two typefaces from Google Fonts in `apps/web/index.html`:

| Font | Author | License | Source |
| --- | --- | --- | --- |
| Instrument Serif | Instrument | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Instrument+Serif |
| Inter | Rasmus Andersson | SIL Open Font License 1.1 | https://fonts.google.com/specimen/Inter |

The SIL OFL permits embedding and redistribution. If the app is shipped
offline, self-host these font files and keep this attribution.

## Icons

Icons are provided by [Lucide](https://lucide.dev) (`lucide-react`), which is
licensed under the **ISC License**.

## Third-party libraries

All runtime and build dependencies are declared in the workspace `package.json`
files and `pnpm-lock.yaml`. Each dependency retains its own upstream license;
none of them are bundled as media assets.

## Media policy

- No external video files, stock photography, or Figma-hosted assets are used.
- Uploaded media in the CMS is user-supplied at runtime and is not part of this
  deliverable.
- Landing-page backdrops are generated at render time from local CSS/SVG, so the
  app remains fully licensed even when offline.
