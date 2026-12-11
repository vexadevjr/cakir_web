'use strict';

const mongoose = require('mongoose');

const TYPES = ['duyuru', 'etkinlik'];

const announcementSchema = new mongoose.Schema(
  {
    type: { type: String, enum: TYPES, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    body: { type: String, trim: true, maxlength: 1000, default: '' },
    eventDate: { type: Date },
    location: { type: String, trim: true, maxlength: 80, default: '' },
    link: { type: String, trim: true, maxlength: 300, default: '' },
    // Kapak görseli (WebP olarak saklanır); ikili veri sorgularda varsayılan olarak dışarıda tutulur
    cover: {
      data: { type: Buffer, select: false },
      contentType: { type: String },
    },
    coverVersion: { type: Date, default: null },
    pinned: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

announcementSchema.index({ type: 1, published: 1, pinned: -1, createdAt: -1 });

announcementSchema.methods.toPublic = function toPublic() {
  let coverVer = null;
  if (this.coverVersion) {
    const d = this.coverVersion instanceof Date ? this.coverVersion : new Date(this.coverVersion);
    if (!Number.isNaN(d.getTime())) coverVer = d.getTime();
  }

  return {
    id: this._id.toString(),
    type: this.type,
    title: this.title,
    body: this.body,
    eventDate: this.eventDate || null,
    location: this.location,
    link: this.link,
    cover: coverVer ? `/api/announcements/${this._id}/cover?v=${coverVer}` : '',
    pinned: Boolean(this.pinned),
    createdAt: this.createdAt,
  };
};

announcementSchema.methods.toAdmin = function toAdmin() {
  return { ...this.toPublic(), published: this.published, updatedAt: this.updatedAt };
};

module.exports = { Announcement: mongoose.model('Announcement', announcementSchema), TYPES };
