# Working Kit Widget Tools

CLI for creating, validating, packaging, and inspecting Working Kit widget
packages.

## Usage

Run without installing:

```sh
npm exec --package @working-kit/widget-tools -- working-kit-widget init my-widget --renderer module
npm exec --package @working-kit/widget-tools -- working-kit-widget validate my-widget
npm exec --package @working-kit/widget-tools -- working-kit-widget package my-widget --out dist/widgets
npm exec --package @working-kit/widget-tools -- working-kit-widget inspect dist/widgets/com.example.my-widget-1.0.0.wk-widget.zip
```

With other package managers:

```sh
pnpm dlx @working-kit/widget-tools validate .
yarn dlx @working-kit/widget-tools package . --out dist/widgets
bunx @working-kit/widget-tools inspect dist/widgets/example.wk-widget.zip
```

Or install locally in a widget package:

```sh
npm install -D @working-kit/widget-tools
working-kit-widget validate .
```

## Commands

```text
working-kit-widget init <dir> --renderer module|iframe
working-kit-widget validate <package-or-manifest>
working-kit-widget package <package-dir> --out <dir>
working-kit-widget inspect <zip>
```

Add `--json` to print machine-readable output.

The zip implementation is pure Node.js and does not require system `zip` or
`unzip` commands.
