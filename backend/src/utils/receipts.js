const multer = require("multer");

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "application/pdf"];
const SIGNATURES = {
  "image/jpeg": [0xff, 0xd8, 0xff],
  "image/png": [0x89, 0x50, 0x4e, 0x47],
  "application/pdf": [0x25, 0x50, 0x44, 0x46],
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) =>
    ALLOWED.includes(file.mimetype)
      ? cb(null, true)
      : cb(new Error("BAD_TYPE")),
});

const looksRight = (f) =>
  SIGNATURES[f.mimetype]?.every((b, i) => f.buffer[i] === b);

// Multer-er error gulo shundor 400/413 response-e
function receiptUpload(req, res, next) {
  upload.single("receipt")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE")
        return res
          .status(413)
          .json({ error: "Receipt must be 2 MB or smaller" });
      if (err.message === "BAD_TYPE")
        return res
          .status(400)
          .json({ error: "Receipt must be a JPG, PNG or PDF" });
      return res
        .status(400)
        .json({ error: "Could not read the uploaded file" });
    }
    if (req.file && !looksRight(req.file)) {
      return res
        .status(400)
        .json({ error: "File content does not match its type" });
    }
    next();
  });
}

async function saveReceipt(conn, { tenantId, userId, file }) {
  if (!file) return null;
  const [r] = await conn.query(
    `INSERT INTO receipt_files (tenant_id, mime_type, original_name, size_bytes, data, uploaded_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      tenantId,
      file.mimetype,
      (file.originalname || "").slice(0, 255),
      file.size,
      file.buffer,
      userId,
    ],
  );
  return r.insertId;
}

function sendReceipt(res, receipt) {
  res.set({
    "Content-Type": receipt.mime_type,
    "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=3600",
  });
  res.send(receipt.data);
}

module.exports = { receiptUpload, saveReceipt, sendReceipt };
