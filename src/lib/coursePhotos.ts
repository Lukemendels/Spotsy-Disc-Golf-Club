import { useEffect, useState } from 'react';
import { collection, doc, documentId, onSnapshot, query, runTransaction, where } from 'firebase/firestore';
import type { Course } from '../types';
import { db } from './firebase';

export type Photo = { jpeg: string; description: string; credit: string };
type Gallery = { photos: Record<string, Photo>; status: 'loading' | 'ready' | 'unavailable' };

export function useCoursePhotos(courses: Course[]) {
  const [gallery, setGallery] = useState<Gallery>({ photos: {}, status: 'loading' });
  useEffect(() => {
    if (!courses.length) return;
    const ref = query(
      collection(db, 'coursePhotos'),
      where(
        documentId(),
        'in',
        courses.map((c) => c.id),
      ),
    );
    return onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites) return;
        const photos: Record<string, Photo> = {};
        snap.forEach((item) => {
          photos[item.id] = item.data() as Photo;
        });
        setGallery({ photos, status: snap.metadata.fromCache ? 'loading' : 'ready' });
      },
      () => setGallery({ photos: {}, status: 'unavailable' }),
    );
  }, [courses]);
  return gallery;
}

// Keep a second organizer's edits if the photo changed while the preview was open.
export function savePhoto(id: string, expected: Photo | undefined, next: Photo | null) {
  const ref = doc(db, 'coursePhotos', id);
  return runTransaction(db, async (tx) => {
    const current = (await tx.get(ref)).data();
    if (
      current?.jpeg !== expected?.jpeg ||
      current?.description !== expected?.description ||
      current?.credit !== expected?.credit
    )
      return false;
    if (next) tx.set(ref, next);
    else tx.delete(ref);
    return true;
  });
}

export async function preparePhoto(file: File) {
  if (file.size > 15 * 1024 * 1024) throw new Error('Choose a photo smaller than 15 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const matches = (offset: number, ...values: number[]) => values.every((v, i) => bytes[offset + i] === v);
  const type = matches(0, 255, 216, 255)
    ? 'image/jpeg'
    : matches(0, 137, 80, 78, 71, 13, 10, 26, 10)
      ? 'image/png'
      : matches(0, 82, 73, 70, 70) && matches(8, 87, 69, 66, 80)
        ? 'image/webp'
        : null;
  if (!type) throw new Error('Choose a JPG, PNG or WebP photo.');

  // Decode with a known image type and publish pixels only, without the original file or GPS data.
  const image = new Image();
  const url = URL.createObjectURL(file.slice(0, file.size, type));
  try {
    image.src = url;
    await image.decode();
    const w = Math.min(image.naturalWidth, (image.naturalHeight * 16) / 9);
    const h = (w * 9) / 16;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx || w < 16) throw new Error();
    for (const width of [960, 768, 640, 480]) {
      canvas.width = Math.min(width, Math.floor(w / 16) * 16);
      canvas.height = (canvas.width * 9) / 16;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        image,
        (image.naturalWidth - w) / 2,
        (image.naturalHeight - h) / 2,
        w,
        h,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      for (const quality of [0.86, 0.75, 0.64, 0.52]) {
        const jpeg = canvas.toDataURL('image/jpeg', quality).split(',')[1];
        if (jpeg?.startsWith('/9j/') && jpeg.length <= 131072) return jpeg;
      }
    }
  } catch {
    throw new Error('Couldn’t open this photo. Try a different JPG, PNG or WebP.');
  } finally {
    URL.revokeObjectURL(url);
  }
  throw new Error('Try a smaller photo.');
}
