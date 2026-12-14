<div align="center">

# medmlx.org

The website for [MedMLX](https://github.com/MedMLX/medmlx): medical imaging models that run natively on Apple Silicon.

[![Website](https://img.shields.io/badge/Website-medmlx.org-A51C30)](https://medmlx.org)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue)](https://github.com/MedMLX/medmlx.org/blob/main/LICENSE)

[Website](https://medmlx.org) · [MedMLX](https://github.com/MedMLX/medmlx) · [Report a site problem](https://github.com/MedMLX/medmlx.org/issues/new/choose)

<img src="https://raw.githubusercontent.com/MedMLX/medmlx.org/main/docs/homepage.webp" alt="The homepage scenes: outputs from MedMLX segmentation, detection, synthesis and feature runtimes" width="100%">

</div>

[medmlx.org](https://medmlx.org) is where to find the right MedMLX model and get it
running. Every model has a page with real outputs, what it takes in and gives back, how
much memory it needs, and an install command you can copy. Those commands are checked
against the released packages before each deploy, so they work as written.

## Build the site

Use Node.js 24, the npm version in `package.json`, Python 3.13, uv,
[cwebp](https://developers.google.com/speed/webp/download) and [FFmpeg](https://ffmpeg.org/download.html) with libx264.
Run `make env` and `make pages` to verify the catalog and build `dist/pages/`.

## License

[Apache-2.0](https://github.com/MedMLX/medmlx.org/blob/main/LICENSE). Fonts, brand assets and imaging data keep their own terms; see [third-party notices](https://github.com/MedMLX/medmlx.org/blob/main/THIRD_PARTY_NOTICES.md).
