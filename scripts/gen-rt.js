const fs = require("fs");
const path = require("path");
const { RT_FILES } = require("../src/nativ/index.js");
const dir = path.join(__dirname, "..", "src", "nativ");
const out = {};
for (const f of RT_FILES) out[f] = fs.readFileSync(path.join(dir, "rt", f + ".niz"), "utf8");
fs.writeFileSync(path.join(dir, "rt-sborka.js"), "module.exports = " + JSON.stringify(out) + ";\n");
console.log("rt-sborka.js: " + RT_FILES.length + " файлов среды выполнения");
