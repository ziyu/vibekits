# Breath Break Widget

This is a self-contained external VibeKits widget package. It is meant to be
installed through the desktop app's "Import zip" flow.

Package id: `com.example.breath-break`

The widget contains a transparent bottom-right micro break panel. It can run as
plain HTML for preview, and it is prepared to call the widget host bridge when
the host loads external widget entries:

- `storage`: save completed break count
- `settings`: read or save interval preferences
- `schedule`: describe a recurring break trigger
- `notification`: send a completion notice
- `overlay`: request or close widget surfaces

Its manifest contributes generic UI surfaces through the same slots used by
bundled widgets:

- `dashboard.card`: shows the widget entry in the dashboard
- `settings.section`: embeds the widget in the settings page
- `nav.tab`: adds a sidebar tab for a full-page surface
- `overlay.route`: registers a desktop overlay surface
- `widget.action`: exposes an open action from the widget manager

## Package

From repository root:

```sh
mkdir -p dist/widgets
cd examples/widgets
zip -r ../../dist/widgets/com.example.breath-break-1.0.0.vibekits-widget.zip breath-break
```
