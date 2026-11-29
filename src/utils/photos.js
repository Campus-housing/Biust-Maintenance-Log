import { useEffect, useState } from 'react';
import { addDoc, deleteField, doc, getDoc, getDocs, updateDoc } from 'firebase/firestore';
import { app, db, photosCol, ticketsCol, submissionsCol } from '../firebase';

// Where photos are kept:
//   'firestore' — each photo in its own small document (collection "photos"), loaded only when someone opens it.
//                 Works on the free plan, and keeps the ticket list light (it no longer carries every picture).
//   'storage'   — Firebase Cloud Storage. Newer Firebase projects need the paid Blaze plan for this, so it is
//                 OFF by default and untested; see DOCUMENTATION.md > Photos before switching.
export const PHOTO_BACKEND = 'firestore';

const memo = new Map();

// Saves a (compressed) photo and returns the reference to store on the ticket/submission as `photoId`.
export async function savePhoto(dataUrl, { block, category, uid }) {
  if (PHOTO_BACKEND === 'storage') {
    const { getStorage, ref, uploadString, getDownloadURL } = await import('firebase/storage');
    const r = ref(getStorage(app), 'photos/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg');
    await uploadString(r, dataUrl, 'data_url');
    return getDownloadURL(r); // a full https URL is stored as the photoId
  }
  const created = await addDoc(photosCol, {
    data: dataUrl, block: block || '', category: category || 'access', createdAt: new Date().toISOString(),
    ...(uid ? { createdByUid: uid } : {}),
  });
  return created.id;
}

// Turns a photoId into something an <img> can show.
export async function loadPhoto(photoId) {
  if (!photoId) return null;
  if (/^https?:/i.test(photoId)) return photoId;
  if (memo.has(photoId)) return memo.get(photoId);
  const snap = await getDoc(doc(db, 'photos', photoId));
  const src = snap.exists() ? snap.data().data : null;
  if (src) memo.set(photoId, src);
  return src;
}

export const hasPhoto = (item) => !!(item && (item.photo || item.photoId));

// For legacy tickets the picture is embedded (item.photo); newer ones fetch it on demand.
export function usePhotoSrc(item) {
  const embedded = item && item.photo ? item.photo : null;
  const photoId = item && item.photoId ? item.photoId : null;
  const [src, setSrc] = useState(embedded);
  useEffect(() => {
    if (embedded) { setSrc(embedded); return undefined; }
    if (!photoId) { setSrc(null); return undefined; }
    let alive = true;
    loadPhoto(photoId).then((s) => { if (alive) setSrc(s); }).catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [embedded, photoId]);
  return src;
}

// Admin tool: moves pictures that are still embedded inside tickets/submissions into their own documents.
export async function migratePhotos(onProgress) {
  let moved = 0;
  for (const [col, name] of [[ticketsCol, 'tickets'], [submissionsCol, 'submissions']]) {
    const snap = await getDocs(col);
    for (const d of snap.docs) {
      const data = d.data();
      if (!data.photo) continue;
      // eslint-disable-next-line no-await-in-loop
      const photoId = await savePhoto(data.photo, { block: data.block, category: data.category });
      // eslint-disable-next-line no-await-in-loop
      await updateDoc(doc(db, name, d.id), { photoId, photo: deleteField() });
      moved++;
      if (onProgress) onProgress(moved);
    }
  }
  return moved;
}
