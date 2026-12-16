<div align="center">

# medmlx.org

<a href="https://medmlx.org/"><img src="docs/homepage.webp" alt="MedMLX. Medical imaging. Native on Mac. Examples of segmentation, detection, image generation and feature extraction." width="100%"></a>

[Browse models](https://medmlx.org/models/) · [Get started](https://medmlx.org/get-started/) · [MedMLX](https://github.com/MedMLX/medmlx) · [Report a site problem](https://github.com/MedMLX/medmlx.org/issues/new/choose)

</div>

Browse medical imaging models for Apple Silicon by task. Each model guide shows
example outputs, memory requirements and instructions for running the model
from a terminal or with an AI agent.

## Build the site

Use Node.js 24, the npm version in `package.json`, Python 3.13, uv,
[cwebp](https://developers.google.com/speed/webp/download) and [FFmpeg](https://ffmpeg.org/download.html) with libx264.
Run `make env` and `make pages` to verify the catalog and build `dist/pages/`.

After publishing, `make deploy` compares the live homepage, catalog and model
guides with the rendered pages and checks their media files against the export.
Run `make media-check` to repeat that check without uploading anything.

## License

[Apache-2.0](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) for fonts, brand assets and imaging data.
