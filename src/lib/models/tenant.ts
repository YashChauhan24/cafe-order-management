import { model, models, Schema } from "mongoose";

const themeSchema = new Schema(
  {
    logoUrl: String,
    faviconUrl: String,
    primary: String,
    accent: String,
    font: String,
    heroUrl: String,
    tagline: String,
  },
  { _id: false },
);

const featuresSchema = new Schema(
  {
    loyalty: { type: Boolean, default: false },
    coupons: { type: Boolean, default: false },
    gstInvoice: { type: Boolean, default: false },
  },
  { _id: false },
);

const domainSchema = new Schema(
  {
    host: { type: String, required: true, lowercase: true, trim: true },
    verified: { type: Boolean, default: false },
  },
  { _id: false },
);

const tenantSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    slug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    },
    plan: {
      type: String,
      enum: ["pilot", "early_saas", "growth"],
      default: "pilot",
    },
    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },
    theme: { type: themeSchema, default: () => ({}) },
    features: { type: featuresSchema, default: () => ({}) },
    domains: { type: [domainSchema], default: [] },
  },
  { timestamps: true },
);

tenantSchema.index({ slug: 1 }, { unique: true });
tenantSchema.index(
  { "domains.host": 1 },
  {
    unique: true,
    partialFilterExpression: { "domains.verified": true },
  },
);

export const Tenant = models.Tenant ?? model("Tenant", tenantSchema);
