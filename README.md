# images-to-svg

CLI tool to convert bitmap images (`.png`, `.jpg`, `.jpeg`) to vector SVG files through pipeline:

1. `sharp` (pre-processing: grayscale, normalize, threshold)
2. `potrace` (tracing image buffer to raw SVG)
3. `svgo` (optimizing SVG results)

## Installation

```bash
npm install
```

## Usage

Convert single file:

```bash
npx images-to-svg convert ./assets/logo.png
```

Convert all `.png/.jpg/.jpeg` files in one folder:

```bash
npx images-to-svg convert ./assets
```

Output `.svg` files will be saved in the same directory as the source files.
