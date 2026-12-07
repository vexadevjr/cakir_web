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
    // Kapak görseli: galerideki bir medya kaydı
    cover: { type: mongoose.Schema.Types.ObjectId, ref: 'Media', default: null },
    pinned: { type: Boolean, default: false },
    published: { type: Boolean, default: true },
  },
  { timestamps: true }
);

announcementSchema.index({ type: 1, published: 1, pinned: -1, createdAt: -1 });

announcementSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id.toString(),
    type: this.type,
    title: this.title,
    body: this.body,
    eventDate: this.eventDate || null,
    location: this.location,
    link: this.link,
    cover: this.cover ? `/api/media/${this.cover}/thumb` : '',
    pinned: this.pinned,
    createdAt: this.createdAt,
  };
};

announcementSchema.methods.toAdmin = function toAdmin() {
  return { ...this.toPublic(), coverId: this.cover ? this.cover.toString() : '', published: this.published, updatedAt: this.updatedAt };
};

module.exports = { Announcement: mongoose.model('Announcement', announcementSchema), TYPES };
