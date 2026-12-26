// A script or style of the apps that is no longer there (an update replaced it; vercel.json → rewrites): 404, never kept by a browser or
// the network. vercel.json lets /sprava/assets/ and /kandidat/assets/ be kept for a year; a function's own header wins over that. No database.
module.exports = (req, res) => {
  res.statusCode = 404;
  for (const h of ["Cache-Control", "CDN-Cache-Control", "Vercel-CDN-Cache-Control"]) res.setHeader(h, "no-store");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.end("Not found\n");
};
