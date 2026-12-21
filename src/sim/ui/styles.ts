// Wuthering Tools+ — the shared page pieces' stylesheets, in the order they apply (src/sim/README.md, "The shared
// page pieces"). Each file is imported from here, not @import-ed from one CSS file: the contrast build step
// (src/sim/a11y/vitePlugin.ts) rewrites a stylesheet as it loads, and an @import-ed file would skip it.
import "./ui.css";
import "./base.css";
import "./screens/shell.css";
import "./screens/dialogs.css";
import "./screens/calculator.css";
import "./screens/inventory.css";
import "./screens/teams.css";
import "./screens/convene.css";
import "./screens/settings.css";
import "./screens/info.css";
import "./screens/riley.css";
