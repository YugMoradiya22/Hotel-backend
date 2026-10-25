const express = require("express");
const router = express.Router();
const multer = require("multer");
const cloudinary = require("cloudinary").v2;

// 1. Configure Cloudinary
const isCloudinaryConfigured = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true
  });
  console.log(`☁️ Cloudinary initialized for cloud: ${process.env.CLOUDINARY_CLOUD_NAME}`);
} else {
  console.warn("⚠️ Cloudinary credentials missing in .env. Uploads will use inline fallback until keys are added.");
}

// 2. Configure Multer Memory Storage (files held in RAM buffer before cloud stream)
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB max limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) {
      cb(null, true);
    } else {
      cb(new Error("Only image files (JPG, PNG, WEBP, GIF, SVG) are permitted!"), false);
    }
  }
});

// Helper: Stream buffer to Cloudinary uploader
const uploadStreamToCloudinary = (buffer, folder = "royalpark_hotel") => {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation: [
          { quality: "auto:best" },
          { fetch_format: "auto" }
        ]
      },
      (error, result) => {
        if (error) return reject(error);
        resolve(result);
      }
    );
    stream.end(buffer);
  });
};

/* ========================================================================= */
/* GET /api/upload/status - Check Cloudinary connection state                */
/* ========================================================================= */
router.get("/status", (req, res) => {
  const configured = Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  );
  
  res.json({
    success: true,
    configured,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || null,
    provider: "Cloudinary",
    message: configured
      ? `Cloudinary is connected and active for cloud: ${process.env.CLOUDINARY_CLOUD_NAME}`
      : "Cloudinary credentials not set in backend/.env. Using smart fallback until keys are provided."
  });
});

/* ========================================================================= */
/* POST /api/upload - Single Image Upload to Cloudinary                      */
/* Accepts field name 'image' or 'file'                                      */
/* ========================================================================= */
router.post("/", (req, res, next) => {
  upload.single("image")(req, res, (err) => {
    if (err) {
      // Try 'file' field name if 'image' was empty
      return upload.single("file")(req, res, (err2) => {
        if (err2) return res.status(400).json({ success: false, message: err2.message });
        handleSingleUpload(req, res);
      });
    }
    handleSingleUpload(req, res);
  });
});

async function handleSingleUpload(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No image file provided. Please upload an image file."
      });
    }

    const folder = req.body.folder || "royalpark_hotel/suites";

    // 1. If Cloudinary credentials are set, stream to Cloudinary
    if (
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    ) {
      cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET,
        secure: true
      });

      const cloudResult = await uploadStreamToCloudinary(req.file.buffer, folder);

      return res.status(200).json({
        success: true,
        url: cloudResult.secure_url,
        publicId: cloudResult.public_id,
        format: cloudResult.format,
        width: cloudResult.width,
        height: cloudResult.height,
        bytes: cloudResult.bytes,
        provider: "cloudinary",
        message: "Image successfully uploaded and stored on Cloudinary cloud!"
      });
    }

    // 2. Fallback if keys are pending in .env (converts to base64 data URI so user flow never breaks)
    const base64Data = req.file.buffer.toString("base64");
    const mimeType = req.file.mimetype || "image/jpeg";
    const dataUrl = `data:${mimeType};base64,${base64Data}`;

    return res.status(200).json({
      success: true,
      url: dataUrl,
      publicId: `local-temp-${Date.now()}`,
      provider: "base64-inline",
      warning: "Stored locally as inline data. To host permanently on Cloudinary cloud, add your CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET to backend/.env",
      message: "Image uploaded successfully (Cloudinary pending configuration)"
    });
  } catch (error) {
    console.error("Cloud upload error:", error);
    return res.status(500).json({
      success: false,
      message: "Image upload failed: " + (error.message || "Unknown error")
    });
  }
}

/* ========================================================================= */
/* POST /api/upload/multiple - Multiple Images Upload (up to 6 files)        */
/* ========================================================================= */
router.post("/multiple", upload.array("images", 6), async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: "No images provided." });
    }

    const folder = req.body.folder || "royalpark_hotel/gallery";
    const uploadPromises = req.files.map(async (file) => {
      if (
        process.env.CLOUDINARY_CLOUD_NAME &&
        process.env.CLOUDINARY_API_KEY &&
        process.env.CLOUDINARY_API_SECRET
      ) {
        const cloudResult = await uploadStreamToCloudinary(file.buffer, folder);
        return {
          url: cloudResult.secure_url,
          publicId: cloudResult.public_id
        };
      } else {
        const base64Data = file.buffer.toString("base64");
        return {
          url: `data:${file.mimetype};base64,${base64Data}`,
          publicId: `local-temp-${Date.now()}-${Math.random()}`
        };
      }
    });

    const results = await Promise.all(uploadPromises);
    res.json({
      success: true,
      images: results,
      urls: results.map(r => r.url),
      message: `${results.length} images uploaded successfully!`
    });
  } catch (error) {
    console.error("Multiple cloud upload error:", error);
    res.status(500).json({ success: false, message: error.message || "Upload failed" });
  }
});

/* ========================================================================= */
/* DELETE /api/upload/:publicId - Remove Image from Cloudinary               */
/* ========================================================================= */
router.delete("/:publicId", async (req, res) => {
  try {
    const { publicId } = req.params;
    if (
      process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
    ) {
      await cloudinary.uploader.destroy(publicId);
      return res.json({ success: true, message: "Image removed from Cloudinary" });
    }
    res.json({ success: true, message: "Image deleted" });
  } catch (error) {
    console.error("Cloudinary delete error:", error);
    res.status(500).json({ success: false, message: "Error deleting cloud asset" });
  }
});

module.exports = router;
