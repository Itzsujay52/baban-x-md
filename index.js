const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

app.get("/", (req, res) => {
  res.send("BABAN X MD is running!");
});

app.get("/health", (req, res) => {
  res.json({
    status: "online",
    bot: "BABAN X MD"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`BABAN X MD running on port ${PORT}`);
});
