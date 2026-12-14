const fs = require("fs");

function setLine(file, index, value) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines[index] = value;
  fs.writeFileSync(file, lines.join("\n"));
}

const mobile = "components/site/mobile-nav.tsx";
setLine(mobile, 53, '          aria-modal="true"');
setLine(mobile, 54, "          aria-labelledby={titleId}");
setLine(mobile, 70, '              <span className="sr-only">Close navigation</span>');

const ticker = "components/site/breaking-ticker.tsx";
setLine(ticker, 22, '          <i className="inline-block size-2 bg-orange" aria-hidden="true" />');
setLine(ticker, 28, '            <b aria-hidden="true" className="text-orange">');

console.log("fixed lines");
