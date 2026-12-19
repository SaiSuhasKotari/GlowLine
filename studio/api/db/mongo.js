import mongoose from 'mongoose';

const sceneConfigSchema = new mongoose.Schema({
  style: { type: String, enum: ['aurora', 'orbit', 'comet', 'breathe', 'lightning', 'plasma', 'storm'], required: true },
  motion: { type: String, enum: ['beat', 'steady'], required: true },
  color: { type: String, match: /^#[0-9a-fA-F]{6}$/, required: true },
  intensity: { type: Number, min: 0.2, max: 1, required: true },
  rationale: { type: String, maxlength: 180, required: true }
}, { _id: false, strict: 'throw' });

// Reusable collections live in their own MongoDB collection. Presets reference
// them by ObjectId, while their small scene configuration stays embedded.
const collectionSchema = new mongoose.Schema({
  ownerId: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 }
}, { timestamps: true, strict: 'throw' });
collectionSchema.index({ ownerId: 1, name: 1 }, { unique: true });
export const PresetCollection = mongoose.model('PresetCollection', collectionSchema);

const presetSchema = new mongoose.Schema({
  ownerId: { type: String, required: true, index: true },
  projectId: { type: String, required: true, index: true },
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
  prompt: { type: String, required: true, maxlength: 500 },
  collectionId: { type: mongoose.Schema.Types.ObjectId, ref: 'PresetCollection', default: null },
  coverImageId: { type: String, match: /^[0-9a-f-]{36}$/i },
  config: { type: sceneConfigSchema, required: true }
}, { timestamps: true, strict: 'throw' });

presetSchema.index({ ownerId: 1, projectId: 1, name: 1 }, { unique: true });
export const Preset = mongoose.model('Preset', presetSchema);

export async function connectMongo() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is required.');
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 4_000 });
}

export function mongoReady() { return mongoose.connection.readyState === 1; }
