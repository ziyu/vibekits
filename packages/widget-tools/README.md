# VibeKits Widget Tools

CLI for creating, validating, packaging, and inspecting VibeKits widget
packages.

## Usage

Run without installing:

```sh
npm exec --package @vibekits/widget-tools -- vibekits-widget init my-widget --renderer module
npm exec --package @vibekits/widget-tools -- vibekits-widget validate my-widget
npm exec --package @vibekits/widget-tools -- vibekits-widget package my-widget --out dist/widgets
npm exec --package @vibekits/widget-tools -- vibekits-widget inspect dist/widgets/com.example.my-widget-1.0.0.vibekits-widget.zip
```

With other package managers:

```sh
pnpm dlx @vibekits/widget-tools validate .
yarn dlx @vibekits/widget-tools package . --out dist/widgets
bunx @vibekits/widget-tools inspect dist/widgets/example.vibekits-widget.zip
```

Or install locally in a widget package:

```sh
npm install -D @vibekits/widget-tools
vibekits-widget validate .
```

## Commands

```text
vibekits-widget init <dir> --renderer module|iframe
vibekits-widget validate <package-or-manifest>
vibekits-widget package <package-dir> --out <dir>
vibekits-widget inspect <zip>
```

Add `--json` to print machine-readable output.

The zip implementation is pure Node.js and does not require system `zip` or
`unzip` commands.
