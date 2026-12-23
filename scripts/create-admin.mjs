import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";

dotenv.config({ path: ".env.local" });
dotenv.config();

function parseArgs(argv) {
  const args = {};
  for (const item of argv) {
    if (!item.startsWith("--")) continue;
    const raw = item.slice(2);
    const eqIndex = raw.indexOf("=");
    if (eqIndex === -1) {
      args[raw] = true;
    } else {
      args[raw.slice(0, eqIndex)] = raw.slice(eqIndex + 1);
    }
  }
  return args;
}

const UserSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ["STUDENT", "ADMIN"], default: "STUDENT" },
  },
  { timestamps: true }
);

const User = mongoose.models.User || mongoose.model("User", UserSchema);

async function run() {
  const args = parseArgs(process.argv.slice(2));
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is missing in .env.local or environment.");
  }

  const email = String(args.email || process.env.ADMIN_EMAIL || "")
    .toLowerCase()
    .trim();
  const password = String(args.password || process.env.ADMIN_PASSWORD || "");
  const fullName = String(args.name || process.env.ADMIN_NAME || "").trim();
  const phone = String(args.phone || process.env.ADMIN_PHONE || "").trim();
  const resetPassword = Boolean(args["reset-password"]);

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      "Usage: node scripts/create-admin.mjs --email=admin@example.com --password=StrongPass123 --name=\"Portal Admin\" --phone=\"+44 7700 900000\""
    );
  }

  await mongoose.connect(uri, { bufferCommands: false });

  try {
    const existing = await User.findOne({ email }).select("+password");

    if (existing) {
      existing.role = "ADMIN";
      if (resetPassword && password) {
        if (password.length < 6) {
          throw new Error("Password must be at least 6 characters long.");
        }
        existing.password = await bcrypt.hash(password, 12);
      }
      await existing.save();
      console.log(
        `Updated existing account to ADMIN: ${existing.email} (id: ${existing._id})`
      );
      if (resetPassword && password) {
        console.log("Password was reset.");
      }
      return;
    }

    if (!password || password.length < 6) {
      throw new Error(
        "Password (min 6 characters) is required when creating a new ADMIN account."
      );
    }
    if (!fullName) {
      throw new Error("Full name (--name) is required when creating a new ADMIN account.");
    }
    if (!phone) {
      throw new Error("Phone (--phone) is required when creating a new ADMIN account.");
    }

    const hashedPassword = await bcrypt.hash(password, 12);
    const created = await User.create({
      fullName,
      email,
      phone,
      password: hashedPassword,
      role: "ADMIN",
    });

    console.log(
      `Created new ADMIN account: ${created.email} (id: ${created._id})`
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error("[create-admin] Error:", err.message);
  process.exit(1);
});