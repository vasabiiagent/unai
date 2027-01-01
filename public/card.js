import {parseProfile} from "./core.js";

export const productUrl = "https://unai.mehrad-connect.workers.dev/";
export const cardThemes = {
  orchid: {label:"Orchid", background:"#241747", accent:"#d9c4ff", line:"#9374be"},
  moss: {label:"Moss", background:"#143528", accent:"#bfefad", line:"#649876"},
  ember: {label:"Ember", background:"#411e25", accent:"#ffbfae", line:"#aa7074"}
};
const labels = ["Words per sentence","Commas per 100 words","Words per paragraph"];
const format = new Intl.NumberFormat("en-US");

function buildCard({name, values, sampleSize, demo, theme}) {
  const sentence = values[0] <= 12 ? "Shorter sentences" :
    values[0] <= 23 ? "Mid-length sentences" : "Longer sentences";
  return {
    name: demo ? "Demo writing sample" : name || "My writing voice",
    headline: sentence,
    facts: labels.map((label, i) => [label, Number(values[i]).toFixed(1)]),
    sampleSize, demo: demo === true,
    theme: Object.hasOwn(cardThemes, theme) ? theme : "orchid",
    disclaimer:"Descriptive writing statistics, not a personality or authorship assessment.",
    url:productUrl
  };
}

export function voiceCard(profile, includeName = false, theme = "orchid") {
  const p = parseProfile(profile), m = p.metrics;
  return buildCard({
    name: includeName ? p.name : "",
    values: [m.sentenceLength,m.commas,m.paragraphLength].map(n => Number(n.toFixed(1))),
    sampleSize: p.words, demo: p.demo, theme
  });
}

export function cardLink(card, base = productUrl) {
  const url = new URL(base);
  url.search = "";
  const name = card.demo || card.name === "My writing voice" ? "" : card.name;
  const data = [1, card.theme, card.demo, name, card.sampleSize, ...card.facts.map(([, value]) => Number(value))];
  url.hash = "card=" + encodeURIComponent(JSON.stringify(data));
  return url.href;
}

export function readCardLink(hash) {
  if (!hash.startsWith("#card=") || hash.length > 1600) return null;
  try {
    const data = JSON.parse(decodeURIComponent(hash.slice(6)));
    if (!Array.isArray(data) || data.length !== 8) return null;
    const [version, theme, demo, name, sampleSize, ...values] = data;
    if (version !== 1 || typeof theme !== "string" || !Object.hasOwn(cardThemes, theme) ||
        typeof demo !== "boolean" || typeof name !== "string" || name.length > 60 ||
        !Number.isSafeInteger(sampleSize) || sampleSize < 100 ||
        values.some(value => !Number.isFinite(value) || value < 0 || value > sampleSize * 100)) return null;
    return buildCard({name, values, sampleSize, demo, theme});
  } catch {
    return null;
  }
}

export function shareText(card) {
  const intro = card.demo ? "I tried UNAI’s demo writing sample." : "I explored my writing style with UNAI.";
  return intro + " " + card.headline.toLowerCase() + " · " + card.facts[0][1] +
    " words per sentence. Create your own free Voice Card: " + card.url;
}

export function drawCard(canvas, card) {
  canvas.width = 1200;
  canvas.height = 1200;
  const c = canvas.getContext("2d");
  if (!c) throw Error("Image export unavailable.");
  const {background, accent, line} = cardThemes[card.theme] ?? cardThemes.orchid;
  c.fillStyle = background;
  c.fillRect(0, 0, 1200, 1200);
  const gradient = c.createLinearGradient(0, 1100, 1150, 0);
  gradient.addColorStop(0, "#171323");
  gradient.addColorStop(1, background);
  c.fillStyle = gradient;
  c.fillRect(0, 0, 1200, 1200);
  c.strokeStyle = line;
  c.lineWidth = 2;
  c.strokeRect(46, 46, 1108, 1108);
  if (c.beginPath) {
    c.globalAlpha = .35;
    for (let i = 0; i < 14; i++) {
      c.beginPath();
      c.ellipse(930, 240, 285, 110, -.9 + i * .12, 0, 2 * Math.PI);
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  c.fillStyle = accent;
  c.font = "bold 75px system-ui";
  c.fillText("unai.", 94, 151);
  c.font = "600 26px system-ui";
  c.fillText("V O I C E   C A R D", 98, 251);
  c.fillStyle = "#fff9ff";
  c.font = "82px Georgia";
  c.fillText(card.headline, 94, 393, 1010);
  c.fillStyle = accent;
  c.font = "38px system-ui";
  c.fillText(card.name, 98, 480, 1000);
  card.facts.forEach(([label, value], i) => {
    const y = 596 + i * 111;
    c.strokeStyle = line;
    c.fillStyle = accent;
    c.fillRect(98, y + 51, 1004, 1);
    c.font = "32px system-ui";
    c.fillText(label, 98, y + 20);
    c.fillStyle = "#fff9ff";
    c.font = "bold 42px system-ui";
    c.fillText(value, 880, y + 22, 218);
  });
  c.fillStyle = accent;
  c.font = "25px system-ui";
  c.fillText("Based on " + format.format(card.sampleSize) + " sample words", 98, 966);
  c.font = "22px system-ui";
  c.fillText(card.disclaimer, 98, 1006);
  c.font = "600 24px system-ui";
  c.fillText("Make your own at " + card.url.replace("https://", ""), 98, 1085);
}
