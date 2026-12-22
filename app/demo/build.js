// Builds the practice version: the real app plus made-up families, as one HTML file.
// Run "npm run demo" in app/. Output: app/dist/practice.html (not committed).
const { execSync } = require("child_process");
const fs = require("fs"), path = require("path");
const here = (...p) => path.join(__dirname, ...p), out = here("..", "dist"), built = path.join(out, "practice-build");

execSync("npx react-scripts build", { cwd: here(".."), stdio: "inherit", env: { ...process.env, BUILD_PATH: built, PUBLIC_URL: "", CI: "false" } });
const files = JSON.parse(fs.readFileSync(path.join(built, "asset-manifest.json"), "utf8")).files;
const read = (f) => fs.readFileSync(path.join(built, f), "utf8").replace(/\n?(\/\/# sourceMappingURL=.*|\/\*# sourceMappingURL=.*\*\/)\s*$/, "");

// Two changes to the built app. Stop if it no longer looks as expected.
function swap(text, from, to, times) {
  const n = text.split(from).length - 1;
  if (n !== times) throw new Error("Expected " + times + " of " + from + " in the built app, found " + n + ". Update demo/build.js.");
  return text.split(from).join(to);
}
let js = read(files["main.js"]);
js = swap(js, '"/logo.webp"', "window.DEMO_LOGO", 3);
js = swap(js, "/^https:\\/\\//.test(", "/^(https|data):/.test(", 1); // practice photos are inside the page
js = js.split("</script").join("<\\/script");

const parts = {
  APP_CSS: read(files["main.css"]), APP_JS: js,
  LOGO: "data:image/webp;base64," + fs.readFileSync(path.join(built, "logo.webp")).toString("base64"),
  FAMILIES: fs.readFileSync(here("families.js"), "utf8"), PRACTICE: fs.readFileSync(here("practice.js"), "utf8"),
};
const page = fs.readFileSync(here("page.html"), "utf8").replace(/\/\*(APP_CSS|APP_JS|LOGO|FAMILIES|PRACTICE)\*\//g, (_, k) => parts[k]);
fs.writeFileSync(path.join(out, "practice.html"), page);
console.log("Practice version: app/dist/practice.html");
