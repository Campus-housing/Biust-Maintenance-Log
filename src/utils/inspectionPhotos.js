import { doc, setDoc } from 'firebase/firestore';
import { photosCol } from '../firebase';

// Shrinks a camera photo so it is small enough to store (about 60-120 KB).
export function compressImage(file, maxDim = 720, quality = 0.7) {
  return new Promise((resolve, reject) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable image')); };
    img.src = url;
  });
}

// Saves the photo without waiting for the server (so it works offline) and gives back its id straight away.
// `block` and `category` are what the security rules use to decide who may see it.
export function queuePhoto(dataUrl, { block, uid, category = 'furniture' }) {
  const ref = doc(photosCol);
  const written = setDoc(ref, { data: dataUrl, block, category, createdAt: new Date().toISOString(), ...(uid ? { createdByUid: uid } : {}) });
  return { id: ref.id, written };
}
