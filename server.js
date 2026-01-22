const express = require("express");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { spawn } = require("child_process");

const app = express();
app.use(cors());
app.use(express.json());

// ========================
// RATE LIMIT (20 req/min/IP)
// ========================
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, wait yh" },
});

app.use("/api/", limiter);

// ========================
// BASIC URL VALIDATION
// ========================
function isValidURL(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    return (
      host.includes("tiktok.com") ||
      host.includes("youtube.com") ||
      host.includes("youtu.be")
    );
  } catch {
    return false;
  }
}

app.get("/", (req, res) => {
  res.send("AV_scrap API running (secured)");
});

// ========================
// FETCH INFO
// ========================
app.post("/api/info", (req, res) => {
  const { url } = req.body;
  if (!url) return res.status(400).json({ error: "URL required" });
  if (!isValidURL(url))
    return res.status(400).json({ error: "Unsupported platform" });
  if (url.length > 300) return res.status(400).json({ error: "URL too long" });

  const ytdlp = spawn("yt-dlp", ["-j", url]);

  let data = "";
  ytdlp.stdout.on("data", (chunk) => (data += chunk));
  ytdlp.stderr.on("data", (err) => console.error(err.toString()));

  ytdlp.on("close", () => {
    try {
      const json = JSON.parse(data);
      res.json({
        title: json.title,
        thumbnail: json.thumbnail,
        duration: json.duration,
      });
    } catch (e) {
      res.status(500).json({ error: "Failed to fetch info" });
    }
  });
});

// ========================
// DOWNLOAD STREAM
// ========================
app.get("/api/download", (req, res) => {
  const { url, format, quality } = req.query;

  if (!url) return res.status(400).send("URL required");
  if (!isValidURL(url)) return res.status(400).send("Unsupported platform");
  if (url.length > 300) return res.status(400).send("URL too long");

  let args = [];

  if (format === "mp3") {
    args = ["-x", "--audio-format", "mp3", "-o", "-", url];
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Disposition", "attachment; filename=audio.mp3");
  } else {
    let q = "best";
    if (quality && quality !== "best") {
      q = `bestvideo[height<=${quality}]+bestaudio/best[height<=${quality}]`;
    }

    args = ["-f", q, "-o", "-", url];
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Content-Disposition", "attachment; filename=video.mp4");
  }

  const ytdlp = spawn("yt-dlp", args);
  ytdlp.stdout.pipe(res);
  ytdlp.stderr.on("data", (err) => console.error(err.toString()));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log("AV_scrap secured backend running on http://localhost:" + PORT);
});
